import Link from "next/link";
import { ArrowRight, CalendarDays, CreditCard, Download, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import { money, hasCurrentSubscription } from "@/lib/billing-model";
import type { Account } from "@/lib/accounts";
import { plans } from "@/lib/membership";
import { SectorSelect } from "./auth-preview";
import { invoiceHistory } from "@/lib/billing";

export async function BillingPanel({account,initial}:{account:Account;initial:Record<string,string>}) {
  const {billing:b,billingMode:mode,company,role,entitled}=account;
  const admin=role==="admin";
  const hasSubscription=hasCurrentSubscription(b);
  const invoices=admin && b?.customerId ? await invoiceHistory(account).catch(()=>null):[];
  const status=b?.status||"not subscribed";
  const needsSector=admin && account.plan==="starter" && !company.sector;
  const date=b?.periodEnd?new Date(b.periodEnd).toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"Europe/London"}):"—";
  return <div className="billing-settings">
    {mode==="test"&&<p className="notice-banner neutral">Stripe test mode — no real money is collected.</p>}
    {mode==="unconfigured"&&<p className="notice-banner" role="alert">Billing is not configured correctly. Contact the administrator.</p>}
    {initial.checkout==="returned"&&<p className="notice-banner neutral">Stripe confirmation is pending. Refresh billing to check your latest subscription status.</p>}
    <section className="surface billing-card">
      <div className="billing-card-header">
        <div><span className="tiny muted">Current membership</span><h3>{plans[account.plan].name}</h3></div>
        <span className={"billing-status "+(entitled?"active":"inactive")}><span/>{entitled?"Active":needsSector&&status==="active"?"Choose your sector":status.replaceAll("_"," ")}</span>
      </div>
      <div className="billing-current-price">{b?.amount&&b.interval?<><strong>{money(b.amount)}</strong><span>/ {b.interval}</span></>:<span>Awaiting payment</span>}</div>
      <div className="billing-facts">
        <div><CalendarDays size={18}/><span>{b?.cancelAtEnd?"Access ends":"Current period ends"}<strong>{date}</strong></span></div>
        <div><ShieldCheck size={18}/><span>Opportunity access<strong>{entitled?(account.plan==="starter"?company.sector:"All sectors"):"Locked"}</strong></span></div>
      </div>
      {needsSector&&<p className="notice-banner neutral">Select your Starter sector below to unlock the opportunity details included in your membership.</p>}
      {b?.cancelAtEnd&&<p className="notice-banner neutral">Cancellation scheduled. Access remains available for the paid billing period.</p>}
      {!admin?<p className="muted">Your company administrator manages payments and subscription changes.</p>:<>
        {b?.customerId&&<div className="billing-actions">
          <form action="/api/billing/portal" method="post"><button className="button primary"><CreditCard size={17}/> Manage billing <ExternalLink size={15}/></button></form>
          <form action="/api/billing/refresh" method="post"><button className="button secondary"><RefreshCw size={16}/> Refresh billing</button></form>
        </div>}
        {hasSubscription&&<p className="muted tiny">In Stripe you can change plan or billing interval, update your card, download invoices, or cancel your subscription. Additional team members lose access if you switch to Starter.</p>}
        {entitled&&<Link className="summary-change billing-explore" href="/dashboard?tab=opportunities">Explore your opportunities <ArrowRight size={16}/></Link>}
      </>}
    </section>
    {admin&&<details className="surface billing-card billing-sector" open={needsSector||undefined}>
      <summary>{account.plan==="starter"?"Manage your sector":"Primary supplier sector"}</summary>
      <form method="post" action="/api/auth/account" className="auth-form change-plan-form">
        <input name="action" type="hidden" value="sector"/>
        <label>Supplier sector <SectorSelect selected={company.sector}/></label>
        <p className="tiny muted">Starter sector changes are limited to once every 30 days. Professional includes all sectors; your primary sector affects ordering.</p>
        <button className="button secondary" type="submit">Save sector</button>
      </form>
    </details>}
    {admin&&<section className="surface billing-card invoice-card">
      <h3>Invoice history</h3>
      {invoices===null?<p className="muted">Invoice history temporarily unavailable.</p>:!invoices.length?<p className="muted">No invoices synced yet.</p>:<div className="legal-table-wrap"><table className="legal-table"><thead><tr><th>Invoice</th><th>Date</th><th>Status</th><th>Paid / due</th><th>Document</th></tr></thead><tbody>{invoices.map((i,n)=><tr key={n}><td>{i.number}</td><td>{i.date.toLocaleDateString("en-GB")}</td><td>{i.status}</td><td>{money(i.amountPaid)} / {money(i.amountDue)}</td><td className="invoice-links">{i.hostedUrl&&<a href={i.hostedUrl} target="_blank" rel="noreferrer">View</a>}{i.pdf&&<a href={i.pdf} target="_blank" rel="noreferrer" aria-label={"Download "+i.number}><Download size={15}/> PDF</a>}</td></tr>)}</tbody></table></div>}
    </section>}
  </div>;
}
