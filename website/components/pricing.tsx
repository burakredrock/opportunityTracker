import Link from "next/link";
import { billingMode, type Interval } from "@/lib/billing-model";
import { plans, type Plan } from "@/lib/membership";
import { ArrowRight, Info, ShieldCheck } from "lucide-react";
import { PeriodSwitch, PlanPrice, PlanFeatures, planDetails } from "./plan-summary";

export function Pricing({interval}: {interval: Interval}) {
  const mode = billingMode();
  return (
    <div className="container inner-page pricing-page">
      <div className="center-heading">
        <h1>Choose your membership</h1>
        <p>Find sales opportunities in the markets that matter to your business.</p>
      </div>
      <div className="pricing-period"><PeriodSwitch interval={interval} href={p=>"/pricing?interval="+p}/></div>
      <div className="pricing-grid">
        {(["starter","professional"] as Plan[]).map(plan => (
          <article className={"plan-card pricing-offer"+(plan==="professional"?" featured":"")} key={plan}>
            <div className="plan-header"><h2>{plans[plan].name}</h2></div>
            <p>{planDetails[plan].description}</p>
            <div className="pricing-amount"><PlanPrice plan={plan} interval={interval}/></div>
            <Link href={"/register?plan="+plan+"&interval="+interval} className={"button full "+(plan==="professional"?"primary":"secondary")}>
              Choose {plans[plan].name} <ArrowRight size={17}/>
            </Link>
            <div className="detail-divider"/>
            <PlanFeatures plan={plan}/>
          </article>
        ))}
      </div>
      <div className="pricing-trust"><ShieldCheck size={17} aria-hidden="true"/> Secure checkout via Stripe · Cancel at the end of your billing period</div>
      {mode!=="live" && <div className="notice-banner neutral pricing-note"><Info size={20}/><span>{mode==="test"?"Stripe test mode — no real payments are collected.":mode==="preview"?"Product preview — payments are not enabled.":"Billing is not configured yet."}</span></div>}
      <div className="center-links"><Link href="/opportunities">Explore opportunities <ArrowRight size={16}/></Link><Link href="/login">Already a member? Sign in <ArrowRight size={16}/></Link></div>
    </div>
  );
}
