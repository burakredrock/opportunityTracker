import { reserveVerification, finishVerification } from "./accounts";
import { redirectTo } from "./auth-http";
import { sendVerification } from "./email";
import { recordEvent } from "./system-events";

export async function requestVerification(user:{_id:string;userId:string}) {
  let status: string;
  try {
    const attempt = await reserveVerification(user);
    status = attempt.status;
    if (attempt.raw) {
      let sent = false;
      try {
        await sendVerification(user._id, attempt.raw);
        sent = true;
      } catch {
        // Delivery failures are logged by the mail service.
      }
      status = sent ? "sent" : "failed";
      try { await finishVerification(user, attempt.raw, sent); }
      catch { recordEvent("mongodb", "verification_state_failed"); }
    }
  } catch {
    recordEvent("mongodb", "verification_request_failed");
    status = "unavailable";
  }
  return redirectTo("/verify-email?status="+status);
}
