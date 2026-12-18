import type { Metadata } from "next";
import { AuthPreview } from "@/components/auth-preview";
import { getAccount } from "@/lib/session";
import { redirect } from "next/navigation";
export const metadata: Metadata = { title: "Register" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; interval?: string; error?: string }>;
}) {
  if (await getAccount()) redirect("/dashboard");
  const { plan, interval, error } = await searchParams;
  return (
    <AuthPreview
      mode="register"
      interval={typeof interval === "string" ? interval : undefined}
      plan={typeof plan === "string" ? plan : undefined}
      error={typeof error === "string" ? error : undefined}
    />
  );
}
