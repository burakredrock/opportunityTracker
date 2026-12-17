import type { Metadata } from "next";
import { AuthPreview } from "@/components/auth-preview";
export const metadata: Metadata = { title: "Sign in" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return <AuthPreview mode="login" error={error} />;
}
