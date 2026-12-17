import { readPublicFeed } from "@/lib/mongodb";
import { readSaved } from "@/lib/saved";
import { getAccount } from "@/lib/session";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store, private" };
export async function GET() {
  const [result, bookmarks] = await Promise.all([
    readPublicFeed(await getAccount()),
    readSaved(),
  ]);
  return result.feed
    ? Response.json(
        { ...result.feed, saved: bookmarks.ids, savedError: bookmarks.error },
        { headers },
      )
    : Response.json({ error: result.error }, { status: 503, headers });
}
