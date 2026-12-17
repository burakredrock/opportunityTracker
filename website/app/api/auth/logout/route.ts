import { cookies } from "next/headers";
import { revokeSession } from "@/lib/accounts";
import { SESSION_COOKIE } from "@/lib/session";
import { sameOrigin, redirectTo } from "@/lib/auth-http";
export async function POST(r: Request) {
  if (!sameOrigin(r)) return new Response("Forbidden", { status: 403 });
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  if (raw) await revokeSession(raw).catch(() => {});
  const res = redirectTo("/login");
  res.cookies.set(SESSION_COOKIE, "", {
    path: "/",
    maxAge: 0,
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(r.url).protocol === "https:",
  });
  return res;
}
