import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";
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
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: "/login" },
  });
  response.cookies.set(SESSION_COOKIE, "", {
    path: "/",
    maxAge: 0,
    httpOnly: true,
    sameSite: "lax",
    secure: url.protocol === "https:",
  });
  return response;
}
