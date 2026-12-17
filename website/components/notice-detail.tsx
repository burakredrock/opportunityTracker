"use client";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CalendarDays,
  Info,
  FileText,
  PoundSterling,
  Tag,
  Users,
} from "lucide-react";
import { useFeed } from "./feed-provider";
import { dateLabel, formatValue } from "@/lib/notices";
import { FeedError, LoadingDetail, SaveButton, StageBadge } from "./notice-ui";
export function NoticeDetail({ id }: { id: string }) {
  const { feed, loading } = useFeed();
  const n = feed?.notices.find((n) => n.id === id);
  return (
    <div className="container inner-page">
      <Link className="back-link" href="/opportunities">
        <ArrowLeft size={16} /> All opportunities
      </Link>
      <FeedError />
      {!n ? (
        loading ? (
          <LoadingDetail />
        ) : (
          <div className="empty-state">
            <FileText size={30} />
            <h2>Notice not in the current feed</h2>
            <p>This notice may be outside the 24-hour window.</p>
            <a
              className="button secondary"
              href={
                "https://www.find-tender.service.gov.uk/Notice/" +
                encodeURIComponent(id)
              }
              target="_blank"
              rel="noreferrer"
            >
              View at Find a Tender <ArrowUpRight size={16} />
            </a>
          </div>
        )
      ) : (
        <>
          <div className="detail-heading">
            <div>
              <StageBadge stage={n.stage} />
              <span className="muted tiny">
                {" "}
                · Published {dateLabel(n.published)} · {n.id}
              </span>
              <h1>{n.title}</h1>
              <p>
                <Building2 size={18} /> {n.buyer}
              </p>
            </div>
            <SaveButton id={n.id} label />
          </div>
          <div className="detail-grid">
            <div className="detail-main">
              <section className="surface detail-facts">
                <div>
                  <span className="detail-label">
                    <PoundSterling size={16} /> Public contract value
                  </span>
                  <strong>{formatValue(n.value)}</strong>
                  <small>
                    {n.value
                      ? n.value.basis === "net"
                        ? "Excluding VAT"
                        : "Including VAT"
                      : "Single comparable total not provided"}
                  </small>
                </div>
                <div>
                  <span className="detail-label">
                    <CalendarDays size={16} /> Work start date
                  </span>
                  <strong>{dateLabel(n.startDate)}</strong>
                  <small>Ends {dateLabel(n.endDate)}</small>
                </div>
              </section>
              <section className="surface detail-section">
                <h2>Contract description</h2>
                <p className="scope-text">
                  {n.description ||
                    "The notice does not provide a description."}
                </p>
              </section>
              <section className="surface detail-section">
                <h2>Contract classification</h2>
                <p>
                  <Tag size={16} /> {n.category}
                </p>
                {n.cpv.length ? (
                  <ul className="cpv-list">
                    {n.cpv.map((c) => (
                      <li key={c.id}>
                        <span>{c.id}</span>
                        {c.description || "CPV classification"}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">No CPV classification provided.</p>
                )}
                {n.region && <p>Delivery area as published: {n.region}</p>}
              </section>
              <section className="surface notice-analysis">
                <Info size={24} />
                <div>
                  <h3>Sales opportunity analysis</h3>
                  <p>
                    Pending integration with the Opportunity Tracker analysis
                    system. This preview displays only published notice data. No
                    estimated sale, sourcing claim or opportunity confidence has
                    been generated.
                  </p>
                </div>
              </section>
            </div>
            <aside className="detail-side">
              <section className="surface detail-section">
                <h2>
                  <Users size={20} /> Awarded contractor
                  {n.suppliers.length > 1 ? "s" : ""}
                </h2>
                {n.suppliers.length ? (
                  n.suppliers.map((name) => (
                    <p className="contractor-name" key={name}>
                      {name}
                    </p>
                  ))
                ) : (
                  <p className="muted">No named contractor provided.</p>
                )}
                <div className="detail-divider" />
                <p className="detail-label">Contracting authority</p>
                <p>{n.buyer}</p>
                <div className="detail-divider" />
                <p className="detail-label">Contract signed</p>
                <p>{dateLabel(n.signedDate)}</p>
                <a
                  href={n.url}
                  className="button primary full"
                  target="_blank"
                  rel="noreferrer"
                >
                  Original public notice <ArrowUpRight size={16} />
                </a>
              </section>
              <section className="surface detail-section">
                <h3>Keep track of relevant awards</h3>
                <p className="muted">
                  Saved notices in this preview stay in your browser.
                </p>
                <Link
                  className="button secondary full"
                  href="/dashboard?tab=saved"
                >
                  View saved notices <ArrowUpRight size={15} />
                </Link>
              </section>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
