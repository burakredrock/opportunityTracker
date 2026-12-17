import type { Metadata } from "next";
import { FileSearch, Info } from "lucide-react";
import { NoticeExplorer, FeedStatus } from "@/components/notice-ui";
export const metadata: Metadata = { title: "Opportunities" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ category?: string | string[] }>;
}) {
  const params = await searchParams;
  const category =
    typeof params.category === "string" ? params.category : "all";
  return (
    <div className="container inner-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <FileSearch size={16} /> UK CONTRACT INTELLIGENCE
          </div>
          <h1>Explore opportunities</h1>
          <p>
            Find recently awarded UK public contracts relevant to your business.
          </p>
        </div>
        <FeedStatus />
      </div>
      <div className="notice-banner neutral">
        <Info size={19} />
        <span>
          <strong>Live notice preview.</strong> The feed contains original
          contract awards. Supplier sales opportunities and estimated sale
          values will be added after analysis is connected.
        </span>
      </div>
      <NoticeExplorer key={category} initialCategory={category} />
    </div>
  );
}
