"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  FileSearch,
  LoaderCircle,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  dateLabel,
  dateTimeLabel,
  formatValue,
  type Notice,
} from "@/lib/notices";
import { useFeed } from "./feed-provider";

export function StageBadge({ stage }: { stage: Notice["stage"] }) {
  return (
    <span className={"stage-badge " + (stage === "UK6" ? "award" : "contract")}>
      <i />
      {stage === "UK6" ? "Award notice" : "Contract notice"}{" "}
      <span>{stage}</span>
    </span>
  );
}
export function FeedStatus({ compact = false }: { compact?: boolean }) {
  const { feed, loading, error, reload } = useFeed();
  return (
    <div className={"feed-status" + (compact ? " compact" : "")}>
      <span>
        <i
          className={
            "status-dot " +
            (error || feed?.stale ? "warning" : loading ? "loading" : "")
          }
        />
        {loading
          ? "Fetching Find a Tender…"
          : error
            ? "Unable to refresh"
            : feed?.stale
              ? "Last available snapshot"
              : feed
                ? "Live public notices"
                : "Public notices"}
        {feed && !compact && (
          <span className="status-time">
            {" "}
            · {dateTimeLabel(feed.fetchedAt)}
          </span>
        )}
      </span>
      <button
        className="icon-button refresh"
        aria-label="Refresh notice feed"
        title="Refresh notice feed"
        disabled={loading}
        onClick={() => void reload()}
      >
        <RefreshCw size={15} className={loading ? "spin" : ""} />
      </button>
    </div>
  );
}
export function FeedError() {
  const { error, feed, reload, loading } = useFeed();
  const warning = error || feed?.warning;
  if (!warning) return null;
  return (
    <div className="notice-banner" role="status">
      <CircleAlert size={19} />
      <span>
        {warning}
        {error && feed ? " Showing the last successful snapshot." : ""}
      </span>
      <button
        className="button secondary small"
        onClick={() => void reload()}
        disabled={loading}
      >
        Retry
      </button>
    </div>
  );
}
export function SaveButton({
  id,
  label = false,
}: {
  id: string;
  label?: boolean;
}) {
  const { saved, toggleSaved } = useFeed();
  const selected = saved.includes(id);
  return (
    <button
      className={
        (label ? "button secondary small" : "icon-button save-button") +
        (selected ? " is-saved" : "")
      }
      aria-label={selected ? "Remove saved notice" : "Save notice"}
      aria-pressed={selected}
      title={selected ? "Remove saved notice" : "Save notice"}
      onClick={() => toggleSaved(id)}
    >
      <Bookmark size={18} fill={selected ? "currentColor" : "none"} />
      {label && (selected ? "Saved" : "Save notice")}
    </button>
  );
}
export function NoticeCard({ notice: n }: { notice: Notice }) {
  return (
    <article className="notice-card">
      <div className="notice-top">
        <StageBadge stage={n.stage} />
        <SaveButton id={n.id} />
      </div>
      <div className="notice-category">{n.category}</div>
      <Link href={"/opportunities/" + n.id} className="notice-title">
        {n.title}
      </Link>
      <p className="notice-buyer">{n.buyer}</p>
      <div className="notice-facts">
        <div>
          <span>Public contract value</span>
          <strong>{formatValue(n.value)}</strong>
          {n.value && (
            <small>{n.value.basis === "net" ? "Excl. VAT" : "Incl. VAT"}</small>
          )}
        </div>
        <div>
          <span>Work starts</span>
          <strong className="date-value">{dateLabel(n.startDate)}</strong>
        </div>
      </div>
      <div className="notice-bottom">
        <span>
          <CalendarDays size={14} /> {dateLabel(n.published)}
        </span>
        <Link href={"/opportunities/" + n.id}>
          View notice <ArrowUpRight size={15} />
        </Link>
      </div>
    </article>
  );
}
export function LoadingCards({ count = 3 }: { count?: number }) {
  return (
    <div
      className="notice-grid"
      role="status"
      aria-label="Loading public notices"
    >
      {Array.from({ length: count }, (_, i) => (
        <div className="notice-card skeleton-card" key={i}>
          <div className="skeleton short" />
          <div className="skeleton" />
          <div className="skeleton medium" />
          <div className="skeleton-space" />
          <div className="skeleton medium" />
          <div className="skeleton short" />
        </div>
      ))}
    </div>
  );
}
export function EmptyFeed({ filtered = false }: { filtered?: boolean }) {
  return (
    <div className="empty-state">
      <FileSearch size={34} strokeWidth={1.4} />
      <h3>{filtered ? "No matching notices" : "No notices to display"}</h3>
      <p>
        {filtered
          ? "Try a different search or broaden your filters."
          : "New UK6 and UK7 notices will appear here when available."}
      </p>
    </div>
  );
}
export function NoticeExplorer({
  onlySaved = false,
  initialCategory = "all",
}: {
  onlySaved?: boolean;
  initialCategory?: string;
}) {
  const { feed, loading, saved, toggleSaved } = useFeed();
  const [search, setSearch] = useState(""),
    [category, setCategory] = useState(initialCategory),
    [stage, setStage] = useState("all"),
    [value, setValue] = useState("all"),
    [sort, setSort] = useState("latest"),
    [page, setPage] = useState(1);
  const source = useMemo(
    () =>
      (feed?.notices || []).filter((n) => !onlySaved || saved.includes(n.id)),
    [feed, onlySaved, saved],
  );
  const categories = [
    ...new Set([
      ...source.map((n) => n.category),
      ...(category === "all" ? [] : [category]),
    ]),
  ].sort();
  const filtered = source
    .filter((n) => {
      const q = search.trim().toLowerCase();
      if (
        q &&
        ![
          n.title,
          n.buyer,
          n.description,
          n.category,
          ...n.suppliers,
          ...n.cpv.map((c) => c.description),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q)
      )
        return false;
      if (category !== "all" && n.category !== category) return false;
      if (stage !== "all" && n.stage !== stage) return false;
      if (value !== "all") {
        if (value === "unknown") return !n.value;
        if (!n.value || n.value.currency !== "GBP") return false;
        const [low, high] = value.split(":").map(Number);
        if (n.value.amount < low || n.value.amount >= high) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sort === "highest")
        return (
          (b.value?.currency === "GBP" ? b.value.amount : -1) -
          (a.value?.currency === "GBP" ? a.value.amount : -1)
        );
      if (sort === "earliest")
        return (
          (a.startDate ? Date.parse(a.startDate) : Infinity) -
          (b.startDate ? Date.parse(b.startDate) : Infinity)
        );
      return Date.parse(b.published) - Date.parse(a.published);
    });
  const pageSize = 12,
    pages = Math.max(1, Math.ceil(filtered.length / pageSize)),
    current = Math.min(page, pages);
  const clear = () => {
    setSearch("");
    setCategory("all");
    setStage("all");
    setValue("all");
    setSort("latest");
    setPage(1);
  };
  const filters =
    search || category !== "all" || stage !== "all" || value !== "all";
  const staleSaved = onlySaved
    ? saved.filter((id) => !source.some((n) => n.id === id))
    : [];
  return (
    <div className="explorer">
      <FeedError />
      <div className="filter-panel">
        <label className="search-box">
          <Search size={20} />
          <input
            value={search}
            placeholder="Search notices or companies"
            aria-label="Search notices"
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {search && (
            <button
              className="icon-button"
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </label>
        <div className="filter-row">
          <SlidersHorizontal size={18} className="filter-icon" />
          <label>
            <span>Contract category</span>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Notice type</span>
            <select
              value={stage}
              onChange={(e) => {
                setStage(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All notice types</option>
              <option value="UK6">Award notice · UK6</option>
              <option value="UK7">Contract notice · UK7</option>
            </select>
          </label>
          <label>
            <span>Contract value (GBP)</span>
            <select
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">Any value</option>
              <option value="0:10000">Under £10k</option>
              <option value="10000:50000">£10k–£50k</option>
              <option value="50000:250000">£50k–£250k</option>
              <option value="250000:1000000">£250k–£1m</option>
              <option value="1000000:Infinity">£1m+</option>
              <option value="unknown">Value not stated</option>
            </select>
          </label>
          <button
            className="text-button"
            onClick={clear}
            disabled={!filters && sort === "latest"}
          >
            Reset
          </button>
        </div>
      </div>
      <div className="result-bar">
        <div>
          <strong>{feed ? filtered.length : "—"}</strong>{" "}
          {onlySaved ? "saved notices in this feed" : "notices found"}{" "}
          {feed && <span className="muted">· Last 24 hours</span>}
        </div>
        <label className="sort-label">
          Sort by{" "}
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="latest">Latest published</option>
            <option value="highest">Highest GBP value</option>
            <option value="earliest">Earliest start date</option>
          </select>
        </label>
      </div>
      {!feed && loading ? (
        <LoadingCards count={6} />
      ) : filtered.length ? (
        <div className="notice-grid">
          {filtered
            .slice((current - 1) * pageSize, current * pageSize)
            .map((n) => (
              <NoticeCard key={n.id} notice={n} />
            ))}
        </div>
      ) : (
        <EmptyFeed filtered={!!filters} />
      )}
      {pages > 1 && (
        <nav className="pagination" aria-label="Notice pagination">
          <button
            className="button secondary small"
            disabled={current === 1}
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeft size={16} /> Previous
          </button>
          <span>
            Page {current} of {pages}
          </span>
          <button
            className="button secondary small"
            disabled={current === pages}
            onClick={() => setPage(current + 1)}
          >
            Next <ChevronRight size={16} />
          </button>
        </nav>
      )}
      {staleSaved.length > 0 && (
        <div className="out-of-window">
          <h3>Saved notices outside the current feed</h3>
          <p className="muted">
            Bookmarks remain on this device. Older notices can be opened at the
            original source.
          </p>
          {staleSaved.map((id) => (
            <div key={id}>
              <a
                href={
                  "https://www.find-tender.service.gov.uk/Notice/" +
                  encodeURIComponent(id)
                }
                target="_blank"
                rel="noreferrer"
              >
                {id} <ArrowUpRight size={14} />
              </a>
              <button className="text-button" onClick={() => toggleSaved(id)}>
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
export function LoadingDetail() {
  return (
    <div className="empty-state">
      <LoaderCircle className="spin" size={30} />
      <p>Loading notice details…</p>
    </div>
  );
}
