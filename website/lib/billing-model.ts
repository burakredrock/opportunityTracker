import type { Plan } from "./membership";
export type Interval = "month" | "year";
export const prices = {
  starter: { month: 3999, year: 37999 },
  professional: { month: 6999, year: 74999 },
} as const;
export function isInterval(v: unknown): v is Interval {
  return v === "month" || v === "year";
}
export function money(pence: number) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence/100);
}
export type BillingMode = "preview" | "test" | "live" | "unconfigured";
export type BillingState = {
  _id: string;
  mode: "test" | "live";
  customerId?: string;
  subscriptionId?: string;
  manualTestAccess?: boolean;
  status?: string;
  plan?: Plan;
  interval?: Interval;
  amount?: number;
  paid?: boolean;
  periodEnd?: Date;
  cancelAtEnd?: boolean;
  refreshedAt?: Date;
  lock?: string;
  lockUntil?: Date;
  checkoutKey?: string;
  checkoutSession?: string;
  checkoutPrice?: string;
};
// Temporary owner-authorized QA entries have no real Stripe subscription.
export function isManualTestAccess(state: BillingState | null | undefined) {
  return !!state?.subscriptionId?.startsWith("manual-test-access:");
}
// A non-terminal subscription is managed by Stripe, never by a new checkout.
export function hasCurrentSubscription(state: BillingState | null | undefined) {
  return !!state && (state.status === "review_required" ||
    (!!state.subscriptionId && !["canceled", "incomplete_expired"].includes(state.status || "")));
}
export function billingMode(env: Record<string, string | undefined> = process.env): BillingMode {
  const key = env.STRIPE_API_KEY || "";
  const requested = env.STRIPE_BILLING_MODE;
  if (!key && !requested) {
    // A deployed HTTPS instance must not silently revert to free preview
    // merely because a secret was removed from its environment.
    if (env.APP_URL) {
      try { if (!["localhost","127.0.0.1","[::1]"].includes(new URL(env.APP_URL).hostname)) return "unconfigured"; }
      catch { return "unconfigured"; }
    }
    return "preview";
  }
  if ((requested === "test" || !requested) && /^(sk|rk)_test_/.test(key)) return "test";
  if (requested === "live" && /^(sk|rk)_live_/.test(key) &&
      env.STRIPE_LIVE_APPROVED === "yes" && env.STRIPE_WEBHOOK_SECRET &&
      ["inclusive","exclusive"].includes(env.STRIPE_TAX_BEHAVIOR || "") &&
      // REDROCK APPS LTD is not VAT registered. Fail closed if automatic tax is enabled
      // until a future, explicitly reviewed VAT registration/catalogue change.
      env.STRIPE_AUTOMATIC_TAX === "false") return "live";
  return "unconfigured";
}
export function entitled(state: BillingState | null, mode: BillingMode, now = Date.now()) {
  return mode === "preview" || !!(state && state.mode === mode &&
    (mode === "test" || mode === "live") && state.status === "active" &&
    state.paid && state.plan && state.interval &&
    state.periodEnd && new Date(state.periodEnd).getTime() > now);
}
export function sku(plan: Plan, interval: Interval) {
  return "ot_" + plan + "_" + interval + "_" + prices[plan][interval];
}
export function identifyPrice(price: any): {plan: Plan; interval: Interval; amount: number} | null {
  for (const plan of ["starter", "professional"] as const)
    for (const interval of ["month","year"] as const)
      if (price?.lookup_key === sku(plan,interval) && price.currency === "gbp" &&
        price.unit_amount === prices[plan][interval] && price.recurring?.interval === interval &&
        price.recurring?.interval_count === 1)
        return {plan,interval,amount:price.unit_amount};
  return null;
}
