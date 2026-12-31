"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  FileText,
  LockKeyhole,
  MapPin,
  PoundSterling,
  Building2,
  Globe,
  Mail,
  Phone,
} from "lucide-react";
import { useFeed } from "./feed-provider";
import { dateLabel, formatRange, PERIODS } from "@/lib/opportunities";
import {
  FeedError,
  LoadingDetail,
  SaveButton,
  BasisBadge,
} from "./notice-ui";
function ContractDetails({ title, description }: { title: string; description: string }) {
  const bodyId = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  // Keep a native disclosure usable before hydration or with JavaScript disabled.
  const [overflowing, setOverflowing] = useState(true);
  useEffect(() => {
    const box = viewport.current, text = content.current;
    if (!box || !text) return;
    const measure = () => setOverflowing(box.scrollHeight > box.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(text);
    return () => observer.disconnect();
  }, [title, description]);
  return (
    <div className="detail-contract-slot">
      <section className="surface detail-section detail-contract">
        <h2>Contract details</h2>
        <div className="detail-contract-copy" id={bodyId} ref={viewport}>
          <div ref={content}>
            <h3>{title}</h3>
            <p className="scope-text">{description}</p>
          </div>
        </div>
        <details className="detail-contract-toggle" data-overflow={overflowing}>
          <summary aria-controls={bodyId} aria-label="Show or hide full contract details">
            <span className="detail-contract-more" aria-hidden="true">…</span>
            <span className="detail-contract-less" aria-hidden="true">Show less</span>
          </summary>
        </details>
      </section>
    </div>
  );
}
export function NoticeDetail({
  id,
  signedIn = false,
  publicSummary = "",
}: {
  id: string;
  signedIn?: boolean;
  publicSummary?: string;
}) {
  const { feed, loading, error, savedError } = useFeed();
  const n = feed?.opportunities.find((n) => n.id === id);
  return (
    <div className="container inner-page">
      <Link className="back-link" href="/opportunities">
        <ArrowLeft size={16} /> All opportunities
      </Link>
      <FeedError />
      {savedError && <div className="notice-banner" role="alert">{savedError}</div>}
      {!n ? (
        loading ? (
          <LoadingDetail />
        ) : error ? null : (
          <div className="empty-state">
            <FileText size={30} />
            <h2>Opportunity unavailable</h2>
            <p>It may be outside your membership region or no longer published.</p>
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
              {n.member ? (
                <div className="detail-winner">
                  <span>Winning company</span>
                  <strong>{n.member.contractor || "Not stated"}</strong>
                </div>
              ) : (
                <p>
                  <LockKeyhole size={18} /> Contractor and project identity
                  are members-only details.
                </p>
              )}
            </div>
            <SaveButton id={n.id} label />
          </div>
          <div className="detail-grid">
            <div className="detail-main detail-overview">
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
              </section>
              <section className="surface detail-section detail-work">
                <h2><MapPin size={18} /> Work location</h2>
                <p>{n.locations.join(", ") || "Not stated"}</p>
              </section>
              {!n.member && (
                <section className="surface detail-section detail-work">
                  <h2><CalendarDays size={18} /> Work start date</h2>
                  <p>Members only</p>
                </section>
              )}
            </div>
            {n.member ? (
              <>
                  <section className="surface detail-section detail-contact">
                    <h2>
                      <Building2 size={20} /> Contractor contact
                    </h2>
                    <h3>{n.member.contractor}</h3>
                    {n.member.contact.name && <p>{n.member.contact.name}</p>}
                    {n.member.contact.email && (
                      <p>
                        <Mail size={16} />{" "}
                        {/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(
                          n.member.contact.email,
                        ) ? (
                          <a href={"mailto:" + n.member.contact.email}>
                            {n.member.contact.email}
                          </a>
                        ) : (
                          n.member.contact.email
                        )}
                      </p>
                    )}
                    {n.member.contact.telephone && (
                      <p>
                        <Phone size={16} /> {n.member.contact.telephone}
                      </p>
                    )}
                    {n.member.contact.faxNumber && (
                      <p>Fax: {n.member.contact.faxNumber}</p>
                    )}
                    {n.member.contact.website && (
                      <>
                        <p className="tiny">{n.member.contact.website}</p>
                        <a
                          className="button secondary full"
                          href={n.member.contact.website}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Globe size={16} /> Company website{" "}
                          <ArrowUpRight size={15} />
                        </a>
                      </>
                    )}
                    {n.member.contact.contactUrl && (
                      <a
                        className="button secondary full"
                        href={n.member.contact.contactUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Contact page <ArrowUpRight size={15} />
                      </a>
                    )}
                    {!Object.values(n.member.contact).some(Boolean) && (
                      <p className="muted">
                        No contractor contact details are available.
                      </p>
                    )}
                    <p className="muted tiny">
                      Contact details are subject to change.
                    </p>
                  </section>
                  <div className="detail-lower">
                    <section className="surface detail-section detail-work detail-start">
                      <h2><CalendarDays size={18} /> Work start date</h2>
                      <p>{n.member.workStartDates.map(dateLabel).join(", ") || "Not stated"}</p>
                    </section>
                    <section className="surface detail-section detail-summary">
                      <h2>Why this is a sales opportunity</h2>
                      <p className="scope-text">{n.member.customerSummary || "Not available"}</p>
                    </section>
                  </div>
                  <ContractDetails title={n.member.tender} description={n.member.description} />
                </>
              ) : (
                <>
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
                    {signedIn
                      ? "This opportunity is not available with your current membership. Professional unlocks all English regions."
                      : "Sign in with a membership covering this region to see the full details."}
                  </p>
                  <Link
                    className="button primary full"
                    href={signedIn ? "/dashboard?tab=subscription" : "/login"}
                  >
                    {signedIn ? "Manage membership" : "Sign in"}{" "}
                    <ArrowUpRight size={16} />
                  </Link>
                </section>
                  <section className="surface detail-section detail-summary">
                    <h2>Why this is a sales opportunity</h2>
                    <p className="scope-text">{publicSummary || "Sales opportunity summary is not available yet."}</p>
                  </section>
                  <section className="surface detail-section">
                    <h2>Contract details</h2>
                    <p className="muted"><LockKeyhole size={16} /> Members only</p>
                  </section>
                </>
              )}
          </div>
        </>
      )}
    </div>
  );
}
