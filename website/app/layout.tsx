import type { Metadata } from "next";
import { FeedProvider } from "@/components/feed-provider";
import { TrafficAnalytics } from "@/components/traffic-analytics";
import { Header, Footer } from "@/components/chrome";
import "./globals.css";
import { getAccount } from "@/lib/session";
import { readSaved } from "@/lib/saved";
import { legalIdentity } from "@/lib/legal";
import { readPublicFeed } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  referrer: "same-origin",
  title: {
    default: "Contract-Pulse — England contract intelligence",
    template: "%s | Contract-Pulse",
  },
  description:
    "Discover recently awarded public contracts covering England and explore the companies behind them.",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Render actual public opportunities in the initial HTML. Hydration is only
  // needed for interactions and subsequent refreshes.
  const account = await getAccount();
  const [initial, bookmarks] = await Promise.all([
    readPublicFeed(account),
    readSaved(),
  ]);
  return (
    <html lang="en-GB">
      <body>
        <FeedProvider
          initialFeed={initial.feed}
          initialError={initial.error}
          initialSaved={bookmarks.ids}
          initialSavedError={bookmarks.error}
        >
          <Header member={!!account} canManageBilling={!account || account.role === "admin"} />
          <main id="main">{children}</main>
          <Footer canManageBilling={!account || account.role === "admin"} operator={legalIdentity()} />
          <TrafficAnalytics />
        </FeedProvider>
      </body>
    </html>
  );
}
