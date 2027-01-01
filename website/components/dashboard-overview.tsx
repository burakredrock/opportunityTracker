"use client";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  FileCheck2,
  LockKeyhole,
  Target,
} from "lucide-react";
import { useFeed } from "./feed-provider";
import { EmptyFeed, FeedError, LoadingCards, NoticeCard } from "./notice-ui";
import type { LocationOption } from "@/lib/location-matching";
import { matchesLocationOptions } from "@/lib/location-selection";
import { totals } from "@/lib/opportunities";
export function DashboardOverview({ member = true, preview = true, locations = [] }: { member?: boolean; preview?: boolean; locations?: LocationOption[] }) {
  const { feed, loading, saved } = useFeed();
  const notices = (feed?.opportunities || []).filter((n) => n.member && matchesLocationOptions(n,locations)),
    stats = totals(notices, feed ? Date.parse(feed.fetchedAt) : 0);
  return (
    <>
      {
        <>
          <FeedError />
          <div className="dashboard-stats">
            {[
              [FileCheck2, "New opportunities", feed ? stats.newToday : "—"],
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
                ? preview ? "Your membership is active for testing. No payment is collected." : "Your membership is active."
                : "Membership access is not active."}
            </span>
          </div>
          <div className="dashboard-subheading">
            <h3>{locations.length?"Latest opportunities in your service areas":"Latest opportunities"}</h3>
            <Link href="/dashboard?tab=opportunities&category=all&location=all&value=all">
              View all <ArrowRight size={16} />
            </Link>
          </div>
          {locations.length>0&&<p className="tiny muted">{locations.map(x=>(x.excluded?"Except ":"")+x.name).join(", ")}</p>}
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
      }
    </>
  );
}
