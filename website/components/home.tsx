"use client";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  ChevronDown,
  Database,
  FileCheck2,
  Layers3,
  LockKeyhole,
  RadioTower,
  Search,
  Sparkles,
  Target,
} from "lucide-react";
import {
  FeedStatus,
  FeedError,
  LoadingCards,
  NoticeCard,
  EmptyFeed,
} from "./notice-ui";
import { useFeed } from "./feed-provider";
import { formatRange, dateLabel, totals } from "@/lib/opportunities";

export function Home() {
  const { feed, loading, error } = useFeed();
  const notices = feed?.opportunities || [];
  const stats = totals(notices, feed ? Date.parse(feed.fetchedAt) : 0);
  const topCategories = Object.entries(
    notices.reduce<Record<string, number>>((acc, n) => {
      for (const sector of n.sectors) acc[sector] = (acc[sector] || 0) + 1;
      return acc;
    }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <div className="eyebrow on-dark">
              <span className="signal-dot" /> UK CONTRACT INTELLIGENCE
            </div>
            <h1>
              Find your next
              <br className="desktop-break" /> customer in the{" "}
              <em>contract awards.</em>
            </h1>
            <p>
              Discover businesses that have just won public contracts across the
              UK. Understand the work ahead and identify where your products or
              services could fit.
            </p>
            <div className="hero-actions">
              <Link className="button accent large" href="/opportunities">
                Explore opportunities <ArrowRight size={19} />
              </Link>
              <Link className="button dark-outline large" href="/pricing">
                View membership
              </Link>
            </div>
            <div className="hero-source">
              <FileCheck2 size={17} />
              <span>Public data from Find a Tender</span>
              <span className="hero-source-divider" />
              <span>AI-reviewed opportunities</span>
            </div>
          </div>
          <div className="hero-console">
            <div className="console-heading">
              <div className="console-icon">
                <RadioTower size={20} />
              </div>
              <div>
                <strong>Sales intelligence</strong>
                <span>UK public procurement</span>
              </div>
              <span className="live-label">
                <span className="signal-dot" />
                {feed && !error ? "LIVE" : "FEED"}
              </span>
            </div>
            <div className="console-stats">
              <div>
                <span>Opportunities · last 24h</span>
                <strong>
                  {feed ? stats.newToday.toLocaleString("en-GB") : "—"}
                </strong>
              </div>
              <div>
                <span>Published opportunities</span>
                <strong>
                  {feed ? stats.count.toLocaleString("en-GB") : "—"}
                </strong>
              </div>
            </div>
            <div className="console-list-head">
              <span>RECENT SALES OPPORTUNITIES</span>
              <span>EST. SALE</span>
            </div>
            {notices.slice(0, 3).map((n) => (
              <Link
                className="console-row"
                key={n.id}
                href={"/opportunities/" + n.id}
              >
                <span className="console-row-icon">
                  <FileCheck2 size={19} />
                </span>
                <div className="console-row-text">
                  <strong>{n.member?.offer || n.title}</strong>
                  <small>
                    {n.band} · {dateLabel(n.createdAt)}
                  </small>
                </div>
                <div className="console-value">{formatRange(n, true)}</div>
              </Link>
            ))}
            {!notices.length &&
              (loading ? (
                <div className="console-placeholder">
                  <div className="skeleton" />
                  <div className="skeleton medium" />
                  <div className="skeleton" />
                  <div className="skeleton medium" />
                </div>
              ) : (
                <p className="console-placeholder">
                  {error
                    ? "Live feed temporarily unavailable."
                    : "No published opportunities yet."}
                </p>
              ))}
            <div className="console-footer">
              <FeedStatus compact />
              <Link
                href="/opportunities"
                aria-label="Open live opportunity feed"
              >
                <ArrowUpRight size={17} />
              </Link>
            </div>
          </div>
        </div>
      </section>
      <div className="stat-band">
        <div className="container stat-grid">
          {[
            [FileCheck2, "Published opportunities", stats.count],
            [Target, "New in last 24h", stats.newToday],
            [Building2, "Supplier sectors", stats.sectors],
            [Layers3, "With price estimates", stats.priced],
          ].map(([Icon, label, value]) => {
            const MetricIcon = Icon as typeof FileCheck2;
            return (
              <div className="stat-cell" key={String(label)}>
                <span className="stat-icon">
                  <MetricIcon size={22} strokeWidth={1.7} />
                </span>
                <div>
                  <span>{String(label)}</span>
                  <strong>
                    {feed ? Number(value).toLocaleString("en-GB") : "—"}
                  </strong>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <section className="section container latest-section">
        <div className="section-heading">
          <div>
            <div className="eyebrow">LIVE DATA</div>
            <h2>Latest sales opportunities</h2>
            <p>
              Explore potential purchases identified from recently awarded UK
              contracts.
            </p>
          </div>
          <Link className="button secondary" href="/opportunities">
            View all opportunities <ArrowRight size={17} />
          </Link>
        </div>
        <div className="feed-info-bar">
          <FeedStatus />
          <span>
            AI-assessed potential sales ·{" "}
            {notices.some((n) => n.member)
              ? "Test member access"
              : "Contractor details locked"}
          </span>
        </div>
        <FeedError />
        {!feed && loading ? (
          <LoadingCards />
        ) : notices.length ? (
          <div className="notice-grid">
            {notices.slice(0, 6).map((n) => (
              <NoticeCard key={n.id} notice={n} />
            ))}
          </div>
        ) : (
          <EmptyFeed />
        )}
      </section>
      <section className="how-section" id="how-it-works">
        <div className="container section">
          <div className="section-heading">
            <div>
              <div className="eyebrow">HOW IT WORKS</div>
              <h2>From public awards to sales intelligence</h2>
              <p>
                Built for suppliers who want to reach contractors at the right
                time.
              </p>
            </div>
          </div>
          <div className="steps-grid">
            <article className="step">
              <div className="step-icon">
                <Database size={27} />
              </div>
              <div className="step-heading">
                <h3>Monitor awarded contracts</h3>
                <span className="subtle-badge available">
                  <Check size={13} /> Available
                </span>
              </div>
              <p>
                We collect recent award and contract details notices from the UK
                government's Find a Tender service.
              </p>
            </article>
            <article className="step">
              <div className="step-icon">
                <Sparkles size={27} />
              </div>
              <div className="step-heading">
                <h3>Identify buying needs</h3>
                <span className="subtle-badge available">
                  <Check size={13} /> Available
                </span>
              </div>
              <p>
                Our analysis identifies plausible purchases, relevant supplier
                sectors and indicative sale values for each contractor.
              </p>
            </article>
            <article className="step">
              <div className="step-icon">
                <Target size={27} />
              </div>
              <div className="step-heading">
                <h3>Build your sales pipeline</h3>
                <span className="subtle-badge">Preview</span>
              </div>
              <p>
                Browse opportunities, save relevant opportunities and explore
                the member dashboard. Personalised matching and alerts will
                follow.
              </p>
            </article>
          </div>
        </div>
      </section>
      <section className="container section">
        <div className="section-heading">
          <div>
            <div className="eyebrow">FIND YOUR MARKET</div>
            <h2>Browse by supplier sector</h2>
            <p>
              Find opportunities in the supplier sectors relevant to your
              business.
            </p>
          </div>
          <Link className="button secondary" href="/opportunities">
            Browse all <ArrowRight size={17} />
          </Link>
        </div>
        <div className="categories-grid">
          {topCategories.map(([category, count]) => (
            <Link
              className="category-card"
              key={category}
              href={"/opportunities?category=" + encodeURIComponent(category)}
            >
              <span className="category-icon">
                <Layers3 size={20} />
              </span>
              <div>
                <strong>{category}</strong>
                <small>
                  {count} {count === 1 ? "opportunity" : "opportunities"}
                </small>
              </div>
              <ArrowUpRight size={17} />
            </Link>
          ))}
          {!topCategories.length && (
            <div className="category-wait">
              <Search size={20} />{" "}
              {loading
                ? "Loading supplier sectors…"
                : "New sectors will appear as opportunities are published."}
            </div>
          )}
        </div>
      </section>
      <section className="container section">
        <div className="membership-callout">
          <div>
            <div className="eyebrow on-dark">
              <LockKeyhole size={14} /> MEMBERSHIP PREVIEW
            </div>
            <h2>Put new business on your radar.</h2>
            <p>
              Get a first look at the platform and the membership plans we are
              preparing for UK suppliers.
            </p>
          </div>
          <div className="callout-actions">
            <Link className="button accent large" href="/register">
              Explore membership <ArrowRight size={18} />
            </Link>
            <Link className="light-link" href="/dashboard">
              Tour the member dashboard <ArrowUpRight size={15} />
            </Link>
          </div>
        </div>
      </section>
      <section className="container section faq-section">
        <div className="section-heading">
          <div>
            <div className="eyebrow">QUESTIONS</div>
            <h2>Good to know</h2>
          </div>
        </div>
        <div className="faq-list">
          {[
            [
              "Where does the data come from?",
              "We analyse UK Find a Tender award and contract notices (UK6 and UK7) and publish accepted potential sales opportunities to the opportunity feed.",
            ],
            [
              "Are these confirmed purchasing requests?",
              "No. These are potential purchasing needs inferred from awarded contracts. Actual demand, quantities and supplier availability require confirmation.",
            ],
            [
              "What does the estimated sale value represent?",
              "An indicative estimate for the product or service identified by the analysis, with a price band, time basis and confidence level. Actual expenditure may differ.",
            ],
            [
              "Can I buy a subscription today?",
              "Membership, sign-in and account screens are currently a product preview. Payments and account services will be connected in a later release.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <ChevronDown size={20} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
