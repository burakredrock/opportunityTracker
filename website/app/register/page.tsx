import type { Metadata } from "next";
import { AuthPreview } from "@/components/auth-preview";
export const metadata: Metadata = { title: "Register" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const { plan } = await searchParams;
  return (
    <AuthPreview
      mode="register"
      plan={plan === "starter" || plan === "professional" ? plan : undefined}
    />
  );
}
