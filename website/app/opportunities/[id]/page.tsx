import { notFound } from "next/navigation";
import { NoticeDetail } from "@/components/notice-detail";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^\d{5,8}-\d{4}$/.test(id)) notFound();
  return <NoticeDetail id={id} />;
}
