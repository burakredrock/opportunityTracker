"use client";
import Link from "next/link";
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
export function NoticeDetail({
  id,
  signedIn = false,
}: {
  id: string;
  signedIn?: boolean;
}) {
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
              </section>
              <section className="surface detail-section detail-work">
                <div>
                  <h2><MapPin size={18} /> Work location</h2>
                  <p>{n.locations.join(", ") || "Not stated"}</p>
                </div>
                <div>
                  <h2><CalendarDays size={18} /> Work start date</h2>
                  <p>{n.member
                    ? n.member.workStartDates.map(dateLabel).join(", ") || "Not stated"
                    : "Members only"}</p>
                </div>
              </section>
            </div>
            <aside className="detail-side">
              {n.member ? (
                <>
                  <section className="surface detail-section">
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
                        No contractor contact details were published in this
                        notice.
                      </p>
                    )}
                    <p className="muted tiny">
                      Contact details as published in the original notice.
                    </p>
                  </section>
                  <section className="surface detail-section">
                    <h2>Contract details</h2>
                    <h3>{n.member.tender}</h3>
                    <p>{n.member.description}</p>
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
                  <section className="surface detail-section">
                    <h2>Why this is a sales opportunity</h2>
                    <p className="scope-text">{n.member.customerSummary || "Not available"}</p>
                  </section>
                </>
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
                    {signedIn
                      ? "This opportunity is outside your Starter sector. Professional unlocks all sectors."
                      : "Sign in with a membership covering this sector to see the full details."}
                  </p>
                  <Link
                    className="button primary full"
                    href={signedIn ? "/dashboard?tab=subscription" : "/login"}
                  >
                    {signedIn ? "Manage membership" : "Sign in"}{" "}
                    <ArrowUpRight size={16} />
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
