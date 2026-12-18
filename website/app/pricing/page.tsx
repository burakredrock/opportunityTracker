import type { Metadata } from "next";
import { Pricing } from "@/components/pricing";
import { isInterval } from "@/lib/billing-model";
export const metadata: Metadata = { title: "Membership" };
export default async function Page({searchParams}: {searchParams: Promise<{interval?:string}>}) {
  const {interval}=await searchParams;
  return <Pricing interval={isInterval(interval)?interval:"month"}/>;
}
