import type { Metadata } from "next";
import { FeedProvider } from "@/components/feed-provider";
import { Header, Footer } from "@/components/chrome";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Opportunity Tracker — UK contract intelligence",
    template: "%s | Opportunity Tracker",
  },
  description:
    "Discover recently awarded UK public contracts and explore the companies behind them.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-GB">
      <body>
        <FeedProvider>
          <Header />
          <main id="main">{children}</main>
          <Footer />
        </FeedProvider>
      </body>
    </html>
  );
}
