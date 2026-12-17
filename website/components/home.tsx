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
import { formatValue, dateLabel, totals } from "@/lib/notices";

export function Home() {
  const { feed, loading, error } = useFeed();
  const notices = feed?.notices || [];
  const stats = totals(notices);
  const topCategories = Object.entries(
    notices.reduce<Record<string, number>>(
      (acc, n) => ((acc[n.category] = (acc[n.category] || 0) + 1), acc),
      {},
    ),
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
              <span>Latest 24-hour window</span>
            </div>
          </div>
          <div className="hero-console">
            <div className="console-heading">
              <div className="console-icon">
                <RadioTower size={20} />
              </div>
              <div>
                <strong>Award intelligence</strong>
                <span>UK public procurement</span>
              </div>
              <span className="live-label">
                <span className="signal-dot" />
                {feed && !feed.stale && !error ? "LIVE" : "FEED"}
              </span>
            </div>
            <div className="console-stats">
              <div>
                <span>Notices · last 24h</span>
                <strong>
                  {feed ? stats.count.toLocaleString("en-GB") : "—"}
                </strong>
              </div>
              <div>
                <span>Unique procurements</span>
                <strong>
                  {feed ? stats.procurements.toLocaleString("en-GB") : "—"}
                </strong>
              </div>
            </div>
            <div className="console-list-head">
              <span>RECENT AWARDS & CONTRACTS</span>
              <span>VALUE</span>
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
                  <strong>{n.title}</strong>
                  <small>
                    {n.stage} · {dateLabel(n.published)}
                  </small>
                </div>
                <div className="console-value">
                  {formatValue(n.value, true)}
                </div>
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
                    : "No recent notices in the current window."}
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
            [FileCheck2, "Recent notices", stats.count],
            [Target, "Contract award notices", stats.awards],
            [Building2, "Contract details notices", stats.contracts],
            [Layers3, "Unique procurements", stats.procurements],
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
                  <small>Last 24 hours</small>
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
            <h2>Recently awarded contracts</h2>
            <p>Explore the latest UK6 and UK7 notices as they are published.</p>
          </div>
          <Link className="button secondary" href="/opportunities">
            View all notices <ArrowRight size={17} />
          </Link>
        </div>
        <div className="feed-info-bar">
          <FeedStatus />
          <span>
            Showing published notices, before sales opportunity analysis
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
                <span className="subtle-badge">Planned</span>
              </div>
              <p>
                Our analysis will identify plausible purchases, relevant
                supplier sectors and indicative sale values for each contractor.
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
                Browse awards, save relevant notices and explore the member
                dashboard. Personalised matching and alerts will follow.
              </p>
            </article>
          </div>
        </div>
      </section>
      <section className="container section">
        <div className="section-heading">
          <div>
            <div className="eyebrow">FIND YOUR MARKET</div>
            <h2>Browse by contract category</h2>
            <p>
              Categories are based on the published procurement classifications.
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
                  {count} {count === 1 ? "notice" : "notices"} · Last 24h
                </small>
              </div>
              <ArrowUpRight size={17} />
            </Link>
          ))}
          {!topCategories.length && (
            <div className="category-wait">
              <Search size={20} />{" "}
              {loading
                ? "Loading live categories…"
                : "Browse the feed for available contract categories."}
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
              "The live feed uses award notices (UK6) and contract details notices (UK7) from the UK Find a Tender API. Its current window covers the last 24 hours.",
            ],
            [
              "Are these confirmed purchasing requests?",
              "No. These are public contract award records. A contractor may have additional purchasing needs, but those needs are not confirmed by the award itself.",
            ],
            [
              "What does the contract value represent?",
              "It is the public contract or award value reported in the notice, with its VAT basis where available. It is not an estimate of what the contractor will spend with your business.",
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
