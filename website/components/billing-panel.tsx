import { money,prices,type Interval } from "@/lib/billing-model";
import type { Account } from "@/lib/accounts";
import type { Plan } from "@/lib/membership";
import { SectorSelect } from "./auth-preview";
import { invoiceHistory } from "@/lib/billing";

export async function BillingPanel({account,initial}:{account:Account;initial:Record<string,string>}) {
  const {billing:b,billingMode:mode,company,role,entitled}=account;
  const admin=role==="admin", hasSubscription=!!b?.subscriptionId && !["canceled","incomplete_expired"].includes(b.status||"");
  const selectedInterval=company.billingInterval||"month";
  const invoices=admin ? await invoiceHistory(account).catch(()=>null):[];
  const status=b?.status||"not subscribed";
  return <div className="membership-stack">
    <section className="surface preview-form">
      <h3>Membership &amp; billing</h3>
      <p><strong>{account.plan==="starter"?"Starter":"Professional"}</strong> · {status.replaceAll("_"," ")}{entitled ? " · access enabled":" · opportunity details locked"}</p>
      {mode==="test" && <p className="notice-banner neutral">Stripe test mode — no real money will be collected.</p>}
      {mode==="unconfigured" && <p className="notice-banner">Billing is not configured correctly. Contact the administrator.</p>}
      {initial.checkout==="returned" && <p className="notice-banner neutral">Checkout returned. Access is enabled only after Stripe confirms payment. Refresh billing if confirmation is still pending.</p>}
      {initial.checkout==="canceled" && <p className="notice-banner neutral">Checkout was canceled. No membership change has been assumed.</p>}
      {initial.checkout==="refresh" && <p className="notice-banner neutral">Returned from Stripe. Use Refresh billing to retrieve any changes not yet received by webhook.</p>}
      {b?.amount && b.interval && <p>{money(b.amount)} / {b.interval} · {b.cancelAtEnd?"Cancels at period end":"Current period ends"} {b.periodEnd ? new Date(b.periodEnd).toLocaleDateString("en-GB"):"—"}</p>}
      {!admin?<p>Your company administrator manages payment and subscription changes.</p>:<>
        <form method="post" action="/api/auth/account">
          <input name="action" type="hidden" value="sector"/>
          <label>Starter sector <SectorSelect selected={company.sector}/></label>
          <p className="tiny muted">Required for Starter access. You may change your sector once every 30 days. Professional includes all sectors.</p>
          <button className="button secondary">Save sector</button>
        </form>
        {!hasSubscription && mode!=="unconfigured" && <form action="/api/billing/checkout" method="post" className="membership-stack">
          <h3>Choose a subscription</h3>
          <label>Plan<select name="plan" defaultValue={account.plan}><option value="starter">Starter — 1 user, 1 sector</option><option value="professional">Professional — 3 users, all sectors</option></select></label>
          <fieldset className="billing-choices"><legend>Billing interval</legend>
          {(["month","year"] as Interval[]).map(i=><label key={i}><input type="radio" name="interval" value={i} defaultChecked={i===selectedInterval}/><span>{i==="month"?"Monthly":"Annual"}<small>Starter {money(prices.starter[i])} · Professional {money(prices.professional[i])}</small></span></label>)}
          </fieldset>
          <p className="tiny muted">Recurring payment. Stripe Checkout confirms the final total and renewal terms before you pay.</p>
          <button className="button primary">Continue to secure checkout</button>
        </form>}
        {b?.customerId && <div className="membership-stack">
          <form action="/api/billing/portal" method="post"><button className="button primary">Manage billing in Stripe</button></form>
          <p className="tiny muted">Change plan or billing interval, update payment details, cancel at the end of the billing period, or download invoices. Stripe displays any prorated charge or credit before confirming changes. Additional team members lose access on Starter; select a Starter sector before switching.</p>
          <form action="/api/billing/refresh" method="post"><button className="button secondary">Refresh billing</button></form>
        </div>}
      </>}
    </section>
    {admin&&<section className="surface preview-form"><h3>Invoice history</h3>
      {invoices===null?<p>Invoice history temporarily unavailable.</p>:!invoices.length?<p>No invoices synced yet.</p>:<div className="legal-table-wrap"><table className="legal-table"><thead><tr><th>Invoice</th><th>Date</th><th>Status</th><th>Paid / due</th><th>Document</th></tr></thead><tbody>{invoices.map((i,n)=><tr key={n}><td>{i.number}</td><td>{i.date.toLocaleDateString("en-GB")}</td><td>{i.status}</td><td>{money(i.amountPaid)} / {money(i.amountDue)}</td><td>{i.hostedUrl&&<a href={i.hostedUrl} target="_blank" rel="noreferrer">View </a>}{i.pdf&&<a href={i.pdf} target="_blank" rel="noreferrer">PDF</a>}</td></tr>)}</tbody></table></div>}
      <p className="tiny muted">Your Stripe billing portal also contains invoices and download options.</p>
    </section>}
  </div>;
}
