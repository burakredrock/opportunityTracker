import { recordEvent } from "@/lib/system-events";
import { validSignature } from "@/lib/stripe";
import { processWebhook } from "@/lib/billing";
export const runtime="nodejs";
export async function POST(r:Request) {
  if(Number(r.headers.get("content-length")||0)>1024*1024) return new Response("Too large",{status:413});
  const body=await r.text();
  if(body.length>1024*1024) return new Response("Too large",{status:413});
  if(!validSignature(body,r.headers.get("stripe-signature")||"",process.env.STRIPE_WEBHOOK_SECRET||""))
    return new Response("Invalid signature",{status:400});
  try { const event=JSON.parse(body); await processWebhook(event); if(event.type==="invoice.payment_failed") recordEvent("stripe","invoice_payment_failed","warning"); return Response.json({received:true}); }
  catch(e) { recordEvent("stripe","webhook_processing_failed"); console.error("[stripe webhook]",e instanceof Error?e.name:"error"); return new Response("Retry webhook",{status:503}); }
}
