import Link from "next/link";
import { Check } from "lucide-react";
import { money, prices, type Interval } from "@/lib/billing-model";
import { plans, type Plan } from "@/lib/membership";

export const planDetails = {
  starter: {
    description: "For suppliers focused on one English region.",
    features: ["One English region", "All supplier sectors", "Full opportunity and contractor details", "Unlimited browsing and saved opportunities", "One user"],
  },
  professional: {
    description: "For teams working across England.",
    features: ["All nine English regions", "All supplier sectors", "Full opportunity and contractor details", "Advanced filters and CSV export", "Up to three users"],
  },
};

export function annualSaving(plan: Plan) {
  return Math.round((1 - prices[plan].year / (12 * prices[plan].month)) * 100);
}

export function PeriodSwitch({ interval, href }: { interval: Interval; href: (interval: Interval) => string }) {
  return (
    <nav className="period-switch" aria-label="Billing period">
      <Link href={href("month")} aria-current={interval === "month" ? "true" : undefined}>Monthly</Link>
      <Link href={href("year")} aria-current={interval === "year" ? "true" : undefined}>Annually <span>Save up to 21%</span></Link>
    </nav>
  );
}

export function PlanPrice({ plan, interval }: { plan: Plan; interval: Interval }) {
  return <>
    <div className="plan-price">
      <strong>{money(prices[plan][interval])}</strong>
      <span>/ {interval === "month" ? "month" : "year"}</span>
    </div>
    <p className="price-detail">No VAT charged · billed {interval === "month" ? "monthly" : "annually"}</p>
    {interval === "year" && <p className="price-saving">{money(Math.round(prices[plan].year / 12))}/month equivalent · save {annualSaving(plan)}%</p>}
  </>;
}

export function PlanFeatures({ plan }: { plan: Plan }) {
  return <ul className="plan-features">{planDetails[plan].features.map(f => <li key={f}><Check size={17} aria-hidden="true"/>{f}</li>)}</ul>;
}

export function SignupSteps({ current, payment = true }: { current: "plan" | "account" | "verify" | "payment"; payment?: boolean }) {
  const steps = [["plan","Choose plan"],["account","Account"],["verify","Verify email"],...(payment ? [["payment","Payment"]] : [])];
  const index = steps.findIndex(([id]) => id === current);
  return <ol className="signup-steps" aria-label="Registration progress">
    {steps.map(([id,name],i) => <li key={id} aria-current={id===current?"step":undefined} className={i<index?"complete":i===index?"current":""}>
      <span className="step-marker">{i<index?<Check size={14} aria-hidden="true"/>:i+1}</span>
      <span>{name}</span>
    </li>)}
  </ol>;
}

export function PlanRecap({ plan, interval, changeHref }: { plan: Plan; interval: Interval; changeHref?: string }) {
  return <aside className="surface signup-summary" aria-label="Selected membership">
    <div className="summary-heading"><h2>{plans[plan].name}</h2>{changeHref&&<Link href={changeHref} className="summary-change">Change</Link>}</div>
    <p className="muted">{planDetails[plan].description}</p>
    <PlanPrice plan={plan} interval={interval}/>
    <div className="detail-divider"/>
    <PlanFeatures plan={plan}/>
  </aside>;
}
