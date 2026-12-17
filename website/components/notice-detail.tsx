"use client";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  FileText,
  Info,
  LockKeyhole,
  MapPin,
  PoundSterling,
  Tag,
} from "lucide-react";
import { useFeed } from "./feed-provider";
import { dateLabel, formatRange, PERIODS } from "@/lib/opportunities";
import {
  FeedError,
  LoadingDetail,
  SaveButton,
  BasisBadge,
  Confidence,
} from "./notice-ui";
export function NoticeDetail({ id }: { id: string }) {
  const { feed, loading, error } = useFeed();
  const n = feed?.opportunities.find((n) => n.id === id);
  return (
    <div className="container inner-page">
      <Link className="back-link" href="/opportunities">
        <ArrowLeft size={16} /> All opportunities
      </Link>
      <FeedError />
      {!n ? (
        loading ? (
          <LoadingDetail />
        ) : error ? null : (
          <div className="empty-state">
            <FileText size={30} />
            <h2>Opportunity unavailable</h2>
            <p>It may have been removed from publication.</p>
            <Link className="button secondary" href="/opportunities">
              Browse opportunities
            </Link>
          </div>
        )
      ) : (
        <>
          <div className="detail-heading">
            <div>
              <BasisBadge basis={n.basis} />
              <span className="muted tiny">
                {" "}
                · Published {dateLabel(n.createdAt)}
              </span>
              <h1>{n.member?.offer || n.title}</h1>
              <p>
                {n.member ? (
                  n.member.contractor
                ) : (
                  <>
                    <LockKeyhole size={18} /> Contractor and project identity
                    are members-only details.
                  </>
                )}
              </p>
            </div>
            <SaveButton id={n.id} label />
          </div>
          <div className="detail-grid">
            <div className="detail-main">
              <section className="surface detail-facts">
                <div>
                  <span className="detail-label">
                    <PoundSterling size={16} /> Estimated sale value
                  </span>
                  <strong>{formatRange(n)}</strong>
                  <small>
                    {n.band} · {n.period ? PERIODS[n.period] : "Period unknown"}
                  </small>
                </div>
                <div>
                  <span className="detail-label">
                    <Tag size={16} /> Price confidence
                  </span>
                  <strong>
                    <Confidence n={n} />
                  </strong>
                  <small>Indicative AI estimate</small>
                </div>
              </section>
              <section className="surface detail-section">
                <h2>Supplier sectors</h2>
                <ul className="cpv-list">
                  {n.sectors.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                <p>
                  <MapPin size={16} /> Work location:{" "}
                  {n.locations.join(", ") || "Not stated"}
                </p>
                <p>
                  <CalendarDays size={16} /> Published {dateLabel(n.createdAt)}
                </p>
              </section>
              <section className="surface notice-analysis">
                <Info size={24} />
                <div>
                  <h3>About this opportunity</h3>
                  <p>
                    Identified by analysis of a UK public contract. Values are
                    indicative potential sales, and an outstanding order is not
                    guaranteed.
                  </p>
                </div>
              </section>
            </div>
            <aside className="detail-side">
              {n.member ? (
                <section className="surface detail-section">
                  <h2>Contract details</h2>
                  <h3>{n.member.tender}</h3>
                  <p>{n.member.description}</p>
                  <h3>Acceptance rationale</h3>
                  <p>{n.member.rationale}</p>
                  {n.member.noticeUrl && (
                    <a
                      className="button secondary full"
                      href={n.member.noticeUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Original notice <ArrowUpRight size={16} />
                    </a>
                  )}
                </section>
              ) : (
                <section className="surface detail-section">
                  <h2>
                    <LockKeyhole size={20} /> Members-only information
                  </h2>
                  <p className="muted">
                    The contractor identity, specific product, contact
                    information, original contract, full evidence and dates are
                    protected.
                  </p>
                  <div className="detail-divider" />
                  <p className="muted">
                    Sign in to your test member account to view the available
                    details. Paid membership is not yet connected.
                  </p>
                  <Link className="button primary full" href="/login">
                    Sign in <ArrowUpRight size={16} />
                  </Link>
                </section>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
