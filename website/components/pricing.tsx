import Link from "next/link";
import { ArrowRight, Check, Info } from "lucide-react";
const plans = [
  {
    id: "starter",
    name: "Starter",
    description: "For independent suppliers focused on one market.",
    price: 29,
    features: [
      "One supplier sector",
      "Full published opportunity details",
      "Unlimited browsing and saved leads",
      "Daily opportunity alerts",
      "One user",
    ],
  },
  {
    id: "professional",
    name: "Professional",
    description: "For teams developing business across multiple markets.",
    price: 59,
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
        <span className="subtle-badge">Proposed membership plans</span>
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
              <strong>£{p.price}</strong>
              <span>/ month</span>
            </div>
            <p className="tiny muted">
              Proposed price · billing unavailable in preview
            </p>
            <Link
              href={"/register?plan=" + p.id}
              className={
                "button full " +
                (p.id === "professional" ? "primary" : "secondary")
              }
            >
              Choose {p.name} <ArrowRight size={17} />
            </Link>
            <div className="detail-divider" />
            <h3>Planned features</h3>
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
          These plans are a design preview. No payment is collected and no
          subscription is activated. You can browse the published opportunity
          previews while the membership service is being built.
        </span>
      </div>
      <div className="center-links">
        <Link href="/opportunities">
          Explore opportunities <ArrowRight size={16} />
        </Link>
        <Link href="/dashboard">
          Preview the member dashboard <ArrowRight size={16} />
        </Link>
      </div>
    </div>
  );
}
