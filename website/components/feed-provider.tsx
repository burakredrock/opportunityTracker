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
  savedError: string | null;
  saving: boolean;
  toggleSaved: (id: string, save: boolean) => Promise<void>;
};
const FeedContext = createContext<FeedContextType | null>(null);
export function FeedProvider({
  children,
  initialFeed,
  initialError,
  initialSaved,
  initialSavedError,
}: {
  children: ReactNode;
  initialFeed: Feed | null;
  initialError: string | null;
  initialSaved: string[];
  initialSavedError: string | null;
}) {
  const [feed, setFeed] = useState<Feed | null>(initialFeed);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [saved, setSaved] = useState<string[]>(initialSaved);
  const [savedError, setSavedError] = useState<string | null>(
    initialSavedError,
  );
  const busy = useRef(false);
  const savingRef = useRef(false);
  const revision = useRef(0);
  const [saving, setSaving] = useState(false);
  const toggleSaved = useCallback(async (id: string, save: boolean) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    revision.current++;
    setSavedError(null);
    try {
      const form = new FormData();
      form.set("id", id);
      form.set("operation", save ? "save" : "remove");
      const res = await fetch("/api/saved", {method:"POST", body:form, headers:{Accept:"application/json"}});
      const data = await res.json();
      if (!res.ok || data.id !== id || data.saved !== save) throw new Error("Could not update saved opportunities. Please retry.");
      setSaved(prev => save ? [...new Set([...prev,id])] : prev.filter(x => x !== id));
    } catch { setSavedError("Could not update saved opportunities. Please retry."); }
    finally { revision.current++; savingRef.current=false; setSaving(false); }
  }, []);
  const reload = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const savedRevision = revision.current;
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch("/api/opportunities", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!res.headers.get("content-type")?.includes("application/json"))
        throw new Error(
          "The opportunity service returned an unexpected response. Please retry.",
        );
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.opportunities))
        throw new Error(data.error || "Unable to load opportunities.");
      setFeed(data as Feed);
      if (savedRevision === revision.current && !savingRef.current) {
        if (Array.isArray(data.saved) && !data.savedError) setSaved(data.saved);
        setSavedError(data.savedError || null);
      }
    } catch (e) {
      setFeed(null);
      setError(
        controller.signal.aborted
          ? "Opportunity feed timed out. Please retry."
          : e instanceof Error
            ? e.message
            : "Unable to load opportunities.",
      );
    } finally {
      window.clearTimeout(timer);
      busy.current = false;
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    // Already populated on the server. Avoid a redundant initial browser fetch.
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
  return (
    <FeedContext.Provider
      value={{ feed, loading, error, reload, saved, savedError, saving, toggleSaved }}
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
