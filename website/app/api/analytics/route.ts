import { connect } from "@/lib/mongodb";
import { withinDeadline } from "@/lib/deadline";
import { aggregateTraffic } from "@/lib/traffic-aggregate";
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
  if (request.headers.get("sec-gpc") === "1") return new Response(null,{status:204});
  const {day,update} = aggregateTraffic(event,new Date());
  try {
    await withinDeadline((async()=>{
      const db = (await connect()).db(process.env.MONGODB_DATABASE || "opportunity_tracker");
      const events = db.collection<{_id:string;created_at:Date;pageViews?:number;pricingViews?:number;registers?:Record<string,Record<string,number>>}>("website_traffic_daily");
      ttlReady ??= events.createIndex({created_at:1},{name:"traffic_daily_created_at_ttl",expireAfterSeconds:365*86400}).catch(error=>{ttlReady=undefined;throw error});
      await ttlReady;
      await events.updateOne({_id:day},update,{upsert:true});
    })(),8000);
    return new Response(null,{status:204,headers:{"Cache-Control":"no-store"}});
  } catch { return new Response(null,{status:503}); }
}
