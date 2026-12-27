import { publicCustomerSummary } from "./public-customer-summary";
import { getLocationCatalog } from "./location-store";
import { resolveWorkLocation, type LocationResolution } from "./location-matching";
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
  if (account && (account.entitled === false || (account.plan === "starter" && !account.sector))) return { opportunities: [], fetchedAt: new Date().toISOString() };
  const db = (await connect()).db(
    process.env.MONGODB_DATABASE || "opportunity_tracker",
  );
  const docs = await db
    .collection("opportunities")
    .find({ ...visibleOpportunityQuery(), ...(account?.plan === "starter" && account.sector ? {"card.sectors": account.sector} : {}) }, {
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
  const catalogue=await getLocationCatalog(db).catch(()=>null);
  return {
    opportunities: docs
      .filter(doc => hasUpcomingWork(doc.raw_notice, doc.card?.target) && (!account || canAccess(account, doc.card?.sectors)))
      .map((doc) => {
        const stored=doc.work_location?.resolution as LocationResolution|undefined;
        const resolution=stored?.version===1&&Array.isArray(stored.labels)&&Array.isArray(stored.match_ids)?stored:catalogue?resolveWorkLocation(doc.work_location,catalogue):undefined;
        const paths=catalogue&&resolution&&Array.isArray(resolution.location_ids)?resolution.location_ids.flatMap(id=>{
          const row=catalogue.byId.get(id);
          return row?[[...row.ancestor_ids,row._id]]:[];
        }):undefined;
        return toPublicOpportunity(doc, !!account,resolution,paths);
      })
      .map(n => n && account?.plan === "starter" && account.sector ? { ...n, sectors: [account.sector], title: account.sector + " opportunity" } : n)
      .filter((n): n is PublicOpportunity => n !== null),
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
      const doc=await db.collection<{_id:string;raw_notice?:unknown;card?:{target?:unknown}}>("opportunities").findOne(
        {_id:id,...visibleOpportunityQuery()},
        {projection:{
          "card.customer_summary":1,"card.target":1,"contractor_contact.company_name":1,
          "raw_notice.buyer.name":1,"raw_notice.parties.name":1,"raw_notice.parties.roles":1,
          "raw_notice.awards.suppliers.name":1,"raw_notice.tender.title":1,
          "raw_notice.awards.id":1,"raw_notice.awards.contractPeriod.startDate":1,
          "raw_notice.contracts.awardID":1,"raw_notice.contracts.period.startDate":1,
          "raw_notice.id":1,"raw_notice.ocid":1,notice_id:1,ocid:1,
        },maxTimeMS:5000},
      );
      return doc && hasUpcomingWork(doc.raw_notice,doc.card?.target) ? publicCustomerSummary(doc) : "";
    })(),6000);
  }catch{
    return "";
  }
}
