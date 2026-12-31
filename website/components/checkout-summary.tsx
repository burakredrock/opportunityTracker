import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, LockKeyhole, ShieldCheck, CreditCard } from "lucide-react";
import type { Account } from "@/lib/accounts";
import { isInterval, money, prices, type Interval } from "@/lib/billing-model";
import { plans, type Plan } from "@/lib/membership";
import { PlanFeatures, PlanPrice, PeriodSwitch, SignupSteps, planDetails } from "./plan-summary";
import { RegionSelect } from "./region-select";

const base="/dashboard?tab=subscription";
const changeHref=base+"&change=1";
export function CheckoutSummary({account,initial}: {account:Account;initial:Record<string,string>}) {
  const {company,user,billingMode:mode}=account;
  const plan=company.plan;
  const interval=isInterval(company.billingInterval)?company.billingInterval:"month";
  const price=prices[plan][interval];
  const missingRegion=plan==="starter"&&!account.subscriptionRegionId;
  if(initial.change==="1" && mode!=="unconfigured") return <ChangeSelection account={account} initial={initial}/>;
  return <div className="container checkout-page">
    <SignupSteps current="payment"/>
    <div className="checkout-heading">
      <div className="verified-label"><CheckCircle2 size={17}/> Email verified</div>
      <h1>Complete your membership</h1>
      <p className="muted">Review your selected plan and continue to secure payment.</p>
    </div>
    {initial.error&&<div className="notice-banner" role="alert">{initial.error}</div>}
    {initial.emailFailed&&<div className="notice-banner" role="alert">Some team invitations could not be sent. You can resend them later from Team management.</div>}
    {initial.checkout==="canceled"&&<div className="notice-banner neutral">Checkout was canceled. Your selection is saved; no payment has been confirmed.</div>}
    {initial.checkout==="returned"&&<div className="notice-banner neutral">We are still confirming your payment. Refresh billing below before attempting another payment.</div>}
    {mode==="unconfigured"&&<div className="notice-banner" role="alert">Billing is currently unavailable. Contact the administrator.</div>}
    <section className="surface checkout-card" aria-label="Order summary">
      <div className="checkout-plan">
        <div className="summary-heading"><h2>{plans[plan].name}</h2>{mode!=="unconfigured"&&<Link className="summary-change" href={changeHref}>Change plan</Link>}</div>
        <p className="muted">{planDetails[plan].description}</p>
        <div className="checkout-period">{interval==="year"?"Annual billing":"Monthly billing"}</div>
        <PlanFeatures plan={plan}/>
        {plan==="starter"&&<div className="checkout-sector"><span>Selected region</span><strong>{account.subscriptionRegionName||"Not selected"}</strong></div>}
        {missingRegion&&<Link className="summary-change" href={changeHref}>Choose your region</Link>}
      </div>
      <div className="checkout-total">
        <h2>Payment summary</h2>
        <div className="checkout-company"><strong>{company.name}</strong><span>{user._id}</span></div>
        <div className="order-line"><span>{plans[plan].name} · {interval==="year"?"annual":"monthly"}</span><strong>{money(price)}</strong></div>
        <div className="order-total"><span>Total today</span><strong>{money(price)}</strong></div>
        <p className="muted tiny">No VAT charged. Renews at {money(price)} / {interval==="year"?"year":"month"} until canceled.</p>
        {mode==="test"&&<p className="checkout-test">Test mode · No real money will be charged.</p>}
        {mode!=="unconfigured"&&!missingRegion&&initial.checkout!=="returned"&&<form method="post" action="/api/billing/checkout">
          <input type="hidden" name="plan" value={plan}/>
          <input type="hidden" name="interval" value={interval}/>
          <button className="button primary full checkout-pay" type="submit"><LockKeyhole size={17}/> Continue to secure payment <ArrowRight size={17}/></button>
        </form>}
        <div className="checkout-trust"><ShieldCheck size={17}/> Card details handled securely by Stripe</div>
        {account.billing?.customerId&&<form method="post" action="/api/billing/refresh"><button className="button secondary full">Refresh billing</button></form>}
      </div>
    </section>
    <div className="checkout-bottom"><Link href="/dashboard?tab=overview"><ArrowLeft size={16}/> Back to workspace</Link></div>
  </div>;
}

function ChangeSelection({account,initial}: {account:Account;initial:Record<string,string>}) {
  const selected=account.company.billingInterval||"month";
  const interval:Interval=isInterval(initial.interval)?initial.interval:selected;
  return <div className="container checkout-page membership-change">
    <Link href={base} className="summary-change back-order"><ArrowLeft size={16}/> Back to order summary</Link>
    <div className="center-heading"><h1>Change membership</h1><p>Choose a different plan or billing period before payment.</p></div>
    {initial.error&&<div className="notice-banner" role="alert">{initial.error}</div>}
    <div className="pricing-period"><PeriodSwitch interval={interval} href={p=>changeHref+"&interval="+p}/></div>
    <div className="pricing-grid">
      {(["starter","professional"] as Plan[]).map(plan=><article key={plan} className={"plan-card pricing-offer"+(plan==="professional"?" featured":"")}>
        <div className="summary-heading"><h2>{plans[plan].name}</h2>{plan===account.company.plan&&interval===selected&&<span className="subtle-badge available">Current selection</span>}</div>
        <p>{planDetails[plan].description}</p>
        <div className="pricing-amount"><PlanPrice plan={plan} interval={interval}/></div>
        <PlanFeatures plan={plan}/>
        <form method="post" action="/api/auth/account" className="auth-form change-plan-form">
          <input type="hidden" name="action" value="billing_selection"/>
          <input type="hidden" name="plan" value={plan}/>
          <input type="hidden" name="interval" value={interval}/>
          {plan==="starter"&&<label>Subscription region<RegionSelect selected={account.subscriptionRegionId}/></label>}
          <button type="submit" className={"button full "+(plan==="professional"?"primary":"secondary")}>{plan===account.company.plan&&interval===selected?"Keep":"Select"} {plans[plan].name} <ArrowRight size={17}/></button>
        </form>
      </article>)}
    </div>
    <p className="pricing-trust"><CreditCard size={17}/> No payment is taken when you change your selection.</p>
  </div>;
}
