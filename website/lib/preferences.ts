import { SECTORS, type Sector, type PublicOpportunity } from "./opportunities";

export type Preferences = {
  primary: Sector | null;
  interests: Sector[];
  min: number | null;
  max: number | null;
  defaultValue?: string;
};

// An explicit query (including "all") overrides the saved company sector.
// Do not depend on the current feed: a valid sector may have zero results.
export function initialSectorFilter(category: string | undefined, preferences?: Preferences): string {
  const chosen = category ?? preferences?.primary;
  return SECTORS.includes(chosen as Sector) ? chosen! : "all";
}

export function orderSizeFilter(size?: string): string | undefined {
  return ({"Under £10k":"0:10000","£10k–£50k":"10000:50000","£50k–£250k":"50000:250000","£250k+":"250000:Infinity"} as Record<string,string>)[size || ""];
}

export function readPricePreference(form: FormData): { min: number | null; max: number | null } {
  const read = (key: string) => {
    const raw = form.get(key);
    if (raw == null || raw === "") return null;
    if (typeof raw !== "string" || !/^\d+(\.\d{1,2})?$/.test(raw) || !Number.isFinite(Number(raw)) || Number(raw) > 1e9)
      throw new Error("Enter a valid estimated sale value in GBP.");
    return Number(raw);
  };
  const min = read("preferredMinGbp"), max = read("preferredMaxGbp");
  if (min !== null && max !== null && min > max)
    throw new Error("Minimum estimated sale value cannot exceed maximum.");
  return { min, max };
}
export function priorityScore(n: PublicOpportunity, preferences?: Preferences): number {
  if (!preferences) return 0;
  const primary = preferences.primary && n.sectors.includes(preferences.primary);
  const secondary = n.sectors.some(s => preferences.interests.includes(s));
  const priceMatch = (preferences.min !== null || preferences.max !== null) &&
    n.minGbp !== null && n.maxGbp !== null &&
    n.maxGbp >= (preferences.min ?? 0) && n.minGbp <= (preferences.max ?? Infinity);
  return (primary ? 4 : secondary ? 2 : 0) + (priceMatch ? 1 : 0);
}
export function preferencesFor(account: {
  plan: "starter" | "professional";
  sector: Sector | null;
  company: { orderSize?: string; preferredMinGbp?: number | null; preferredMaxGbp?: number | null };
  user: { interests: Sector[] };
  entitled: boolean;
} | null): Preferences | undefined {
  if (!account?.entitled) return undefined;
  return {
    primary: account.sector,
    interests: (account.user.interests || []).filter(s=>SECTORS.includes(s)),
    defaultValue: orderSizeFilter(account.company.orderSize),
    min: account.company.preferredMinGbp ?? null,
    max: account.company.preferredMaxGbp ?? null,
  };
}
