import { NextResponse } from "next/server";
import { changeSaved, GUEST_SAVED_COOKIE } from "@/lib/saved";
import { isOpportunityId } from "@/lib/opportunities";
export const runtime = "nodejs";

function returnPath(request: Request) {
  try {
    const ref = new URL(request.headers.get("referer") || "");
    if (
      ref.host === request.headers.get("host") &&
      (ref.pathname === "/" ||
        ref.pathname === "/opportunities" ||
        ref.pathname === "/dashboard" ||
        /^\/opportunities\/[a-f0-9]{32}$/.test(ref.pathname))
    ) {
      return ref.pathname + ref.search;
    }
  } catch {}
  return "/dashboard?tab=saved";
}

export async function POST(request: Request) {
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
  const form = await request.formData();
  const id = form.get("id"),
    action = form.get("operation");
  if (!isOpportunityId(id) || (action !== "save" && action !== "remove"))
    return new Response("Invalid opportunity", { status: 400 });
  try {
    const result = await changeSaved(id, action === "save");
    const response = new NextResponse(null, {
      status: 303,
      headers: { Location: returnPath(request), "Cache-Control": "no-store" },
    });
    if (result.guest)
      response.cookies.set(GUEST_SAVED_COOKIE, result.guest.join(","), {
        httpOnly: true,
        sameSite: "lax",
        secure: new URL(request.url).protocol === "https:",
        path: "/",
        maxAge: 365 * 86400,
      });
    return response;
  } catch {
    return new NextResponse(null, {
      status: 303,
      headers: {
        Location: "/dashboard?tab=saved&saveError=1",
        "Cache-Control": "no-store",
      },
    });
  }
}
