import Link from "next/link";
import { ArrowRight, CalendarDays, CreditCard, Download, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import { money, hasCurrentSubscription, isManualTestAccess } from "@/lib/billing-model";
import type { Account } from "@/lib/accounts";
import { plans } from "@/lib/membership";
import { invoiceHistory } from "@/lib/billing";

export async function BillingPanel({account,initial}:{account:Account;initial:Record<string,string>}) {
  const {billing:b,billingMode:mode,company,role,entitled}=account;
  const admin=role==="admin";
  const hasSubscription=hasCurrentSubscription(b);
  const manual=isManualTestAccess(b);
  const canCancel=hasSubscription && !manual && !!b?.customerId && !!b.subscriptionId && !b.cancelAtEnd && b.status!=="review_required";
  const invoices=admin && !manual && b?.customerId ? await invoiceHistory(account).catch(()=>null):[];
  const status=b?.status||"not subscribed";
  const needsRegion=admin && account.plan==="starter" && !account.subscriptionRegionId;
  const date=b?.periodEnd?new Date(b.periodEnd).toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"Europe/London"}):"—";
  return <div className="billing-settings">
    {mode==="test"&&<p className="notice-banner neutral">Stripe test mode — no real money is collected.</p>}
    {mode==="unconfigured"&&<p className="notice-banner" role="alert">Billing is not configured correctly. Contact the administrator.</p>}
    {initial.checkout==="returned"&&<p className="notice-banner neutral">Stripe confirmation is pending. Refresh billing to check your latest subscription status.</p>}
    <section className="surface billing-card">
      <div className="billing-card-header">
        <div><span className="tiny muted">Current membership</span><h3>{plans[account.plan].name}</h3></div>
        <span className={"billing-status "+(entitled?"active":"inactive")}><span/>{entitled?"Active":needsRegion&&status==="active"?"Choose your region":status.replaceAll("_"," ")}</span>
      </div>
      <div className="billing-current-price">{manual?<span>Temporary test access · No payment</span>:b?.amount&&b.interval?<><strong>{money(b.amount)}</strong><span>/ {b.interval}</span></>:<span>Awaiting payment</span>}</div>
      <div className="billing-facts">
        <div><CalendarDays size={18}/><span>{b?.cancelAtEnd?"Access ends":"Current period ends"}<strong>{date}</strong></span></div>
        <div><ShieldCheck size={18}/><span>Opportunity access<strong>{entitled?(account.plan==="starter"?account.subscriptionRegionName:"All English regions"):"Locked"}</strong></span></div>
      </div>
      {needsRegion&&<p className="notice-banner neutral">Select your Starter region in <Link href="/dashboard?tab=profile">Company profile</Link> to unlock opportunity details.</p>}
      {manual&&<p className="notice-banner neutral">This account has temporary access without a Stripe subscription. Billing changes and cancellation are unavailable.</p>}
      {!manual&&b?.cancelAtEnd&&<p className="notice-banner neutral">Cancellation scheduled. Access remains available for the paid billing period.</p>}
      {!admin?<p className="muted">Your company administrator manages payments and subscription changes.</p>:<>
        {!manual&&b?.customerId&&<div className="billing-actions">
          <form action="/api/billing/portal" method="post"><button className="button primary"><CreditCard size={17}/> Manage billing <ExternalLink size={15}/></button></form>
          <form action="/api/billing/refresh" method="post"><button className="button secondary"><RefreshCw size={16}/> Refresh billing</button></form>
          {canCancel&&<form action="/api/billing/portal" method="post"><input type="hidden" name="action" value="cancel"/><button className="button secondary">Cancel membership <ExternalLink size={15}/></button></form>}
        </div>}
        {hasSubscription&&!manual&&<p className="muted tiny">In Stripe you can change plan or billing interval, update your card, or download invoices. Cancel membership opens Stripe for confirmation; access continues until the paid period ends. Additional team members lose access if you switch to Starter. Select one English region in your company profile after downgrading if you have not already selected one.</p>}
        {entitled&&<Link className="summary-change billing-explore" href="/dashboard?tab=opportunities">Explore your opportunities <ArrowRight size={16}/></Link>}
      </>}
    </section>
    {admin&&<section className="surface billing-card invoice-card">
      <h3>Invoice history</h3>
      {invoices===null?<p className="muted">Invoice history temporarily unavailable.</p>:!invoices.length?<p className="muted">No invoices synced yet.</p>:<div className="legal-table-wrap"><table className="legal-table"><thead><tr><th>Invoice</th><th>Date</th><th>Status</th><th>Paid / due</th><th>Document</th></tr></thead><tbody>{invoices.map((i,n)=><tr key={n}><td>{i.number}</td><td>{i.date.toLocaleDateString("en-GB")}</td><td>{i.status}</td><td>{money(i.amountPaid)} / {money(i.amountDue)}</td><td className="invoice-links">{i.hostedUrl&&<a href={i.hostedUrl} target="_blank" rel="noreferrer">View</a>}{i.pdf&&<a href={i.pdf} target="_blank" rel="noreferrer" aria-label={"Download "+i.number}><Download size={15}/> PDF</a>}</td></tr>)}</tbody></table></div>}
    </section>}
  </div>;
}
