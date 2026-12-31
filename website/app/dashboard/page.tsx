import { loadLocationSelection } from "@/lib/location-store";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/session";
import { NoticeExplorer } from "@/components/notice-ui";
import Link from "next/link";
import { headers } from "next/headers";
import { CheckoutSummary } from "@/components/checkout-summary";
import { hasCurrentSubscription } from "@/lib/billing-model";
import { Dashboard } from "@/components/dashboard";
export const metadata: Metadata = { title: "Dashboard" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const account = await getAccount();
  const params = await searchParams;
  const initial = Object.fromEntries(
    Object.entries(params).filter(
      (e): e is [string, string] =>
        typeof e[1] === "string" && e[0] !== "invite",
    ),
  );
  if (!account) {
    if (initial.tab !== "saved") redirect("/login");
    return (
      <div className="container inner-page">
        <h1>Saved opportunities</h1>
        <p>
          Guest shortlist stored in this browser.{" "}
          <Link href="/login">Sign in</Link> for an account-linked shortlist.
        </p>
        <NoticeExplorer
          initial={initial}
          initialLocations={(await loadLocationSelection(undefined,initial.location)).options}
          formAction="/dashboard"
          tab="saved"
          onlySaved
        />
      </div>
    );
  }
  if (account.role !== "admin" && initial.tab === "subscription") redirect("/dashboard");
  const awaitingCheckout = account.role==="admin" && account.billingMode!=="preview" && !hasCurrentSubscription(account.billing);
  if (awaitingCheckout && (initial.tab==="subscription" || !initial.tab))
    return <CheckoutSummary account={account} initial={initial}/>;
  if(account.role==="admin"&&account.plan==="starter"&&!account.subscriptionRegionId&&!awaitingCheckout&&initial.tab!=="profile"&&initial.tab!=="subscription")redirect("/dashboard?tab=profile");
  const h = await headers();
  const host = h.get("host") || "localhost:3000";
  const protocol = h.get("x-forwarded-proto") === "https" ? "https" : "http";
  return (
    <Dashboard
      origin={protocol + "://" + host}
      account={account}
      initial={initial}
      tab={initial.tab || "overview"}
      invites={
        typeof params.invite === "string"
          ? [params.invite]
          : params.invite || []
      }
    />
  );
}
