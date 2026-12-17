"use client";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Bookmark,
  Building2,
  CreditCard,
  FileCheck2,
  LayoutDashboard,
  ListFilter,
  LockKeyhole,
  Settings,
  Target,
} from "lucide-react";
import { useFeed } from "./feed-provider";
import {
  EmptyFeed,
  FeedError,
  FeedStatus,
  LoadingCards,
  NoticeCard,
  NoticeExplorer,
} from "./notice-ui";
import { totals } from "@/lib/opportunities";

const sections = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "opportunities", label: "Opportunities", icon: ListFilter },
  { id: "saved", label: "Saved opportunities", icon: Bookmark },
  { id: "profile", label: "Company profile", icon: Building2 },
  { id: "alerts", label: "Email alerts", icon: Bell },
  { id: "subscription", label: "Subscription", icon: CreditCard },
  { id: "settings", label: "Settings", icon: Settings },
];
export function Dashboard({
  tab,
  member = false,
  initial = {},
}: {
  tab: string;
  member?: boolean;
  initial?: Record<string, string>;
}) {
  const { feed, loading, saved } = useFeed();
  const notices = feed?.opportunities || [],
    stats = totals(notices, feed ? Date.parse(feed.fetchedAt) : 0);
  const current = sections.find((s) => s.id === tab) || sections[0];
  return (
    <div className="container dashboard-page">
      <div className="dashboard-top">
        <div>
          <div className="eyebrow">MEMBER DASHBOARD</div>
          <h1>Your workspace</h1>
        </div>
        <span className="subtle-badge">
          <LockKeyhole size={14} /> {member ? "Test member" : "Account preview"}
        </span>
      </div>
      <div className="dashboard-shell">
        <aside className="dashboard-nav" aria-label="Dashboard navigation">
          <div className="dashboard-profile">
            <div className="avatar">OT</div>
            <div>
              <strong>{member ? "Test workspace" : "Preview workspace"}</strong>
              <small>{member ? "Signed in" : "Guest mode"}</small>
            </div>
          </div>
          <nav>
            {sections.map(({ id, label, icon: Icon }) => (
              <Link
                href={"/dashboard?tab=" + id}
                key={id}
                className={id === current.id ? "active" : ""}
              >
                <Icon size={19} />
                {label}
                {id === "saved" && saved.length > 0 && (
                  <span>{saved.length}</span>
                )}
              </Link>
            ))}
          </nav>
          <div className="dashboard-sidebar-foot">
            {member
              ? "Your saved opportunities are linked to this test account."
              : "Guest bookmarks are saved on this browser. Sign in for account-linked bookmarks."}{" "}
            Billing services are pending.
          </div>
        </aside>
        <div className="dashboard-content">
          {initial.saveError && (
            <div className="notice-banner" role="alert">
              Could not update saved opportunities. Please try again. Guest
              shortlists support up to 80 items.
            </div>
          )}
          <div className="dashboard-content-heading">
            <div>
              <h2>
                {current.id === "overview"
                  ? "Your contract radar"
                  : current.label}
              </h2>
              <p>
                {current.id === "overview"
                  ? "A snapshot of the latest published sales opportunities."
                  : "Member experience preview"}
              </p>
            </div>
            {["overview", "opportunities", "saved"].includes(current.id) && (
              <FeedStatus compact />
            )}
          </div>
          {current.id === "overview" && (
            <>
              <FeedError />
              <div className="dashboard-stats">
                {[
                  [
                    FileCheck2,
                    "New opportunities",
                    feed ? stats.newToday : "—",
                  ],
                  [Target, "Published opportunities", feed ? stats.count : "—"],
                  [Bookmark, "Saved opportunities", saved.length],
                ].map(([Icon, label, value]) => {
                  const Metric = Icon as typeof Bookmark;
                  return (
                    <div className="surface dashboard-stat" key={String(label)}>
                      <Metric size={21} />
                      <span>{String(label)}</span>
                      <strong>{String(value)}</strong>
                    </div>
                  );
                })}
              </div>
              <div className="notice-banner neutral">
                <LockKeyhole size={18} />
                <span>
                  {member
                    ? "Test member access is active. Billing and personalised matching are pending."
                    : "Personalised matching and account features are pending. This guest dashboard shows restricted opportunity previews."}
                </span>
              </div>
              <div className="dashboard-subheading">
                <h3>Latest opportunities</h3>
                <Link href="/dashboard?tab=opportunities">
                  View all <ArrowRight size={16} />
                </Link>
              </div>
              {!feed && loading ? (
                <LoadingCards count={4} />
              ) : notices.length ? (
                <div className="notice-grid dashboard-notices">
                  {notices.slice(0, 4).map((n) => (
                    <NoticeCard key={n.id} notice={n} />
                  ))}
                </div>
              ) : (
                <EmptyFeed />
              )}
            </>
          )}
          {current.id === "opportunities" && (
            <NoticeExplorer
              key={JSON.stringify(initial)}
              initial={initial}
              formAction="/dashboard"
              tab="opportunities"
            />
          )}
          {current.id === "saved" && (
            <NoticeExplorer
              key={JSON.stringify(initial)}
              initial={initial}
              formAction="/dashboard"
              tab="saved"
              onlySaved
            />
          )}
          {current.id === "profile" && (
            <section className="surface preview-form">
              <h3>Business information</h3>
              <p className="muted">
                Profile fields for future supplier matching. Your changes are
                not stored.
              </p>
              <fieldset disabled>
                <label>
                  Company name
                  <input placeholder="Your company" />
                </label>
                <label>
                  Products and services
                  <textarea placeholder="Describe the products or services you supply" />
                </label>
                <label>
                  Supplier sector
                  <select>
                    <option>Choose your sector</option>
                    {[
                      "Construction & infrastructure",
                      "Electrical & security",
                      "Heating & plumbing",
                      "Cleaning & hygiene",
                      "Waste management",
                      "Machinery & equipment",
                      "Transport & logistics",
                      "Food & catering",
                      "Landscaping",
                      "Furniture & textiles",
                    ].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Preferred order size
                  <select>
                    <option>Choose an order size</option>
                    <option>Under £10k</option>
                    <option>£10k–£50k</option>
                    <option>£50k+</option>
                  </select>
                </label>
                <label>
                  Service areas
                  <input placeholder="e.g. South East England" />
                </label>
              </fieldset>
              <button className="button primary" disabled>
                Save company profile
              </button>
              <p className="tiny muted">
                Available when account services are connected.
              </p>
            </section>
          )}
          {current.id === "alerts" && (
            <section className="surface preview-form">
              <h3>Opportunity notifications</h3>
              <p className="muted">
                Set your preferred email cadence once personalised matching is
                available.
              </p>
              <fieldset disabled>
                <label>
                  Frequency
                  <select>
                    <option>Daily digest</option>
                    <option>Weekly digest</option>
                  </select>
                </label>
                <label>
                  Notification email
                  <input type="email" placeholder="sales@company.co.uk" />
                </label>
              </fieldset>
              <button className="button primary" disabled>
                Save alerts
              </button>
            </section>
          )}
          {current.id === "subscription" && (
            <section className="surface preview-form">
              <h3>Membership</h3>
              <p className="muted">
                No active membership. Billing services are not connected in this
                preview.
              </p>
              <Link href="/pricing" className="button primary">
                View proposed plans <ArrowUpRight size={17} />
              </Link>
            </section>
          )}
          {current.id === "settings" && (
            <section className="surface preview-form">
              <h3>Account settings</h3>
              <p className="muted">
                Account management will be enabled with authentication. This
                workspace does not create a user account.
              </p>
              <Link className="button secondary" href="/login">
                View sign-in screen <ArrowUpRight size={16} />
              </Link>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
