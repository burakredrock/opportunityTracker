import type { Metadata } from "next";
import { AuthPreview } from "@/components/auth-preview";
import { getAccount } from "@/lib/session";
import { isPlan } from "@/lib/membership";
import { isInterval } from "@/lib/billing-model";
import { redirect } from "next/navigation";
export const metadata: Metadata = { title: "Register" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; interval?: string; error?: string }>;
}) {
  if (await getAccount()) redirect("/dashboard");
  const { plan, interval, error } = await searchParams;
  const period=isInterval(interval)?interval:"month";
  if (!isPlan(plan)) redirect("/pricing?interval="+period);
  return <AuthPreview mode="register" interval={period} plan={plan} error={typeof error==="string"?error:undefined}/>;
}
