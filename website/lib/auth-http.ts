import { recordEvent } from "./system-events";
import { NextResponse } from "next/server";
import { AccountError, issueSession, sessionTTL } from "./accounts";
import { SESSION_COOKIE } from "./session";
export function sameOrigin(r: Request) {
  const origin = r.headers.get("origin");
  if (!origin) return r.headers.get("sec-fetch-site") !== "cross-site";
  try {
    const u = new URL(origin);
    return (
      u.host === r.headers.get("host") &&
      ["http:", "https:"].includes(u.protocol)
    );
  } catch {
    return false;
  }
}
export function redirectTo(path: string) {
  return new NextResponse(null, {
    status: 303,
    headers: { Location: path, "Cache-Control": "no-store" },
  });
}
export function errorText(e: unknown) {
  if (e instanceof AccountError) return e.message;
  console.error("[accounts]", e instanceof Error ? e.name : "error");
  recordEvent(e instanceof Error && e.name.startsWith("Mongo")?"mongodb":"website","account_operation_failed");
  return "Account service unavailable. Please retry.";
}
export async function signIn(
  r: Request,
  user: { _id: string; userId: string; passwordHash: string },
  location = "/dashboard",
) {
  const res = redirectTo(location);
  res.cookies.set(SESSION_COOKIE, await issueSession(user), {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(r.url).protocol === "https:",
    path: "/",
    maxAge: sessionTTL,
  });
  return res;
}
export function teamLocation(links: string[]) {
  return "/dashboard?tab=team" + links.map((t) => "&invite=" + t).join("");
}
