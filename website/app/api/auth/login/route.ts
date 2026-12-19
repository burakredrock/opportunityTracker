import { requestVerification } from "@/lib/verification-http";
import { authenticate } from "@/lib/accounts";
import { sameOrigin, redirectTo, signIn, errorText } from "@/lib/auth-http";
const attempts: number[] = [];
export async function POST(r: Request) {
  if (!sameOrigin(r)) return new Response("Forbidden", { status: 403 });
  let errorPage = "/login?error=";
  const now = Date.now();
  while (attempts.length && attempts[0] < now - 60000) attempts.shift();
  if (attempts.length >= 30)
    return redirectTo(
      errorPage +
        encodeURIComponent("Too many attempts. Try again in a minute."),
    );
  attempts.push(now);
  try {
    const f = await r.formData();
    if (f.get("intent") === "verification") errorPage = "/verify-email?status=retry&error=";
    const u = await authenticate(
      String(f.get("email") || ""),
      String(f.get("password") || ""),
    );
    if (u && !u.emailVerifiedAt) return await requestVerification(u);
    return u
      ? await signIn(r, u)
      : redirectTo(
          errorPage + encodeURIComponent("Incorrect email or password."),
        );
  } catch (e) {
    return redirectTo(errorPage + encodeURIComponent(errorText(e)));
  }
}
