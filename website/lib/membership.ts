import { SECTORS, type Sector } from "./opportunities";
export type Plan = "starter" | "professional";
export type Access = { plan: Plan; sector: Sector | null };
export const plans = {
  starter: { name: "Starter", seats: 1, price: 29 },
  professional: { name: "Professional", seats: 3, price: 59 },
};
export const sectorCooldown = 30 * 86400000;
export function isSector(v: unknown): v is Sector {
  return SECTORS.includes(v as Sector);
}
export function isPlan(v: unknown): v is Plan {
  return v === "starter" || v === "professional";
}
export function canAccess(a: Access | null, sectors: unknown): boolean {
  return (
    !!a &&
    (a.plan === "professional" ||
      (!!a.sector && Array.isArray(sectors) && sectors.includes(a.sector)))
  );
}
export function canChangeSector(
  current: Sector | null,
  next: Sector,
  changedAt: Date | null,
  now = Date.now(),
) {
  return (
    current === next ||
    !current ||
    !changedAt ||
    now - changedAt.getTime() >= sectorCooldown
  );
}
