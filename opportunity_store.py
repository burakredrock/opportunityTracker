"""MongoDB persistence for accepted sales cards. SQLite remains the analysis log."""
import hashlib
import json
import os
import uuid
import sys
from work_location import work_location
from contractor_contact import contractor_contact
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pymongo import MongoClient, ReturnDocument
from pymongo.errors import DuplicateKeyError

load_dotenv(Path(__file__).resolve().parent / ".env")


class StoreError(Exception):
    """Safe, user-facing error. Never expose the connection URI."""


@lru_cache(maxsize=1)
def collection():
    uri = os.getenv("MONGODB_URI")
    if not uri:
        raise StoreError("MONGODB_URI is not set in the root .env file.")
    client = MongoClient(uri, serverSelectionTimeoutMS=5000, connectTimeoutMS=5000,
                         socketTimeoutMS=10000, timeoutMS=12000, appname="opportunity-tracker-admin")
    col = client[os.getenv("MONGODB_DATABASE") or "opportunity_tracker"]["opportunities"]
    try:
        col.create_index("dedupe_key", unique=True, name="unique_opportunity")
        col.create_index("created_at", name="publication_date")
        return col
    except Exception:
        client.close()
        raise


def fingerprint(notice_id, card):
    def normalized(value):
        return " ".join(str(value or "").split()).casefold()
    # Same notice + same named contractor + same product/service is one opportunity.
    key = [str(notice_id), normalized(card.get("target")), normalized(card.get("offer"))]
    return hashlib.sha256(json.dumps(key, ensure_ascii=False).encode()).hexdigest()


def save_card(raw, card, result, version, run_id, stage):
    stamp = datetime.now(timezone.utc)
    key = fingerprint(raw["id"], card)
    values = {
        "notice_id": raw["id"], "ocid": raw.get("ocid"), "stage": stage,
        "raw_notice": raw, "card": card,
        "contractor_contact": contractor_contact(raw, card),
        "work_location": work_location(raw, result), "analysis_reason": result.get("reason"),
        "analysis_warnings": result.get("warnings", []), "analysis_sources": result.get("sources", []),
        "analysis_version": version, "analysis_run": run_id,
        "updated_at": stamp, "published": True,
    }
    update = {
        "$set": values,
        "$setOnInsert": {"_id": uuid.uuid4().hex, "dedupe_key": key, "created_at": stamp},
    }
    try:
        col = collection()
        try:
            doc = col.find_one_and_update({"dedupe_key": key}, update, upsert=True,
                                          return_document=ReturnDocument.AFTER)
        except DuplicateKeyError:
            doc = col.find_one_and_update({"dedupe_key": key}, {"$set": values},
                                          return_document=ReturnDocument.AFTER)
        if not doc:
            raise StoreError("Opportunity could not be saved. Retry from the card.")
        return {"state": "saved", "id": doc["_id"],
                "created_at": doc["created_at"].replace(tzinfo=timezone.utc).isoformat()}
    except StoreError:
        raise
    except Exception:
        raise StoreError("MongoDB write failed. Check Atlas access, credentials and connection; retry from the card.") from None


def delete_card(opportunity_id):
    try:
        collection().delete_one({"_id": opportunity_id})
    except StoreError:
        raise
    except Exception:
        raise StoreError("MongoDB delete failed. Check the connection and try again.") from None


def backfill_locations():
    col = collection()
    count = 0
    for doc in col.find({"work_location": {"$exists": False}}, {"raw_notice": 1}):
        col.update_one({"_id": doc["_id"], "work_location": {"$exists": False}},
                       {"$set": {"work_location": work_location(doc.get("raw_notice") or {})}})
        count += 1
    return count


def backfill_contacts():
    col = collection()
    count = 0
    for doc in col.find({"contractor_contact": {"$exists": False}}, {"raw_notice": 1, "card": 1}):
        contact = contractor_contact(doc.get("raw_notice") or {}, doc.get("card") or {})
        result = col.update_one({"_id": doc["_id"], "contractor_contact": {"$exists": False}},
                                {"$set": {"contractor_contact": contact}})
        count += result.modified_count
    return count


if __name__ == "__main__":
    try:
        if "backfill-locations" in sys.argv:
            print(f"Locations added: {backfill_locations()}")
        if "backfill-contacts" in sys.argv:
            print(f"Contractor contact records updated: {backfill_contacts()}")
        count = collection().count_documents({"published": True})
        print(f"MongoDB connection OK. Published opportunities: {count}")
    except Exception:
        raise SystemExit("MongoDB connection failed. Check root .env, Atlas database user, password and IP access list.") from None
