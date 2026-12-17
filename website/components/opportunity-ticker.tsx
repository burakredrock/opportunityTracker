"use client";

import type { CSSProperties } from "react";
import type { PublicOpportunity } from "@/lib/opportunities";
import { NoticeCard } from "./notice-ui";

export function OpportunityTicker({
  notices,
}: {
  notices: PublicOpportunity[];
}) {
  // The database feed is already newest-first. Only these 15 distinct
  // opportunities are displayed; the additional copies make the loop seamless.
  const latest = notices.slice(0, 15);
  if (!latest.length) return null;
  if (latest.length === 1)
    return (
      <div className="opportunity-ticker opportunity-ticker-single">
        <NoticeCard notice={latest[0]} />
      </div>
    );

  // A cycle must be wider than the desktop viewport even with a short feed.
  const repetitions = Math.ceil(4 / latest.length);
  const cycle = Array.from({ length: repetitions }, () => latest).flat();

  return (
    <div
      className="opportunity-ticker"
      aria-label="Latest sales opportunities carousel"
    >
      <input
        className="ticker-pause"
        id="latest-opportunities-pause"
        type="checkbox"
      />
      <label htmlFor="latest-opportunities-pause" className="ticker-control">
        Pause scrolling
      </label>
      <div className="ticker-viewport">
        <div
          className="ticker-track"
          style={
            { "--ticker-duration": cycle.length * 7 + "s" } as CSSProperties
          }
        >
          {[0, 1].map((copy) => (
            <div
              key={copy}
              className={"ticker-cycle" + (copy ? " ticker-copy" : "")}
              aria-hidden={copy ? true : undefined}
            >
              {cycle.map((notice, i) => {
                const duplicate = copy > 0 || i >= latest.length;
                return (
                  <div
                    className={
                      "ticker-card" +
                      (duplicate ? " ticker-duplicate" : " ticker-original")
                    }
                    key={notice.id + "-" + i}
                    aria-hidden={duplicate ? true : undefined}
                  >
                    <NoticeCard notice={notice} duplicate={duplicate} />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
