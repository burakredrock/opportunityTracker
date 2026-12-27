export const SECTORS = [
  "Construction, refurbishment and infrastructure",
  "Electrical, lighting and security systems",
  "Heating, cooling and plumbing",
  "Cleaning and hygiene",
  "Waste management and recycling",
  "Machinery, lifts and technical equipment",
  "Freight, distribution and storage",
  "Food, beverages and kitchen supplies",
  "Landscaping and grounds maintenance",
  "Furniture, textiles and play equipment",
] as const;
export type Sector = (typeof SECTORS)[number];
const BANDS = [
  "Micro",
  "Small",
  "Medium",
  "Large",
  "Enterprise",
  "Major",
] as const;
export const PERIODS = {
  one_off: "Per order",
  monthly: "Monthly",
  annual: "Annual",
  contract: "Whole contract",
} as const;
export type PublicOpportunity = {
  id: string;
  sectors: Sector[];
  title: string;
  createdAt: string;
  minGbp: number | null;
  maxGbp: number | null;
  band: string;
  period: keyof typeof PERIODS | null;
  basis: "explicit" | "hypothesis";
  locations: string[];
  locationMatchIds?: string[];
  locationPaths?: string[][];
  member?: {
    contractor: string;
    offer: string;
    tender: string;
    description: string;
    customerSummary: string;
    workStartDates: string[];
    contact: {
      name: string;
      email: string;
      telephone: string;
      faxNumber: string;
      contactUrl: string | null;
      website: string | null;
    };
  };
};
export type Feed = { opportunities: PublicOpportunity[]; fetchedAt: string };
type RecordLike = Record<string, unknown>;
function object(value: unknown): RecordLike {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as RecordLike)
    : {};
}
export function isOpportunityId(id: unknown): id is string {
  return typeof id === "string" && /^[0-9a-f]{32}$/.test(id);
}
const isPrice = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1e15;
function sizeBand(n: number) {
  return BANDS[
    n < 2000
      ? 0
      : n < 10000
        ? 1
        : n < 50000
          ? 2
          : n < 250000
            ? 3
            : n < 1000000
              ? 4
              : 5
  ];
}
const REGION_NAMES: Record<string, string> = {
  UKC: "North East England",
  UKD: "North West England",
  UKE: "Yorkshire and the Humber",
  UKF: "East Midlands",
  UKG: "West Midlands",
  UKH: "East of England",
  UKI: "London",
  UKJ: "South East England",
  UKK: "South West England",
  UKL: "Wales",
  UKM: "Scotland",
  UKN: "Northern Ireland",
};
export function locationLabels(raw: unknown): string[] {
  const loc = object(raw);
  const cities = Array.isArray(loc.cities)
    ? loc.cities.filter(
        (c): c is string =>
          typeof c === "string" &&
          c.length <= 64 &&
          /^[\p{L}][\p{L} .’'-]+$/u.test(c),
      )
    : [];
  const regions = Array.isArray(loc.regions)
    ? loc.regions.filter(
        (r): r is string =>
          typeof r === "string" && /^UK[A-Z0-9]{0,3}$/.test(r),
      )
    : [];
  return [
    ...new Set(
      cities.length
        ? cities
        : regions.length
          ? regions.map((r) =>
              r === "UK"
                ? "United Kingdom"
                : (REGION_NAMES[r.slice(0, 3)] || "Region") + " (" + r + ")",
            )
          : Array.isArray(loc.countries) &&
              loc.countries.includes("United Kingdom")
            ? ["United Kingdom"]
            : [],
    ),
  ];
}
// Dates are sourced only from awards belonging to the named winning company.
// A signed contract's period takes precedence over that award's planned period.
export function workStartDates(raw: unknown, contractor: unknown): string[] {
  const normalize = (v: unknown) => typeof v === "string"
    ? (v.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).join(" ")
    : "";
  const target = normalize(contractor), notice = object(raw);
  if (!target) return [];
  const rows = (v: unknown) => Array.isArray(v) ? v.map(object) : [];
  const day = (v: unknown): string | null => {
    if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(v)) return null;
    const date = v.slice(0, 10), parsed = new Date(date + "T00:00:00Z");
    return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === date ? date : null;
  };
  const dates = rows(notice.awards).flatMap((award) => {
    if (!rows(award.suppliers).some((supplier) => normalize(supplier.name) === target)) return [];
    const contractDates = typeof award.id === "string" && award.id
      ? rows(notice.contracts).filter((contract) => contract.awardID === award.id)
          .map((contract) => day(object(contract.period).startDate)).filter((d): d is string => d !== null)
      : [];
    const planned = day(object(award.contractPeriod).startDate);
    return contractDates.length ? contractDates : planned ? [planned] : [];
  });
  return [...new Set(dates)].sort();
}
// Compare calendar days in the UK, not UTC midnight. Unknown starts remain visible.
export function hasUpcomingWork(raw: unknown, contractor: unknown, now = new Date()): boolean {
  const dates = workStartDates(raw, contractor);
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/London', year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)?.value;
  const today = `${part('year')}-${part('month')}-${part('day')}`;
  return dates.length === 0 || dates.some(date => date >= today);
}
export function toPublicOpportunity(
  raw: unknown,
  member = false,
  resolution?: {labels:string[];match_ids:string[]},
  locationPaths?: string[][],
): PublicOpportunity | null {
  const doc = object(raw),
    card = object(doc.card),
    sale = object(card.sale);
  if (
    doc.published !== true ||
    !isOpportunityId(doc._id) ||
    !(doc.created_at instanceof Date) ||
    !Number.isFinite(+doc.created_at)
  )
    return null;
  const sectors = SECTORS.filter(
    (s) => Array.isArray(card.sectors) && card.sectors.includes(s),
  );
  if (!sectors.length) return null;
  const lo = sale.min_gbp,
    hi = sale.max_gbp;
  const valid = isPrice(lo) && isPrice(hi) && lo <= hi && hi > 0;
  const band = valid
    ? sizeBand(lo) === sizeBand(hi)
      ? sizeBand(lo)
      : sizeBand(lo) + " – " + sizeBand(hi)
    : BANDS.find((b) => b === sale.band) || "Unknown";
  const period =
    (Object.keys(PERIODS) as (keyof typeof PERIODS)[]).find(
      (p) => p === sale.period,
    ) || null;
  // Only controlled categories, numeric estimates and opaque identifiers.
  // Never expose the raw notice or any model-generated prose to guests.
  const notice = object(doc.raw_notice),
    tender = object(notice.tender);
  const safeText = (v: unknown) => (typeof v === "string" ? v : "");
  const contact = object(doc.contractor_contact),
    point = object(contact.contact_point);
  const web = (v: unknown) => {
    if (typeof v !== "string") return null;
    try {
      const url = new URL(v);
      return ["http:", "https:"].includes(url.protocol) &&
        !url.username &&
        !url.password
        ? url.href
        : null;
    } catch {
      return null;
    }
  };
  return {
    id: doc._id,
    sectors,
    title: sectors[0] + " opportunity",
    createdAt: doc.created_at.toISOString(),
    minGbp: valid ? lo : null,
    maxGbp: valid ? hi : null,
    band,
    period,
    basis: card.basis === "explicit" ? "explicit" : "hypothesis",
    locations: resolution?.labels.length ? resolution.labels : locationLabels(doc.work_location),
    ...(resolution ? {locationMatchIds:resolution.match_ids} : {}),
    ...(locationPaths?.length ? {locationPaths} : {}),
    ...(member
      ? {
          member: {
            contractor: safeText(card.target),
            offer: safeText(card.offer),
            tender: safeText(tender.title),
            description: safeText(tender.description),
            customerSummary: safeText(card.customer_summary).trim(),
            workStartDates: workStartDates(notice, card.target),
            contact: {
              name: safeText(point.name),
              email: safeText(point.email),
              telephone: safeText(point.telephone),
              faxNumber: safeText(point.faxNumber),
              contactUrl: web(point.url),
              website: web(contact.website),
            },
          },
        }
      : {}),
  };
}
export function formatRange(n: PublicOpportunity, compact = false) {
  if (n.minGbp === null || n.maxGbp === null)
    return n.band === "Unknown" ? "Not estimated" : n.band;
  const format = (v: number) =>
    new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency: "GBP",
      notation: compact ? "compact" : "standard",
      maximumFractionDigits: compact ? 1 : 2,
      minimumFractionDigits: 0,
    }).format(v);
  return n.minGbp === n.maxGbp
    ? format(n.minGbp)
    : format(n.minGbp) + " – " + format(n.maxGbp);
}
export function dateLabel(value: string | null) {
  if (!value) return "Not stated";
  const d = new Date(value.slice(0, 10) + "T00:00:00Z");
  return Number.isNaN(+d)
    ? "Not stated"
    : new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(d);
}
export function dateTimeLabel(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  }).format(new Date(value));
}
export function totals(opportunities: PublicOpportunity[], now = Date.now()) {
  return {
    count: opportunities.length,
    newToday: opportunities.filter(
      (n) =>
        Date.parse(n.createdAt) > now - 86400000 &&
        Date.parse(n.createdAt) <= now,
    ).length,
    sectors: new Set(opportunities.flatMap((n) => n.sectors)).size,
    priced: opportunities.filter((n) => n.minGbp !== null).length,
  };
}
