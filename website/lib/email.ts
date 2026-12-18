import { recordEvent } from "./system-events";
import { digest } from "./accounts";

export const resendEndpoint = "https://api.resend.com/emails";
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
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY missing");
  const from =
    process.env.RESEND_FROM_EMAIL ||
    "Opportunity Tracker <onboarding@resend.dev>";
  const html = `<!doctype html><html lang="en"><body style="font-family:Arial,sans-serif;background:#f3f5f8;margin:0;padding:32px 12px;color:#182638"><div style="max-width:560px;margin:auto;background:white;padding:32px;border-radius:12px"><p style="font-weight:bold;color:#147a66">Opportunity Tracker</p><h1 style="font-size:24px">${escapeHtml(message.heading)}</h1><p style="line-height:1.6">${escapeHtml(message.body)}</p><p style="margin:28px 0"><a href="${escapeHtml(message.link)}" style="background:#147a66;color:#fff;padding:13px 20px;border-radius:6px;text-decoration:none;font-weight:bold">${escapeHtml(message.button)}</a></p><p style="font-size:14px;color:#526273">${escapeHtml(message.note)}</p><p style="font-size:12px;color:#526273;overflow-wrap:anywhere">If the button does not work, copy this link: ${escapeHtml(message.link)}</p></div></body></html>`;
  const response = await fetch(resendEndpoint, {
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
  });
  if (!response.ok) {
    recordEvent("resend","provider_rejected_email","error",response.status);
    throw new Error("Email delivery request failed");
  }
  const result = await response.json();
  if (typeof result.id !== "string" || !result.id)
    throw new Error("Invalid Resend response");
  return result.id as string;
}
export async function sendEmail(message: Message) {
  try { return await deliverEmail(message); }
  catch(e) { recordEvent("resend","delivery_failed"); throw e; }
}
export function sendVerification(address: string, raw: string) {
  return sendEmail({
    to: address,
    subject: "Verify your email — Opportunity Tracker",
    heading: "Verify your email address",
    body: "Thank you for creating an Opportunity Tracker account. Confirm your email address to continue to your account.",
    button: "Verify email",
    link: appOrigin() + "/verify-email?token=" + raw,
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
