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
  MapPin,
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
import { priorityScore, type Preferences } from "@/lib/preferences";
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
  duplicate = false,
}: {
  id: string;
  label?: boolean;
  duplicate?: boolean;
}) {
  const { saved } = useFeed();
  const selected = saved.includes(id);
  return (
    <form className="save-form" method="post" action="/api/saved">
      <input type="hidden" name="id" value={id} />
      <input
        type="hidden"
        name="operation"
        value={selected ? "remove" : "save"}
      />
      <button
        type="submit"
        className={
          (label ? "button secondary small" : "icon-button save-button") +
          (selected ? " is-saved" : "")
        }
        aria-label={selected ? "Remove saved opportunity" : "Save opportunity"}
        aria-pressed={selected}
        tabIndex={duplicate ? -1 : undefined}
        title={selected ? "Remove saved opportunity" : "Save opportunity"}
      >
        <Bookmark size={18} fill={selected ? "currentColor" : "none"} />
        {label && (selected ? "Saved" : "Save opportunity")}
      </button>
    </form>
  );
}
export function NoticeCard({
  notice: n,
  duplicate = false,
}: {
  notice: PublicOpportunity;
  duplicate?: boolean;
}) {
  return (
    <article className="notice-card">
      <div className="notice-top">
        <BasisBadge basis={n.basis} />
        <SaveButton id={n.id} duplicate={duplicate} />
      </div>
      <div className="notice-category">{n.sectors.join(" · ")}</div>
      <Link
        href={"/opportunities/" + n.id}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={duplicate ? -1 : undefined}
        className="notice-title"
      >
        {n.member?.offer || n.title}
      </Link>
      <p className="notice-buyer">
        {n.member ? (
          n.member.contractor
        ) : (
          <>
            <LockKeyhole size={13} /> Product and contractor details locked
          </>
        )}
      </p>
      <p className="notice-buyer">
        <MapPin size={14} />{" "}
        {n.locations.join(", ") || "Work location not stated"}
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
        <Link
          href={"/opportunities/" + n.id}
          target="_blank"
          rel="noopener noreferrer"
          tabIndex={duplicate ? -1 : undefined}
        >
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
  entitledOnly = false,
  advanced = false,
  initial = {},
  formAction = "/opportunities",
  tab,
  preferences,
}: {
  onlySaved?: boolean;
  entitledOnly?: boolean;
  advanced?: boolean;
  initial?: Record<string, string>;
  formAction?: string;
  tab?: string;
  preferences?: Preferences;
}) {
  const { feed, loading, saved, savedError } = useFeed();
  const [search, setSearch] = useState(initial.q || ""),
    [category, setCategory] = useState(initial.category || "all"),
    [confidence, setConfidence] = useState(initial.confidence || "all"),
    [value, setValue] = useState(initial.value || "all"),
    [location, setLocation] = useState(initial.location || "all"),
    [basis, setBasis] = useState(advanced ? initial.basis || "all" : "all"),
    [period, setPeriod] = useState(advanced ? initial.period || "all" : "all"),
    [sort, setSort] = useState(initial.sort || (preferences ? "recommended" : "latest")),
    [page, setPage] = useState(Math.max(1, Number(initial.page) || 1));
  const href = (p: number, reset = false) => {
    const params = new URLSearchParams(tab ? { tab } : {});
    if (!reset) {
      for (const [k, v] of Object.entries({
        q: search,
        category,
        confidence,
        value,
        location,
        sort,
        basis,
        period,
        page: String(p),
      }))
        if (v) params.set(k, v);
    }
    return formAction + "?" + params.toString();
  };
  const source = useMemo(
    () =>
      (feed?.opportunities || []).filter(
        (n) =>
          (!onlySaved || saved.includes(n.id)) && (!entitledOnly || !!n.member),
      ),
    [feed, onlySaved, saved, entitledOnly],
  );
  const categories = [
    ...new Set([
      ...source.flatMap((n) => n.sectors),
      ...(category === "all" ? [] : [category]),
    ]),
  ].sort();
  const locations = [...new Set(source.flatMap((n) => n.locations))].sort();
  const filtered = source
    .filter((n) => {
      const q = search.trim().toLowerCase();
      const text = [
        n.title,
        ...n.sectors,
        ...n.locations,
        n.member?.contractor,
        n.member?.offer,
        n.member?.tender,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (q && !q.split(/\s+/).every((term) => text.includes(term)))
        return false;
      if (location !== "all" && !n.locations.includes(location)) return false;
      if (category !== "all" && !n.sectors.some((s) => s === category))
        return false;
      if (confidence !== "all" && n.confidence !== confidence) return false;
      if (advanced && basis !== "all" && n.basis !== basis) return false;
      if (advanced && period !== "all" && n.period !== period) return false;
      if (value === "unknown") return n.minGbp === null;
      if (value !== "all") {
        const [low, high] = value.split(":").map(Number);
        const bands: Record<string, [number, number]> = {
          Micro: [0, 2000],
          Small: [2000, 10000],
          Medium: [10000, 50000],
          Large: [50000, 250000],
          Enterprise: [250000, 1000000],
          Major: [1000000, Infinity],
        };
        if (n.minGbp === null || n.maxGbp === null) {
          const band = bands[n.band];
          if (!band || band[0] >= high || band[1] <= low) return false;
        } else if (n.minGbp >= high || n.maxGbp < low) return false;
      }
      return true;
    })
    .sort((a, b) =>
      sort === "highest"
        ? (b.maxGbp ?? -1) - (a.maxGbp ?? -1)
        : (sort === "recommended" ? priorityScore(b,preferences)-priorityScore(a,preferences) : 0) || Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
  const pageSize = 12,
    pages = Math.max(1, Math.ceil(filtered.length / pageSize)),
    current = Math.min(page, pages);
  const filters =
    search ||
    category !== "all" ||
    confidence !== "all" ||
    value !== "all" ||
    location !== "all" ||
    basis !== "all" ||
    period !== "all";
  const missing =
    onlySaved && feed
      ? saved.filter((id) => !source.some((n) => n.id === id))
      : [];
  return (
    <div className="explorer">
      <FeedError />
      {onlySaved && savedError && (
        <div className="notice-banner" role="alert">
          {savedError}
        </div>
      )}
      <form className="filter-panel" method="get" action={formAction}>
        {tab && <input type="hidden" name="tab" value={tab} />}
        <label className="search-box">
          <Search size={20} />
          <input
            name="q"
            value={search}
            placeholder="Search sector, location or opportunity"
            aria-label="Search opportunities"
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {search && (
            <button
              type="button"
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
              name="category"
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
              name="confidence"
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
              name="value"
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
          <label>
            <span>Work location</span>
            <select
              name="location"
              value={location}
              onChange={(e) => {
                setLocation(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All locations</option>
              {locations.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        </div>
        {advanced && (
          <div className="filter-row">
            <label>
              <span>Purchase evidence</span>
              <select
                name="basis"
                value={basis}
                onChange={(e) => {
                  setBasis(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All evidence</option>
                <option value="explicit">External purchase indicated</option>
                <option value="hypothesis">Potential sale</option>
              </select>
            </label>
            <label>
              <span>Sale period</span>
              <select
                name="period"
                value={period}
                onChange={(e) => {
                  setPeriod(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">Any period</option>
                {Object.entries(PERIODS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <div className="filter-actions">
          <label className="sort-label">
            Sort by{" "}
            <select
              name="sort"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
            >
              {preferences&&<option value="recommended">Recommended for you</option>}
              <option value="latest">Latest published</option>
              <option value="highest">Highest estimated value</option>
            </select>
          </label>
          <a className="text-button" href={href(1, true)}>
            Reset
          </a>
          <button className="button primary" type="submit">
            Apply filters
          </button>
        </div>
      </form>
      <div className="result-bar">
        <div>
          <strong>{feed ? filtered.length : "—"}</strong>{" "}
          {onlySaved ? "saved opportunities" : "opportunities found"}
        </div>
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
          {current > 1 ? (
            <a className="button secondary small" href={href(current - 1)}>
              <ChevronLeft size={16} /> Previous
            </a>
          ) : (
            <button disabled className="button secondary small">
              <ChevronLeft size={16} /> Previous
            </button>
          )}
          <span>
            Page {current} of {pages}
          </span>
          {current < pages ? (
            <a className="button secondary small" href={href(current + 1)}>
              Next <ChevronRight size={16} />
            </a>
          ) : (
            <button disabled className="button secondary small">
              Next <ChevronRight size={16} />
            </button>
          )}
        </nav>
      )}
      {missing.length > 0 && (
        <div className="out-of-window">
          <h3>Unavailable saved opportunities</h3>
          <p className="muted">These opportunities are no longer published.</p>
          {missing.map((id) => (
            <div key={id}>
              <span>Unavailable opportunity</span>
              <form className="save-form" method="post" action="/api/saved">
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="operation" value="remove" />
                <button className="text-button" type="submit">
                  Remove
                </button>
              </form>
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
