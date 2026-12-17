import { normalizeRelease, type Feed, type Notice } from "./notices";

const endpoint =
  "https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages";
const TTL = 5 * 60 * 1000;
const MAX_STALE = 60 * 60 * 1000;

export async function fetchNotices(
  end = new Date(),
  transport: typeof fetch = fetch,
): Promise<Feed> {
  const to = new Date(Math.floor(end.getTime() / 1000) * 1000);
  const from = new Date(+to - 86400000);
  const query = new URLSearchParams({
    limit: "100",
    updatedFrom: from.toISOString().slice(0, 19),
    updatedTo: to.toISOString().slice(0, 19),
  });
  let url: string | null = endpoint + "?" + query;
  const seen = new Set<string>(),
    found = new Map<string, Notice>();
  while (url) {
    const parsed = new URL(url);
    if (
      parsed.origin !== new URL(endpoint).origin ||
      parsed.pathname !== new URL(endpoint).pathname ||
      seen.has(url) ||
      seen.size >= 100
    )
      throw new Error("Unexpected Find a Tender pagination.");
    seen.add(url);
    const response: Response = await transport(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(35000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok)
      throw new Error("Find a Tender returned HTTP " + response.status);
    const body: { releases: unknown[]; links?: { next?: unknown } } =
      await response.json();
    if (!Array.isArray(body.releases))
      throw new Error("Invalid Find a Tender response.");
    for (const raw of body.releases) {
      const n = normalizeRelease(raw);
      if (
        n &&
        +new Date(n.published) > +from &&
        +new Date(n.published) <= +to
      ) {
        const previous = found.get(n.id);
        if (
          !previous ||
          Date.parse(n.published) >= Date.parse(previous.published)
        )
          found.set(n.id, n);
      }
    }
    url =
      typeof body.links?.next === "string" && body.links.next
        ? new URL(body.links.next, endpoint).href
        : null;
  }
  return {
    notices: [...found.values()].sort(
      (a, b) =>
        Date.parse(b.published) - Date.parse(a.published) ||
        b.id.localeCompare(a.id),
    ),
    from: from.toISOString(),
    to: to.toISOString(),
    fetchedAt: new Date().toISOString(),
    stale: false,
  };
}

let cached: Feed | undefined;
let inFlight: Promise<Feed> | undefined;
export async function getFeed(): Promise<Feed> {
  if (cached && Date.now() - Date.parse(cached.fetchedAt) < TTL) return cached;
  if (!inFlight) {
    inFlight = fetchNotices()
      .then((feed) => (cached = feed))
      .catch((error) => {
        if (cached && Date.now() - Date.parse(cached.fetchedAt) < MAX_STALE)
          return {
            ...cached,
            stale: true,
            warning:
              "Live refresh failed. Showing the last successful snapshot.",
          };
        throw error;
      })
      .finally(() => {
        inFlight = undefined;
      });
  }
  return inFlight;
}
