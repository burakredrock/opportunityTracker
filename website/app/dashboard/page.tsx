import type { Metadata } from "next";
import { isMember } from "@/lib/session";
import { Dashboard } from "@/components/dashboard";
export const metadata: Metadata = { title: "Dashboard preview" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { tab } = params;
  const initial = Object.fromEntries(
    Object.entries(params).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
  return (
    <Dashboard
      initial={initial}
      member={await isMember()}
      tab={typeof tab === "string" ? tab : "overview"}
    />
  );
}
