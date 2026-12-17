import type { Metadata } from "next";
import { AuthPreview } from "@/components/auth-preview";
import { getAccount } from "@/lib/session";
import { redirect } from "next/navigation";
export const metadata: Metadata = { title: "Register" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; error?: string }>;
}) {
  if (await getAccount()) redirect("/dashboard");
  const { plan, error } = await searchParams;
  return (
    <AuthPreview
      mode="register"
      plan={typeof plan === "string" ? plan : undefined}
      error={typeof error === "string" ? error : undefined}
    />
  );
}
