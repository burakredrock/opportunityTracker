import { getAccount } from "@/lib/session";
import { sameOrigin, redirectTo } from "@/lib/auth-http";
import { portal } from "@/lib/billing";
export async function POST(r:Request) {
  if(!sameOrigin(r)) return new Response("Forbidden",{status:403});
  const a=await getAccount();
  if(!a || a.role!=="admin") return new Response("Forbidden",{status:403});
  try { const form=await r.formData().catch(()=>null); return redirectTo(await portal(a,form?.get("action")==="cancel")); }
  catch(e) { console.error("[billing portal]",e instanceof Error?e.name:"error"); return redirectTo("/dashboard?tab=subscription&error="+encodeURIComponent("Billing portal unavailable. Please retry or check Stripe configuration.")); }
}
