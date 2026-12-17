import { NextResponse } from "next/server";
import { createSession, SESSION_COOKIE } from "@/lib/session";
export const runtime = "nodejs";
// Local single-account demo. Not a production authentication system.
const attempts: number[] = [];
export async function POST(request: Request) {
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const source = new URL(origin);
      if (
        source.host !== request.headers.get("host") ||
        !["http:", "https:"].includes(source.protocol)
      )
        return new Response("Forbidden", { status: 403 });
    } catch {
      return new Response("Forbidden", { status: 403 });
    }
  }
  const now = Date.now();
  while (attempts.length && attempts[0] < now - 60000) attempts.shift();
  if (attempts.length >= 15)
    return new NextResponse(null, {
      status: 303,
      headers: { Location: "/login?error=rate" },
    });
  attempts.push(now);
  const form = await request.formData();
  const session = createSession(
    String(form.get("email") || ""),
    String(form.get("password") || ""),
    now,
  );
  if (!session)
    return new NextResponse(null, {
      status: 303,
      headers: { Location: "/login?error=invalid" },
    });
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: "/dashboard" },
  });
  response.cookies.set(SESSION_COOKIE, session.value, {
    httpOnly: true,
    sameSite: "lax",
    secure: url.protocol === "https:",
    path: "/",
    maxAge: session.ttl,
  });
  return response;
}
