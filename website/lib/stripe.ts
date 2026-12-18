// Server-side Stripe REST client. Card data never enters our application.
import { createHmac, timingSafeEqual } from "node:crypto";
import { recordEvent } from "./system-events";
import { billingMode } from "./billing-model";
type Params = Record<string, string | number | boolean>;
export class StripeError extends Error {
  constructor(public status: number, public code?: string) { super("Stripe request failed. Please retry or check your Stripe configuration."); }
}
async function stripeRequest(path: string, params?: Params, idempotencyKey?: string): Promise<any> {
  const mode = billingMode();
  if (mode !== "test" && mode !== "live") throw new Error("Stripe billing is not configured for this environment.");
  const headers: Record<string,string> = {
    Authorization: "Bearer " + process.env.STRIPE_API_KEY,
    "Stripe-Version": "2025-03-31.basil",
  };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  if (params) headers["Content-Type"] = "application/x-www-form-urlencoded";
  const res = await fetch("https://api.stripe.com/v1/" + path, {method: params ? "POST":"GET", headers,
    body: params ? new URLSearchParams(Object.entries(params).map(([k,v])=>[k,String(v)])) : undefined,
    cache:"no-store", redirect:"error",signal:AbortSignal.timeout(10000)});
  const data = await res.json();
  if (!res.ok) {
    console.error("[stripe]",res.status, data.error?.code || data.error?.type || "request_failed");
    throw new StripeError(res.status,data.error?.code);
  }
  if (typeof data.livemode === "boolean" && data.livemode !== (mode === "live"))
    throw new Error("Stripe environment mismatch.");
  return data;
}
export async function stripe(path:string, params?:Params, idempotencyKey?:string):Promise<any> {
  try { return await stripeRequest(path,params,idempotencyKey); }
  catch(e) { recordEvent("stripe","provider_request_failed","error",e instanceof StripeError?e.status:undefined); throw e; }
}
export function validSignature(body: string, header: string, secret: string, now = Date.now()) {
  if (!secret || !header || header.length > 8192) return false;
  const pairs = header.split(",").map(v=>v.split("="));
  const times = pairs.filter(([k])=>k==="t");
  if (times.length!==1 || !/^\d+$/.test(times[0][1] || "")) return false;
  const t=Number(times[0][1]);
  if (!Number.isSafeInteger(t) || Math.abs(now/1000-t)>300) return false;
  const expected=createHmac("sha256",secret).update(t+"."+body).digest();
  return pairs.some(([k,v])=>k==="v1" && /^[a-f0-9]{64}$/.test(v||"") &&
    timingSafeEqual(expected,Buffer.from(v,"hex")));
}
export function stripeId(value: unknown, prefix: string): string | null {
  const id = typeof value === "object" && value !== null ? (value as {id?:unknown}).id : value;
  return typeof id === "string" && id.startsWith(prefix+"_") && /^[a-zA-Z0-9_]+$/.test(id) ? id : null;
}
export function stripeUrl(value: unknown, hosts: string[]) {
  if (typeof value !== "string") throw new Error("Invalid Stripe URL.");
  const u=new URL(value);
  if (u.protocol!=="https:" || !hosts.includes(u.hostname) || u.username || u.password || u.port)
    throw new Error("Invalid Stripe URL.");
  return u.href;
}
