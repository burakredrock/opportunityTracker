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
  LockKeyhole,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  dateLabel,
  dateTimeLabel,
  formatRange,
  PERIODS,
  type PublicOpportunity,
} from "@/lib/opportunities";
import { useFeed } from "./feed-provider";

export function BasisBadge({ basis }: { basis: PublicOpportunity["basis"] }) {
  return (
    <span
      className={"stage-badge " + (basis === "explicit" ? "contract" : "award")}
    >
      <i />
      {basis === "explicit" ? "External purchase indicated" : "Potential sale"}
    </span>
  );
}
export function Confidence({ n }: { n: PublicOpportunity }) {
  return (
    <span className={"confidence-tag " + n.confidence}>
      {n.confidence === "unknown"
        ? "Unknown"
        : n.confidence[0].toUpperCase() + n.confidence.slice(1)}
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
            "status-dot " + (error ? "warning" : loading ? "loading" : "")
          }
        />
        {loading && !feed
          ? "Loading opportunities…"
          : error
            ? "Unable to refresh"
            : feed
              ? "Published opportunities"
              : "Opportunity feed"}
        {feed && !compact && (
          <span className="status-time">
            {" "}
            · {dateTimeLabel(feed.fetchedAt)}
          </span>
        )}
      </span>
      <button
        className="icon-button refresh"
        aria-label="Refresh opportunity feed"
        title="Refresh opportunity feed"
        disabled={loading}
        onClick={() => void reload()}
      >
        <RefreshCw size={15} className={loading ? "spin" : ""} />
      </button>
    </div>
  );
}
export function FeedError() {
  const { error, reload, loading } = useFeed();
  if (!error) return null;
  return (
    <div className="notice-banner" role="status">
      <CircleAlert size={19} />
      <span>{error}</span>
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
      aria-label={selected ? "Remove saved opportunity" : "Save opportunity"}
      aria-pressed={selected}
      title={selected ? "Remove saved opportunity" : "Save opportunity"}
      onClick={() => toggleSaved(id)}
    >
      <Bookmark size={18} fill={selected ? "currentColor" : "none"} />
      {label && (selected ? "Saved" : "Save opportunity")}
    </button>
  );
}
export function NoticeCard({ notice: n }: { notice: PublicOpportunity }) {
  return (
    <article className="notice-card">
      <div className="notice-top">
        <BasisBadge basis={n.basis} />
        <SaveButton id={n.id} />
      </div>
      <div className="notice-category">{n.sectors.join(" · ")}</div>
      <Link href={"/opportunities/" + n.id} className="notice-title">
        {n.title}
      </Link>
      <p className="notice-buyer">
        <LockKeyhole size={13} /> Product and contractor details locked
      </p>
      <div className="notice-facts">
        <div>
          <span>Estimated sale value</span>
          <strong>{formatRange(n)}</strong>
          <small>
            {n.band} · {n.period ? PERIODS[n.period] : "Period unknown"}
          </small>
        </div>
        <div>
          <span>Price confidence</span>
          <strong className="date-value">
            <Confidence n={n} />
          </strong>
        </div>
      </div>
      <div className="notice-bottom">
        <span>
          <CalendarDays size={14} /> {dateLabel(n.createdAt)}
        </span>
        <Link href={"/opportunities/" + n.id}>
          View opportunity <ArrowUpRight size={15} />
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
      aria-label="Loading opportunities"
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
export function EmptyFeed({
  filtered = false,
  saved = false,
}: {
  filtered?: boolean;
  saved?: boolean;
}) {
  return (
    <div className="empty-state">
      <FileSearch size={34} strokeWidth={1.4} />
      <h3>
        {filtered
          ? "No matching opportunities"
          : saved
            ? "No saved opportunities"
            : "No published opportunities yet"}
      </h3>
      <p>
        {filtered
          ? "Try a different search or broaden your filters."
          : saved
            ? "Save an opportunity to find it here."
            : "Accepted sales opportunities will appear here as they are analysed and published."}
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
    [confidence, setConfidence] = useState("all"),
    [value, setValue] = useState("all"),
    [sort, setSort] = useState("latest"),
    [page, setPage] = useState(1);
  const source = useMemo(
    () =>
      (feed?.opportunities || []).filter(
        (n) => !onlySaved || saved.includes(n.id),
      ),
    [feed, onlySaved, saved],
  );
  const categories = [
    ...new Set([
      ...source.flatMap((n) => n.sectors),
      ...(category === "all" ? [] : [category]),
    ]),
  ].sort();
  const filtered = source
    .filter((n) => {
      const q = search.trim().toLowerCase();
      if (q && !n.sectors.join(" ").toLowerCase().includes(q)) return false;
      if (category !== "all" && !n.sectors.some((s) => s === category))
        return false;
      if (confidence !== "all" && n.confidence !== confidence) return false;
      if (value === "unknown") return n.minGbp === null;
      if (value !== "all") {
        if (n.minGbp === null || n.maxGbp === null) return false;
        const [low, high] = value.split(":").map(Number);
        if (n.minGbp >= high || n.maxGbp < low) return false;
      }
      return true;
    })
    .sort((a, b) =>
      sort === "highest"
        ? (b.maxGbp ?? -1) - (a.maxGbp ?? -1)
        : Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
  const pageSize = 12,
    pages = Math.max(1, Math.ceil(filtered.length / pageSize)),
    current = Math.min(page, pages);
  const clear = () => {
    setSearch("");
    setCategory("all");
    setConfidence("all");
    setValue("all");
    setSort("latest");
    setPage(1);
  };
  const filters =
    search || category !== "all" || confidence !== "all" || value !== "all";
  const missing =
    onlySaved && feed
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
            placeholder="Search supplier sectors"
            aria-label="Search opportunities"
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
            <span>Supplier sector</span>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All sectors</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Price confidence</span>
            <select
              value={confidence}
              onChange={(e) => {
                setConfidence(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All confidence levels</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
              <option value="unknown">Unknown</option>
            </select>
          </label>
          <label>
            <span>Estimated sale (GBP)</span>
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
              <option value="unknown">No numeric estimate</option>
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
          {onlySaved ? "saved opportunities" : "opportunities found"}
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
            <option value="highest">Highest estimated value</option>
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
      ) : feed ? (
        <EmptyFeed filtered={!!filters} saved={onlySaved} />
      ) : null}
      {pages > 1 && (
        <nav className="pagination" aria-label="Opportunity pagination">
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
      {missing.length > 0 && (
        <div className="out-of-window">
          <h3>Unavailable saved opportunities</h3>
          <p className="muted">These opportunities are no longer published.</p>
          {missing.map((id) => (
            <div key={id}>
              <span>Unavailable opportunity</span>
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
      <p>Loading opportunity details…</p>
    </div>
  );
}
