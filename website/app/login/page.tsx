import type { Metadata } from "next";
import { AuthPreview } from "@/components/auth-preview";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/session";
export const metadata: Metadata = { title: "Sign in" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  if (await getAccount()) redirect("/dashboard");
  const { error, notice } = await searchParams;
  return (
    <AuthPreview
      mode="login"
      error={typeof error === "string" ? error : undefined}
      notice={notice}
    />
  );
}
