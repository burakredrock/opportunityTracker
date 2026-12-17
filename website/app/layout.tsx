import type { Metadata } from "next";
import { FeedProvider } from "@/components/feed-provider";
import { Header, Footer } from "@/components/chrome";
import "./globals.css";
import { isMember } from "@/lib/session";
import { readSaved } from "@/lib/saved";
import { readPublicFeed } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: {
    default: "Opportunity Tracker — UK contract intelligence",
    template: "%s | Opportunity Tracker",
  },
  description:
    "Discover recently awarded UK public contracts and explore the companies behind them.",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Render actual public opportunities in the initial HTML. Hydration is only
  // needed for interactions and subsequent refreshes.
  const member = await isMember();
  const [initial, bookmarks] = await Promise.all([
    readPublicFeed(member),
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
          <Header member={member} />
          <main id="main">{children}</main>
          <Footer />
        </FeedProvider>
      </body>
    </html>
  );
}
