import Link from "next/link";
import { prices, money, billingMode } from "@/lib/billing-model";
import { ArrowRight, Check, Info } from "lucide-react";
const plans = [
  {
    id: "starter",
    name: "Starter",
    description: "For independent suppliers focused on one market.",
    price: prices.starter,
    features: [
      "One supplier sector",
      "Full published opportunity details",
      "Unlimited browsing and saved leads",
      "Daily opportunity alerts (planned)",
      "One user",
    ],
  },
  {
    id: "professional",
    name: "Professional",
    description: "For teams developing business across multiple markets.",
    price: prices.professional,
    features: [
      "All supplier sectors",
      "Everything in Starter",
      "Advanced opportunity filters",
      "CSV export",
      "Up to three team members",
    ],
  },
];
export function Pricing() {
  const mode = billingMode();
  return (
    <div className="container inner-page pricing-page">
      <div className="center-heading">
        <div className="eyebrow">MEMBERSHIP</div>
        <h1>
          One new customer can
          <br />
          change your month.
        </h1>
        <p>
          Choose the level of contract intelligence that fits your business.
        </p>
        <span className="subtle-badge">Monthly or annual membership</span>
      </div>
      <div className="pricing-grid">
        {plans.map((p) => (
          <article
            className={
              "plan-card" + (p.id === "professional" ? " featured" : "")
            }
            key={p.id}
          >
            <div className="plan-header">
              <h2>{p.name}</h2>
              {p.id === "professional" && (
                <span className="subtle-badge available">
                  For growing teams
                </span>
              )}
            </div>
            <p>{p.description}</p>
            <div className="plan-price">
              <strong>{money(p.price.month)}</strong>
              <span>/ month</span>
            </div>
            <p className="tiny muted">
              Billed monthly · or {money(p.price.year)} billed annually
            </p>
            <Link
              href={"/register?plan=" + p.id + "&interval=month"}
              className={
                "button full " +
                (p.id === "professional" ? "primary" : "secondary")
              }
            >
              Choose monthly <ArrowRight size={17} />
            </Link>
            <Link href={"/register?plan=" + p.id + "&interval=year"} className="button secondary full">Choose annual · {money(p.price.year)} <ArrowRight size={17}/></Link>
            <div className="detail-divider" />
            <h3>Membership features</h3>
            <ul>
              {p.features.map((f) => (
                <li key={f}>
                  <Check size={18} />
                  {f}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <div className="notice-banner neutral pricing-note">
        <Info size={20} />
        <span>
          {mode==="test" ? "Stripe test mode — no real payments are collected." : mode==="live" ? "Secure recurring payments through Stripe." : "Product preview — payments are not enabled."} Email alerts are not yet available.
        </span>
      </div>
      <div className="center-links">
        <Link href="/opportunities">
          Explore opportunities <ArrowRight size={16} />
        </Link>
        <Link href="/dashboard">
          Member dashboard <ArrowRight size={16} />
        </Link>
      </div>
    </div>
  );
}
