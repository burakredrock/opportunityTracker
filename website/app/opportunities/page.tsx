import { loadLocationSelection } from "@/lib/location-store";
import { preferencesFor } from "@/lib/preferences";
import { getAccount } from "@/lib/session";
import type { Metadata } from "next";
import { FileSearch, Info } from "lucide-react";
import { NoticeExplorer, FeedStatus } from "@/components/notice-ui";
export const metadata: Metadata = { title: "Opportunities" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const signedIn = await getAccount();
  const account = signedIn;
  const initial = Object.fromEntries(
    Object.entries(params).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
  const locations=await loadLocationSelection(account?.company,initial.location);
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
          <strong>
            {account ? "Member access." : "Public opportunity preview."}
          </strong>{" "}
          {account
            ? account.plan === "starter"
              ? "Only opportunities in your selected sector are displayed."
              : "Full details are available across all sectors."
            : "Contractor and project details are protected."}{" "}
          Estimates indicate potential sales and do not guarantee orders.
        </span>
      </div>
      <NoticeExplorer
        key={JSON.stringify(initial)}
        initial={initial}
        initialLocations={locations.options}
        entitledOnly={!!account}
        advanced={account?.plan === "professional" && account.entitled}
        preferences={preferencesFor(account)}
      />
    </div>
  );
}
