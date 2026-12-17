import { reservePasswordReset } from "@/lib/accounts";
import { sameOrigin, redirectTo } from "@/lib/auth-http";
import { sendPasswordReset } from "@/lib/email";
const attempts: number[] = [];
export async function POST(r: Request) {
  if (!sameOrigin(r)) return new Response("Forbidden", { status: 403 });
  const now = Date.now();
  while (attempts.length && attempts[0] < now - 60000) attempts.shift();
  if (attempts.length < 30) {
    attempts.push(now);
    try {
      const f = await r.formData();
      const reset = await reservePasswordReset(String(f.get("email") || ""));
      if (reset) await sendPasswordReset(reset.address, reset.raw);
    } catch {
      /* Generic response prevents account enumeration; retries are allowed. */
    }
  }
  return redirectTo("/forgot-password?sent=1");
}
