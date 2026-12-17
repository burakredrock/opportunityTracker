import { getAccount } from "@/lib/session";
import { notFound } from "next/navigation";
import { NoticeDetail } from "@/components/notice-detail";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f]{32}$/.test(id)) notFound();
  return <NoticeDetail id={id} signedIn={!!(await getAccount())} />;
}
