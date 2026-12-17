import { MongoClient } from "mongodb";
import { config } from "dotenv";
import { resolve } from "node:path";
import { DeadlineError, withinDeadline } from "./deadline";
import {
  toPublicOpportunity,
  type Feed,
  type PublicOpportunity,
} from "./opportunities";

// Both local apps use the root .env. Deployed applications can use server
// environment variables instead. Never put the URI in NEXT_PUBLIC_*.
config({
  path: resolve(process.cwd(), "..", ".env"),
  quiet: true,
  override: false,
});
const globalMongo = globalThis as typeof globalThis & {
  opportunityMongo?: Promise<MongoClient>;
};
async function connect() {
  if (!globalMongo.opportunityMongo) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new ConfigurationError();
    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      socketTimeoutMS: 6000,
      appName: "opportunity-tracker-web",
    });
    const connection = client.connect();
    globalMongo.opportunityMongo = withinDeadline(connection, 6000).catch(
      (error) => {
        globalMongo.opportunityMongo = undefined;
        // A timed-out DNS/connection attempt must not poison future attempts.
        // Close when the original attempt settles, without delaying the response.
        void connection
          .then(
            () => client.close(),
            () => client.close(),
          )
          .catch(() => {});
        throw error;
      },
    );
  }
  return globalMongo.opportunityMongo;
}
async function getPublicFeed(): Promise<Feed> {
  const db = (await connect()).db(
    process.env.MONGODB_DATABASE || "opportunity_tracker",
  );
  const docs = await db
    .collection("opportunities")
    .find(
      { published: true },
      {
        projection: {
          _id: 1,
          published: 1,
          created_at: 1,
          "card.sectors": 1,
          "card.basis": 1,
          "card.sale.min_gbp": 1,
          "card.sale.max_gbp": 1,
          "card.sale.band": 1,
          "card.sale.confidence": 1,
          "card.sale.period": 1,
        },
        sort: { created_at: -1, _id: -1 },
        maxTimeMS: 5000,
      },
    )
    .toArray();
  return {
    opportunities: docs
      .map(toPublicOpportunity)
      .filter((n): n is PublicOpportunity => n !== null),
    fetchedAt: new Date().toISOString(),
  };
}

class ConfigurationError extends Error {}

export type FeedResult =
  { feed: Feed; error: null } | { feed: null; error: string };

// Used by both the initial server render and the refresh endpoint. No private
// document fields or database credentials can enter either result.
export async function readPublicFeed(): Promise<FeedResult> {
  try {
    return { feed: await withinDeadline(getPublicFeed(), 10000), error: null };
  } catch (error) {
    const message =
      error instanceof ConfigurationError
        ? "Opportunity feed is not configured."
        : error instanceof DeadlineError
          ? "Opportunity feed timed out. Please retry."
          : "The opportunity feed is temporarily unavailable. Please try again.";
    console.error("[opportunity-feed]", message);
    return { feed: null, error: message };
  }
}
