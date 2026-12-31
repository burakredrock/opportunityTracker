import Link from "next/link";
import { billingMode, hasCurrentSubscription, type Interval } from "@/lib/billing-model";
import { plans, type Plan } from "@/lib/membership";
import { ArrowRight, Info, ShieldCheck } from "lucide-react";
import { PeriodSwitch, PlanPrice, PlanFeatures, planDetails } from "./plan-summary";

import type { Account } from "@/lib/accounts";
import { RegionSelect } from "./region-select";

export function Pricing({interval,account,error,success}: {interval: Interval;account:Account|null;error?:string;success?:string}) {
  const mode = billingMode();
  const actualInterval = account?.billing?.interval || account?.company.billingInterval || "month";
  const subscribed = hasCurrentSubscription(account?.billing ?? null);
  return (
    <div className="container inner-page pricing-page">
      <div className="center-heading">
        <h1>{account?"Manage your membership":"Choose your membership"}</h1>
        <p>Find sales opportunities in the markets that matter to your business.</p>
      </div>
      {account && <p className="center-heading">Current {account.entitled?"membership":"selection"}: <strong>{plans[account.plan].name}</strong> · {actualInterval==="year"?"Annual":"Monthly"}</p>}
      {error && <p className="notice-banner" role="alert">{error}</p>}
      {success && <p className="notice-banner neutral" role="status">Membership updated.</p>}
      <div className="pricing-period"><PeriodSwitch interval={interval} href={p=>"/pricing?interval="+p}/></div>
      <div className="pricing-grid">
        {(["starter","professional"] as Plan[]).map(plan => (
          <article className={"plan-card pricing-offer"+(plan==="professional"?" featured":"")} key={plan}>
            <div className="plan-header"><h2>{plans[plan].name}</h2>{account?.plan===plan && <span className="subtle-badge available">{account.entitled?"Current plan":"Selected plan"}</span>}</div>
            <p>{planDetails[plan].description}</p>
            <div className="pricing-amount"><PlanPrice plan={plan} interval={interval}/></div>
            {!account ? <Link href={"/register?plan="+plan+"&interval="+interval} className={"button full "+(plan==="professional"?"primary":"secondary")}>Choose {plans[plan].name} <ArrowRight size={17}/></Link>
              : account.plan===plan && actualInterval===interval && (account.entitled || mode==="preview") ? <button className="button secondary full" disabled>Current plan</button>
              : subscribed ? <form method="post" action="/api/billing/portal"><button className="button primary full">Change plan in Stripe <ArrowRight size={17}/></button></form>
              : mode==="unconfigured" ? <button className="button secondary full" disabled>Billing unavailable</button>
              : <form method="post" action="/api/auth/account" className="auth-form change-plan-form">
                <input type="hidden" name="action" value={mode==="preview"?"plan":"billing_selection"}/>
                <input type="hidden" name="plan" value={plan}/><input type="hidden" name="interval" value={interval}/><input type="hidden" name="returnTo" value="pricing"/>
                {plan==="starter" && <label>Subscription region<RegionSelect selected={account.subscriptionRegionId}/></label>}
                <button className="button primary full">{account.plan===plan && actualInterval===interval?"Continue to payment":"Switch to "+plans[plan].name} <ArrowRight size={17}/></button>
              </form>}
            <div className="detail-divider"/>
            <PlanFeatures plan={plan}/>
          </article>
        ))}
      </div>
      <div className="pricing-trust"><ShieldCheck size={17} aria-hidden="true"/> Secure checkout via Stripe · Cancel at the end of your billing period</div>
      {mode!=="live" && <div className="notice-banner neutral pricing-note"><Info size={20}/><span>{mode==="test"?"Stripe test mode — no real payments are collected.":mode==="preview"?"Product preview — payments are not enabled.":"Billing is not configured yet."}</span></div>}
      <div className="center-links"><Link href="/opportunities">Explore opportunities <ArrowRight size={16}/></Link>{!account && <Link href="/login">Already a member? Sign in <ArrowRight size={16}/></Link>}</div>
    </div>
  );
}
