import { publicCustomerSummary } from "./public-customer-summary";
import { getLocationCatalog } from "./location-store";
import { englandCoverage, workResolution } from "./region-access";
import { recordEvent } from "./system-events";
import { visibleOpportunityQuery } from "./lifecycle";
import { canAccess, type Access } from "./membership";
import { MongoClient } from "mongodb";
import { config } from "dotenv";
import { resolve } from "node:path";
import { DeadlineError, withinDeadline } from "./deadline";
import {
  toPublicOpportunity,
  hasUpcomingWork,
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
export async function connect() {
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
        recordEvent("mongodb","connection_failed");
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
async function getPublicFeed(account: Access | null): Promise<Feed> {
  if (account && (account.entitled === false || (account.plan === "starter" && !account.subscriptionRegionId))) return { opportunities: [], fetchedAt: new Date().toISOString() };
  const db = (await connect()).db(
    process.env.MONGODB_DATABASE || "opportunity_tracker",
  );
  const docs = await db
    .collection("opportunities")
    .find(visibleOpportunityQuery(), {
      projection: {
        _id: 1,
        published: 1,
        created_at: 1,
        work_location: 1,
        ...(account
          ? {
              contractor_contact: 1,
              "card.offer": 1,
              "card.customer_summary": 1,
              "raw_notice.tender.title": 1,
              "raw_notice.tender.description": 1,
            }
          : {}),
        "card.target": 1,
        "raw_notice.awards.id": 1,
        "raw_notice.awards.suppliers.name": 1,
        "raw_notice.awards.contractPeriod.startDate": 1,
        "raw_notice.contracts.awardID": 1,
        "raw_notice.contracts.period.startDate": 1,
        "card.sectors": 1,
        "card.basis": 1,
        "card.sale.min_gbp": 1,
        "card.sale.max_gbp": 1,
        "card.sale.band": 1,
        "card.sale.period": 1,
      },
      sort: { created_at: -1, _id: -1 },
      maxTimeMS: 5000,
    })
    .toArray();
  const catalogue=await getLocationCatalog(db);
  return {
    opportunities: docs
      .filter(doc => hasUpcomingWork(doc.raw_notice, doc.card?.target))
      .map((doc) => {
        const resolution=workResolution(doc.work_location,catalogue);
        const coverage=englandCoverage(resolution,catalogue,doc.work_location);
        if(coverage.kind==="outside" || (account && !canAccess(account,coverage)))return null;
        const paths=resolution.location_ids.flatMap(id=>{
          const row=catalogue.byId.get(id);
          return row?[[...row.ancestor_ids,row._id]]:[];
        });
        const n=toPublicOpportunity(doc, !!account,resolution,paths);
        // Region filters include wide and uncertain work, without changing
        // the stored evidence or pretending the work is in every region.
        return n?{...n,locations:coverage.kind==="unknown"?[...new Set([...n.locations,"Work location not confirmed"])]:n.locations,locationMatchIds:[...new Set([...(n.locationMatchIds||[]),...coverage.regionIds])]}:null;
      })
      .filter((n): n is PublicOpportunity & {locationMatchIds:string[]} => n !== null),
    fetchedAt: new Date().toISOString(),
  };
}

class ConfigurationError extends Error {}

export type FeedResult =
  { feed: Feed; error: null } | { feed: null; error: string };

// Guest responses contain only public fields. Member-only details require
// server-side session verification in the caller. No credentials are serialized.
export async function readPublicFeed(
  account: Access | null = null,
): Promise<FeedResult> {
  try {
    return {
      feed: await withinDeadline(getPublicFeed(account), 10000),
      error: null,
    };
  } catch (error) {
    const message =
      error instanceof ConfigurationError
        ? "Opportunity feed is not configured."
        : error instanceof DeadlineError
          ? "Opportunity feed timed out. Please retry."
          : "The opportunity feed is temporarily unavailable. Please try again.";
    console.error("[opportunity-feed]", message);
    recordEvent("mongodb","feed_unavailable");
    return { feed: null, error: message };
  }
}


// Public pitch is loaded only on the individual detail page, not in the
// guest list/feed. The raw identities are used solely for the server-side gate.
export async function readPublicCustomerSummary(id:string):Promise<string>{
  try{
    return await withinDeadline((async()=>{
      const db=(await connect()).db(process.env.MONGODB_DATABASE||"opportunity_tracker");
      const doc=await db.collection<{_id:string;raw_notice?:unknown;work_location?:unknown;card?:{target?:unknown}}>("opportunities").findOne(
        {_id:id,...visibleOpportunityQuery()},
        {projection:{
          "card.customer_summary":1,"card.target":1,"contractor_contact.company_name":1,work_location:1,
          "raw_notice.buyer.name":1,"raw_notice.parties.name":1,"raw_notice.parties.roles":1,
          "raw_notice.awards.suppliers.name":1,"raw_notice.tender.title":1,
          "raw_notice.awards.id":1,"raw_notice.awards.contractPeriod.startDate":1,
          "raw_notice.contracts.awardID":1,"raw_notice.contracts.period.startDate":1,
          "raw_notice.id":1,"raw_notice.ocid":1,notice_id:1,ocid:1,
        },maxTimeMS:5000},
      );
      if(!doc || !hasUpcomingWork(doc.raw_notice,doc.card?.target))return "";
      const catalogue=await getLocationCatalog(db);
      if(englandCoverage(workResolution(doc.work_location,catalogue),catalogue,doc.work_location).kind==="outside")return "";
      return publicCustomerSummary(doc);
    })(),6000);
  }catch{
    return "";
  }
}
