import { reserveVerification } from "./accounts";
import { redirectTo } from "./auth-http";
import { sendVerification } from "./email";
export async function requestVerification(user:{_id:string;userId:string}) {
  let status="sent";
  try {
    const raw=await reserveVerification(user);
    if(raw) await sendVerification(user._id,raw);
    else status="cooldown";
  } catch {
    status="failed";
  }
  return redirectTo("/verify-email?status="+status);
}
