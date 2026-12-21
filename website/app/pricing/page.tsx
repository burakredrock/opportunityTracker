import type { Metadata } from "next";
import { getAccount } from "@/lib/session";
import { redirect } from "next/navigation";
import { Pricing } from "@/components/pricing";
import { isInterval } from "@/lib/billing-model";
export const metadata: Metadata = { title: "Membership" };
export default async function Page({searchParams}: {searchParams: Promise<{interval?:string;error?:string;success?:string}>}) {
  const {interval,error,success}=await searchParams;
  const account=await getAccount();
  if(account && account.role!=="admin") redirect("/dashboard");
  return <Pricing interval={isInterval(interval)?interval:account?.billing?.interval || account?.company.billingInterval || "month"} account={account} error={error} success={success}/>;
}
