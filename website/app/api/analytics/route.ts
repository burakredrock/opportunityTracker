import { connect } from "@/lib/mongodb";
import { withinDeadline } from "@/lib/deadline";
import { parseTrafficEvent } from "@/lib/traffic";
export const runtime = "nodejs";

let ttlReady: Promise<string> | undefined;
export async function POST(request:Request) {
  try {
    const origin = new URL(request.headers.get("origin") || "");
    if (origin.host !== request.headers.get("host") || !["http:","https:"].includes(origin.protocol)) return new Response(null,{status:403});
  } catch { return new Response(null,{status:403}); }
  if (!request.headers.get("content-type")?.startsWith("application/json") || Number(request.headers.get("content-length") || 0) > 2048) return new Response(null,{status:400});
  let event;
  try {
    const body = await request.text();
    if (body.length > 2048) return new Response(null,{status:400});
    event = parseTrafficEvent(JSON.parse(body));
  } catch { return new Response(null,{status:400}); }
  if (!event) return new Response(null,{status:400});
  const {eventId,visitorId,sessionId,page} = event;
  try {
    await withinDeadline((async()=>{
      const db = (await connect()).db(process.env.MONGODB_DATABASE || "opportunity_tracker");
      const events = db.collection<{_id:string;visitor_id:string;session_id:string;page:string;created_at:Date}>("website_traffic");
      ttlReady ??= events.createIndex({created_at:1},{name:"traffic_created_at_ttl",expireAfterSeconds:365*86400}).catch(error=>{ttlReady=undefined;throw error});
      await ttlReady;
      await events.updateOne({_id:eventId},{$setOnInsert:{visitor_id:visitorId,session_id:sessionId,page,created_at:new Date()}},{upsert:true});
    })(),8000);
    return new Response(null,{status:204,headers:{"Cache-Control":"no-store"}});
  } catch { return new Response(null,{status:503}); }
}
