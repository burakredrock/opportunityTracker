import { getAccount } from "@/lib/session";
import { sameOrigin, redirectTo } from "@/lib/auth-http";
import { checkout } from "@/lib/billing";
import { isPlan } from "@/lib/membership";
import { isInterval, hasCurrentSubscription } from "@/lib/billing-model";
export async function POST(r:Request) {
  if(!sameOrigin(r)) return new Response("Forbidden",{status:403});
  const a=await getAccount();
  if(!a || a.role!=="admin") return new Response("Forbidden",{status:403});
  const f=await r.formData(), plan=f.get("plan"), interval=f.get("interval");
  if(!isPlan(plan)||!isInterval(interval)) return new Response("Invalid membership",{status:400});
  if(hasCurrentSubscription(a.billing)) return redirectTo("/dashboard?tab=subscription&error="+encodeURIComponent("Manage your existing subscription through Stripe."));
  // Reject a stale or modified checkout form instead of changing the order unexpectedly.
  if(plan!==a.company.plan || interval!==(a.company.billingInterval||"month"))
    return redirectTo("/dashboard?tab=subscription&error="+encodeURIComponent("Your selection has changed. Review the current order and continue."));
  if(plan==="starter"&&!a.subscriptionRegionId) return redirectTo("/dashboard?tab=subscription&error="+encodeURIComponent("Select your Starter region first."));
  try { return redirectTo(await checkout(a,plan,interval)); }
  catch(e) { console.error("[checkout]",e instanceof Error?e.name:"error"); return redirectTo("/dashboard?tab=subscription&error="+encodeURIComponent("Checkout unavailable. If you already have a subscription, use Manage billing or Refresh billing. Check your Stripe configuration.")); }
}
