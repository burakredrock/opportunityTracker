import { resetPassword, validToken } from "@/lib/accounts";
import { sameOrigin, redirectTo, errorText } from "@/lib/auth-http";
import { SESSION_COOKIE } from "@/lib/session";
const attempts: number[] = [];
export async function POST(r: Request) {
  if (!sameOrigin(r)) return new Response("Forbidden", { status: 403 });
  const now = Date.now();
  while (attempts.length && attempts[0] < now - 60000) attempts.shift();
  if (attempts.length >= 30) return redirectTo("/forgot-password?sent=1");
  attempts.push(now);
  const f = await r.formData();
  try {
    await resetPassword(f);
    const res = redirectTo("/login?notice=password");
    res.cookies.set(SESSION_COOKIE, "", {
      path: "/",
      maxAge: 0,
      httpOnly: true,
      sameSite: "lax",
    });
    return res;
  } catch (e) {
    const raw = String(f.get("token") || "");
    return redirectTo(
      "/reset-password?" +
        (validToken(raw) ? "token=" + raw + "&" : "") +
        "error=" +
        encodeURIComponent(errorText(e)),
    );
  }
}
