export type Stage = "UK6" | "UK7";
export type Money = {
  amount: number;
  currency: string;
  basis: "net" | "gross";
};
export type Notice = {
  id: string;
  ocid: string;
  stage: Stage;
  title: string;
  description: string;
  buyer: string;
  suppliers: string[];
  published: string;
  startDate: string | null;
  endDate: string | null;
  signedDate: string | null;
  value: Money | null;
  category: string;
  cpv: { id: string; description: string }[];
  region: string | null;
  url: string;
};
export type Feed = {
  notices: Notice[];
  from: string;
  to: string;
  fetchedAt: string;
  stale: boolean;
  warning?: string;
};
type RecordLike = Record<string, unknown>;
function obj(value: unknown): RecordLike {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as RecordLike)
    : {};
}
const list = (value: unknown) => (Array.isArray(value) ? value.map(obj) : []);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const date = (v: unknown) =>
  typeof v === "string" &&
  /^\d{4}-\d\d-\d\d/.test(v) &&
  Number.isFinite(Date.parse(v))
    ? v
    : null;

const categories: Record<string, string> = {
  "03": "Agriculture & horticulture",
  "09": "Energy & fuel",
  "14": "Materials & minerals",
  "15": "Food & beverages",
  "16": "Agricultural equipment",
  "18": "Clothing & textiles",
  "19": "Materials & textiles",
  "22": "Print & publishing",
  "24": "Chemicals",
  "30": "Office & IT equipment",
  "31": "Electrical equipment",
  "32": "Telecommunications",
  "33": "Healthcare & medical equipment",
  "34": "Transport equipment",
  "35": "Safety & security",
  "37": "Sports & leisure",
  "38": "Technical equipment",
  "39": "Furniture & supplies",
  "41": "Water",
  "42": "Machinery",
  "43": "Construction equipment",
  "44": "Building materials",
  "45": "Construction & works",
  "48": "Software",
  "50": "Repair & maintenance",
  "51": "Installation services",
  "55": "Hospitality & catering",
  "60": "Transport & logistics",
  "63": "Transport support",
  "64": "Postal & telecom services",
  "65": "Utilities",
  "66": "Financial services",
  "70": "Property",
  "71": "Architecture & engineering",
  "72": "Technology services",
  "73": "Research",
  "75": "Public services",
  "76": "Energy services",
  "77": "Landscaping & agriculture",
  "79": "Business services",
  "80": "Education & training",
  "85": "Health & social care",
  "90": "Waste & environmental services",
  "92": "Recreation & culture",
  "98": "Other services",
};
export function getStage(release: unknown): Stage | null {
  const a = obj(release);
  for (const row of [...list(a.contracts), ...list(a.awards), obj(a.tender)]) {
    for (const doc of list(row.documents)) {
      if (
        (doc.noticeType === "UK6" || doc.noticeType === "UK7") &&
        (doc.id ?? a.id) === a.id
      )
        return doc.noticeType;
    }
  }
  return null;
}
function readMoney(v: unknown): Money | null {
  const p = obj(v),
    net = p.amount,
    gross = p.amountGross;
  const isAmount = (n: unknown): n is number =>
    typeof n === "number" && Number.isFinite(n) && n >= 0;
  if (!str(p.currency) || !/^[A-Z]{3}$/.test(str(p.currency))) return null;
  if (isAmount(net))
    return { amount: net, currency: str(p.currency), basis: "net" };
  if (isAmount(gross))
    return { amount: gross, currency: str(p.currency), basis: "gross" };
  return null;
}
function total(rows: RecordLike[]): Money | null {
  const amounts = rows.map((row) => readMoney(row.value));
  const first = amounts[0];
  if (
    !first ||
    amounts.some(
      (v) => !v || v.currency !== first.currency || v.basis !== first.basis,
    )
  )
    return null;
  const amount = amounts.reduce((sum, v) => sum + v!.amount, 0);
  return Number.isFinite(amount) ? { ...first, amount } : null;
}
export function normalizeRelease(raw: unknown): Notice | null {
  const a = obj(raw),
    tender = obj(a.tender),
    awards = list(a.awards),
    contracts = list(a.contracts);
  const stage = getStage(a),
    published = date(a.date);
  if (
    !stage ||
    !published ||
    !/^\d{5,8}-\d{4}$/.test(str(a.id)) ||
    !str(a.ocid)
  )
    return null;
  const items = [
    ...awards.flatMap((a) => list(a.items)),
    ...list(tender.items),
  ];
  const allCpv = [
    ...items.flatMap((item) => [
      obj(item.classification),
      ...list(item.additionalClassifications),
    ]),
    obj(tender.classification),
  ].filter((c) => c.scheme === "CPV" && /^\d{8}$/.test(str(c.id)));
  const cpv = Array.from(
    new Map(
      allCpv.map((c) => [
        str(c.id),
        { id: str(c.id), description: str(c.description) },
      ]),
    ).values(),
  );
  const rows = contracts.length ? contracts : awards;
  const periods = rows.map((row) => {
    const related = awards.find((award) => award.id === row.awardID);
    return [
      obj(row.period),
      obj(row.contractPeriod),
      obj(related?.contractPeriod),
    ];
  });
  const dates = (key: string) =>
    periods
      .map((p) => p.map((v) => date(v[key])).find(Boolean))
      .filter((x): x is string => !!x)
      .sort((a, b) => Date.parse(a) - Date.parse(b));
  const regionCodes = [
    ...new Set(
      items
        .flatMap((item) => list(item.deliveryAddresses))
        .map((d) => str(d.region) || str(d.countryName))
        .filter(Boolean),
    ),
  ];
  const names = [
    ...new Set(
      awards
        .flatMap((a) => list(a.suppliers))
        .map((s) => str(s.name))
        .filter(Boolean),
    ),
  ];
  return {
    id: str(a.id),
    ocid: str(a.ocid),
    stage,
    title:
      str(tender.title) ||
      str(contracts[0]?.title) ||
      "Untitled public contract",
    description: str(tender.description),
    buyer: str(obj(a.buyer).name) || "Buyer not specified",
    suppliers: names,
    published,
    startDate: dates("startDate")[0] ?? null,
    endDate: dates("endDate").at(-1) ?? null,
    signedDate:
      contracts
        .map((row) => date(row.dateSigned))
        .filter((v): v is string => !!v)
        .sort()[0] ?? null,
    value: total(rows),
    category: categories[cpv[0]?.id.slice(0, 2)] || "Other / unclassified",
    cpv,
    region:
      regionCodes.length === 1
        ? regionCodes[0]
        : regionCodes.length
          ? "Multiple regions"
          : null,
    url: "https://www.find-tender.service.gov.uk/Notice/" + str(a.id),
  };
}
export function formatValue(v: Money | null, compact = false) {
  if (!v) return "Not stated";
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: v.currency,
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : 2,
    minimumFractionDigits: 0,
  }).format(v.amount);
}
export function dateLabel(v: string | null) {
  if (!v) return "Not stated";
  const date = new Date(v.slice(0, 10) + "T00:00:00Z");
  return Number.isNaN(+date)
    ? "Not stated"
    : new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(date);
}
export function dateTimeLabel(v: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  }).format(new Date(v));
}
export function totals(notices: Notice[]) {
  return {
    count: notices.length,
    awards: notices.filter((n) => n.stage === "UK6").length,
    contracts: notices.filter((n) => n.stage === "UK7").length,
    procurements: new Set(notices.map((n) => n.ocid)).size,
  };
}
