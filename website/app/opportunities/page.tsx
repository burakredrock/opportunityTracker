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
            Find potential sales identified from awarded UK public contracts.
          </p>
        </div>
        <FeedStatus />
      </div>
      <div className="notice-banner neutral">
        <Info size={19} />
        <span>
          <strong>Public opportunity preview.</strong> Contractor and project
          details are protected. Estimates indicate potential sales and do not
          guarantee orders.
        </span>
      </div>
      <NoticeExplorer key={category} initialCategory={category} />
    </div>
  );
}
