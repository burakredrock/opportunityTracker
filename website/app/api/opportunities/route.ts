import { readPublicFeed } from "@/lib/mongodb";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store, private" };
export async function GET() {
  const result = await readPublicFeed();
  return result.feed
    ? Response.json(result.feed, { headers })
    : Response.json({ error: result.error }, { status: 503, headers });
}
