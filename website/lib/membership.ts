import { prices } from "./billing-model";
import type { RegionCoverage } from "./region-access";
import { SECTORS, type Sector } from "./opportunities";
export type Plan = "starter" | "professional";
export type Access = { plan: Plan; subscriptionRegionId?: string | null; entitled?: boolean };
export const plans = {
  starter: { name: "Starter", seats: 1, price: prices.starter.month/100, yearly: prices.starter.year/100 },
  professional: { name: "Professional", seats: 3, price: prices.professional.month/100, yearly: prices.professional.year/100 },
};
export const regionCooldown = 30 * 86400000;
export function isSector(v: unknown): v is Sector {
  return SECTORS.includes(v as Sector);
}
export function isPlan(v: unknown): v is Plan {
  return v === "starter" || v === "professional";
}
export function canAccess(a: Access | null, coverage: RegionCoverage): boolean {
  return !!a && a.entitled !== false && coverage.kind !== "outside" &&
    (a.plan === "professional" || (!!a.subscriptionRegionId && coverage.regionIds.includes(a.subscriptionRegionId)));
}
export function canChangeRegion(current: string | null | undefined, next: string, changedAt: Date | null | undefined, now = Date.now()) {
  return current === next || !current || !changedAt || now - changedAt.getTime() >= regionCooldown;
}
