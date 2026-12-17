import { getPublicFeed } from "@/lib/mongodb";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store, private" };
export async function GET() {
  try {
    return Response.json(await getPublicFeed(), { headers });
  } catch {
    // Never expose driver errors, database credentials, or private fields.
    console.error(
      "Opportunity feed unavailable. Check the server MongoDB configuration and Atlas access.",
    );
    return Response.json(
      {
        error:
          "The opportunity feed is temporarily unavailable. Please try again.",
      },
      { status: 503, headers },
    );
  }
}
