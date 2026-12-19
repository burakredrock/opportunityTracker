import { recordEvent } from "./system-events";
import { digest } from "./accounts";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "dotenv";

export const resendEndpoint = "https://api.resend.com/emails";
// Local root .env is shared with the Python admin. Read only the mail
// settings so a rotated key is not shadowed by an older terminal value.
function mailSetting(name: "RESEND_API_KEY" | "RESEND_FROM_EMAIL") {
  try {
    const local = parse(readFileSync(resolve(process.cwd(), "..", ".env")));
    if (Object.hasOwn(local, name)) return local[name].trim();
  } catch(e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw new DeliveryError("email_config_unreadable");
  }
  return process.env[name]?.trim();
}
class DeliveryError extends Error {
  constructor(public reason: string, public status?: number) { super(reason); }
}
function logDeliveryError(error: unknown) {
  const {reason,status} = error instanceof DeliveryError ? error : {reason:"delivery_failed",status:undefined};
  console.error("[resend]", reason + (status ? " (HTTP " + status + ")" : ""));
  recordEvent("resend", reason, "error", status);
}
export function classifyResendError(status: number, body: unknown): string {
  // The provider response may contain private addresses. Classify, never log it.
  const message = typeof body === "object" && body !== null && "message" in body
    ? String(body.message).toLowerCase() : "";
  if (message.includes("only send testing emails") || message.includes("only send emails to your own")) return "test_sender_restricted";
  if (message.includes("domain") && (message.includes("not verified") || message.includes("verify a domain") || message.includes("verify your domain"))) return "sender_domain_unverified";
  if (status === 401 || message.includes("api key is invalid")) return "invalid_api_key";
  if (status === 403) return "sender_or_api_permission_denied";
  if (status === 429) return "provider_rate_limit";
  if (status === 400 || status === 422) return "invalid_email_request";
  if (status >= 500) return "provider_unavailable";
  return "provider_rejected_email";
}
export function appOrigin() {
  const url = new URL(process.env.APP_URL || "http://localhost:3000");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error("Invalid APP_URL");
  return url.origin;
}
type Message = {
  to: string;
  subject: string;
  heading: string;
  body: string;
  button: string;
  link: string;
  note: string;
  key: string;
};
function escapeHtml(s: string) {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
}
async function deliverEmail(message: Message) {
  const key = mailSetting("RESEND_API_KEY");
  if (!key) throw new DeliveryError("missing_api_key");
  const from =
    mailSetting("RESEND_FROM_EMAIL") ||
    "Opportunity Tracker <onboarding@resend.dev>";
  const html = `<!doctype html><html lang="en"><body style="font-family:Arial,sans-serif;background:#f3f5f8;margin:0;padding:32px 12px;color:#182638"><div style="max-width:560px;margin:auto;background:white;padding:32px;border-radius:12px"><p style="font-weight:bold;color:#147a66">Opportunity Tracker</p><h1 style="font-size:24px">${escapeHtml(message.heading)}</h1><p style="line-height:1.6">${escapeHtml(message.body)}</p><p style="margin:28px 0"><a href="${escapeHtml(message.link)}" style="background:#147a66;color:#fff;padding:13px 20px;border-radius:6px;text-decoration:none;font-weight:bold">${escapeHtml(message.button)}</a></p><p style="font-size:14px;color:#526273">${escapeHtml(message.note)}</p><p style="font-size:12px;color:#526273;overflow-wrap:anywhere">If the button does not work, copy this link: ${escapeHtml(message.link)}</p></div></body></html>`;
  let response: Response;
  try { response = await fetch(resendEndpoint, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      "Idempotency-Key": message.key,
    },
    body: JSON.stringify({
      from,
      to: [message.to],
      subject: message.subject,
      html,
      text: [message.heading, message.body, message.link, message.note].join(
        "\n\n",
      ),
    }),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
    redirect: "error",
  }); } catch { throw new DeliveryError("provider_unreachable_or_timeout"); }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new DeliveryError(classifyResendError(response.status, body), response.status);
  }
  const result = await response.json();
  if (typeof result.id !== "string" || !result.id)
    throw new DeliveryError("invalid_provider_response");
  return result.id as string;
}
export async function sendEmail(message: Message) {
  try { return await deliverEmail(message); }
  catch(e) { logDeliveryError(e); throw e; }
}
export async function sendVerification(address: string, raw: string) {
  let origin: string;
  try { origin = appOrigin(); }
  catch { const error = new DeliveryError("invalid_app_url"); logDeliveryError(error); throw error; }
  return sendEmail({
    to: address,
    subject: "Verify your email — Opportunity Tracker",
    heading: "Verify your email address",
    body: "Thank you for creating an Opportunity Tracker account. Confirm your email address to continue to your account.",
    button: "Verify email",
    link: origin + "/verify-email?token=" + raw,
    note: "This link expires in 24 hours. You will need the password you chose during registration. If you did not create this account, ignore this email.",
    key: "verify/" + digest(raw),
  });
}
export function sendTeamInvite(address: string, raw: string, company: string) {
  return sendEmail({
    to: address,
    subject: "Join your team — Opportunity Tracker",
    heading: "You have been invited",
    body:
      company +
      " has invited you to join its Opportunity Tracker workspace. Create your own account to get started.",
    button: "Accept invitation",
    link: appOrigin() + "/join?token=" + raw,
    note: "This link expires in 7 days. If you were not expecting an invitation, ignore this email. Your company supplied your work email for this invitation. Privacy Policy: " + appOrigin() + "/privacy-policy",
    key: "invite/" + digest(raw),
  });
}

export function sendPasswordReset(address: string, raw: string) {
  return sendEmail({
    to: address,
    subject: "Reset your password — Opportunity Tracker",
    heading: "Reset your password",
    body: "A password reset was requested for your Opportunity Tracker account.",
    button: "Reset password",
    link: appOrigin() + "/reset-password?token=" + raw,
    note: "This link is valid for 30 minutes and can only be used once. If you did not request a reset, ignore this email.",
    key: "reset/" + digest(raw),
  });
}
