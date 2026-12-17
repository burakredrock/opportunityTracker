import { getFeed } from "@/lib/tender-api";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET() {
  try {
    return Response.json(await getFeed(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error(
      "Find a Tender refresh:",
      error instanceof Error ? error.message : error,
    );
    return Response.json(
      {
        error:
          "The public contract feed is temporarily unavailable. Please try again.",
      },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
