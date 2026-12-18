import { requestVerification } from "@/lib/verification-http";
import { register } from "@/lib/accounts";
import {
  sameOrigin,
  redirectTo,
  errorText,
} from "@/lib/auth-http";
const attempts: number[] = [];
export async function POST(r: Request) {
  if (!sameOrigin(r)) return new Response("Forbidden", { status: 403 });
  const now = Date.now();
  while (attempts.length && attempts[0] < now - 60000) attempts.shift();
  if (attempts.length >= 10) return redirectTo("/register?error="+encodeURIComponent("Too many registration attempts. Try again in a minute."));
  attempts.push(now);
  const f = await r.formData();
  try {
    const { user } = await register(f);
    return await requestVerification(user);
  } catch (e) {
    return redirectTo(
      "/register?plan=" +
        (f.get("plan") === "professional" ? "professional" : "starter") +
        "&interval=" + (f.get("interval") === "year" ? "year" : "month") +
        "&error=" +
        encodeURIComponent(errorText(e)),
    );
  }
}
