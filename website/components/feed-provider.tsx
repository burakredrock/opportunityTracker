"use client";
import {
  createContext,
  useContext,
  useEffect,
  useCallback,
  useState,
  useRef,
  type ReactNode,
} from "react";
import type { Feed } from "@/lib/opportunities";
type FeedContextType = {
  feed: Feed | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  saved: string[];
  toggleSaved: (id: string) => void;
};
const FeedContext = createContext<FeedContextType | null>(null);
const key = "opportunity-tracker.saved-opportunities.v1";
export function FeedProvider({ children }: { children: ReactNode }) {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const busy = useRef(false);
  const reload = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/opportunities", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.opportunities))
        throw new Error(data.error || "Unable to load opportunities.");
      setFeed(data as Feed);
    } catch (e) {
      setFeed(null);
      setError(
        e instanceof Error ? e.message : "Unable to load opportunities.",
      );
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(stored))
        setSaved(stored.filter((v) => typeof v === "string"));
    } catch {}
    void reload();
    const interval = window.setInterval(() => {
      if (!document.hidden) void reload();
    }, 30000);
    const onFocus = () => void reload();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [reload]);
  const toggleSaved = useCallback((id: string) => {
    setSaved((prev) => {
      const next = prev.includes(id)
        ? prev.filter((v) => v !== id)
        : [...prev, id];
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);
  return (
    <FeedContext.Provider
      value={{ feed, loading, error, reload, saved, toggleSaved }}
    >
      {children}
    </FeedContext.Provider>
  );
}
export function useFeed() {
  const context = useContext(FeedContext);
  if (!context) throw new Error("FeedProvider missing");
  return context;
}
