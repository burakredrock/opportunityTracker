import type { Metadata } from "next";
import { Pricing } from "@/components/pricing";
export const metadata: Metadata = { title: "Membership" };
export default function Page() {
  return <Pricing />;
}
