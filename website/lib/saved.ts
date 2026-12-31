import { visibleOpportunityQuery } from "./lifecycle";
import { cookies } from "next/headers";
import { connect } from "./mongodb";
import { withinDeadline } from "./deadline";
import { getAccount } from "./session";
import { canAccess } from "./membership";
import { getLocationCatalog } from "./location-store";
import { englandCoverage, workResolution } from "./region-access";
import { isOpportunityId, hasUpcomingWork } from "./opportunities";

export const GUEST_SAVED_COOKIE = "ot_guest_saved";
export const GUEST_LIMIT = 80;

export function guestIds(value: string | undefined) {
  return [...new Set((value || "").split(",").filter(isOpportunityId))].slice(
    0,
    GUEST_LIMIT,
  );
}

async function accountKey() {
  return (await getAccount())?.user.userId || null;
}

async function database() {
  return (await connect()).db(
    process.env.MONGODB_DATABASE || "opportunity_tracker",
  );
}

export async function readSaved(): Promise<{
  ids: string[];
  error: string | null;
}> {
  try {
    const owner = await accountKey();
    if (!owner)
      return {
        ids: guestIds((await cookies()).get(GUEST_SAVED_COOKIE)?.value),
        error: null,
      };
    const docs = await withinDeadline(
      (async () => {
        const db = await database();
        return db
          .collection("saved_opportunities")
          .find(
            { owner },
            { projection: { opportunity_id: 1 }, maxTimeMS: 5000 },
          )
          .toArray();
      })(),
      8000,
    );
    return {
      ids: docs.map((doc) => doc.opportunity_id).filter(isOpportunityId),
      error: null,
    };
  } catch {
    return {
      ids: [],
      error: "Saved opportunities could not be loaded. Please refresh.",
    };
  }
}

export async function changeSaved(
  id: string,
  save: boolean,
): Promise<{ guest: string[] | null }> {
  if (!isOpportunityId(id)) throw new Error("Invalid opportunity");
  const account = await getAccount();
  const owner = account?.user.userId;
  if (!owner) {
    const previous = guestIds((await cookies()).get(GUEST_SAVED_COOKIE)?.value);
    if (save && !previous.includes(id) && previous.length >= GUEST_LIMIT)
      throw new Error("Guest shortlist full");
    const next = save
      ? [...new Set([...previous, id])]
      : previous.filter((x) => x !== id);
    return { guest: next };
  }
  await withinDeadline(
    (async () => {
      const db = await database();
      const bookmarks = db.collection<{
        _id: string;
        owner: string;
        opportunity_id: string;
        saved_at: Date;
      }>("saved_opportunities");
      const key = owner + ":" + id;
      if (save) {
        const exists = await db
          .collection<{ _id: string; published: boolean; raw_notice?: unknown; work_location?:unknown; card?: { sectors?: unknown; target?: unknown } }>("opportunities")
          .findOne(
            { _id: id, ...visibleOpportunityQuery() },
            { projection: { _id: 1, work_location:1, "card.sectors":1,"card.target":1,"raw_notice.awards.id":1,"raw_notice.awards.suppliers.name":1,"raw_notice.awards.contractPeriod.startDate":1,"raw_notice.contracts.awardID":1,"raw_notice.contracts.period.startDate":1 }, maxTimeMS: 3000 },
          );
        if (!exists || !hasUpcomingWork(exists.raw_notice,exists.card?.target)) throw new Error("Opportunity unavailable");
        const catalogue=await getLocationCatalog(db);
        if(!canAccess(account,englandCoverage(workResolution(exists.work_location,catalogue),catalogue,exists.work_location)))throw new Error("Opportunity unavailable");
        await bookmarks.updateOne(
          { _id: key },
          { $setOnInsert: { owner, opportunity_id: id, saved_at: new Date() } },
          { upsert: true },
        );
      } else {
        await bookmarks.deleteOne({ _id: key, owner });
      }
    })(),
    8000,
  );
  return { guest: null };
}
