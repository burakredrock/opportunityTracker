"""MongoDB persistence for accepted sales cards. SQLite remains the analysis log."""
import hashlib
import json
import os
import uuid
import sys
import re
import unicodedata
from difflib import SequenceMatcher
from math import isfinite
from ai.context import ALLOWED
from ai.valuation import band
from work_location import work_location
from contractor_contact import contractor_contact
from datetime import datetime, timezone, timedelta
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


# Conservative cross-stage identity: same procurement, contractor, and product/service.
# Punctuation/case changes are ignored; similar but non-identical offers are review suggestions.
def normalize(value):
    return " ".join(re.findall(r"[^\W_]+", unicodedata.normalize("NFKC", str(value or "")).casefold()))


def identity(raw, card):
    scope = raw.get("ocid") or raw.get("id")
    return hashlib.sha256(json.dumps([scope, normalize(card.get("target")), normalize(card.get("offer"))],
                                    ensure_ascii=False).encode()).hexdigest()


def as_date(value):
    if isinstance(value, str):
        try:
            value = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    if isinstance(value, datetime):
        return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)
    return None


def contract_end(raw, card):
    target = normalize(card.get("target"))
    awards = {a.get("id") for a in raw.get("awards") or []
              if any(normalize(s.get("name")) == target for s in a.get("suppliers") or [])}
    ends = [as_date((c.get("period") or {}).get("endDate"))
            for c in raw.get("contracts") or [] if c.get("awardID") in awards]
    return max((end for end in ends if end), default=None)


def default_expiry(raw, card, created):
    expiry = created + timedelta(days=30)
    end = contract_end(raw, card)
    return min(expiry, end) if end else expiry


def status(doc, now=None):
    if doc.get("lifecycle") == "duplicate":
        return "duplicate"
    if doc.get("lifecycle") == "archived" or not doc.get("published"):
        return "archived" if doc.get("lifecycle") != "expired" else "expired"
    expiry = as_date(doc.get("expires_at"))
    return "expired" if expiry and expiry <= (now or datetime.now(timezone.utc)) else "active"


def prepare_collection(col):
    """Upgrade legacy documents without deleting their history or changing canonical IDs."""
    col.create_index("opportunity_key", unique=True, sparse=True, name="unique_procurement_opportunity")
    col.create_index("expires_at", name="opportunity_expiry")
    col.create_index("ocid", name="procurement_scope")
    for doc in col.find({"opportunity_key": {"$exists": False}, "lifecycle": {"$ne": "duplicate"}}).sort("created_at", 1):
        raw, card = doc.get("raw_notice") or {"id": doc.get("notice_id"), "ocid": doc.get("ocid")}, doc.get("card") or {}
        key = identity(raw, card)
        existing = col.find_one({"opportunity_key": key})
        changes = {"expires_at": default_expiry(raw, card, as_date(doc.get("created_at")) or datetime.now(timezone.utc))}
        if existing:
            changes.update(lifecycle="duplicate", duplicate_of=existing["_id"], published=False)
            merge={"$addToSet":{"source_notice_ids":{"$each":[i for i in [existing.get("notice_id"),doc.get("notice_id")] if i]}}}
            if doc.get("stage")=="UK7" and existing.get("stage")!="UK7":
                evidence={k:doc[k] for k in ("notice_id","stage","raw_notice","work_location","contractor_contact","analysis_reason","analysis_warnings","analysis_sources","analysis_version","analysis_run") if k in doc}
                if not existing.get("edited_at"):
                    evidence["card"]=card
                else:
                    evidence["contractor_contact"]=contractor_contact(raw,existing.get("card") or card)
                end=contract_end(raw,existing.get("card") or card)
                old_expiry=as_date(existing.get("expires_at"))
                if end and old_expiry and end<old_expiry and not existing.get("expiry_manually_set"):
                    evidence["expires_at"]=end
                merge["$set"]=evidence
            col.update_one({"_id":existing["_id"]},merge)
        else:
            changes.update(opportunity_key=key, lifecycle="active" if doc.get("published") else "archived")
        try:
            col.update_one({"_id": doc["_id"], "opportunity_key": {"$exists": False}}, {"$set": changes})
        except DuplicateKeyError:
            existing = col.find_one({"opportunity_key": key})
            if existing and existing["_id"] != doc["_id"]:
                col.update_one({"_id": doc["_id"]}, {"$set": {"lifecycle": "duplicate", "duplicate_of": existing["_id"], "published": False}})
    col.update_many({"published": True, "expires_at": {"$lte": datetime.now(timezone.utc)}},
                    {"$set": {"published": False, "lifecycle": "expired"}})


def similar_candidates(col, raw, card, own_id=None):
    if not raw.get("ocid"):
        return []
    offer = normalize(card.get("offer"))
    tokens = set(offer.split())
    result = []
    for doc in col.find({"ocid": raw["ocid"], "lifecycle": {"$ne": "duplicate"}}):
        other = doc.get("card") or {}
        if doc["_id"] == own_id or normalize(other.get("target")) != normalize(card.get("target")):
            continue
        text = normalize(other.get("offer"))
        words = set(text.split())
        if text and (SequenceMatcher(None, offer, text).ratio() >= .72 or
                     (tokens and words and len(tokens & words) / len(tokens | words) >= .5)):
            result.append({"id": doc["_id"], "offer": other.get("offer"), "status": status(doc)})
    return result[:10]


def save_card(raw, card, result, version, run_id, stage):
    stamp = datetime.now(timezone.utc)
    key = identity(raw, card)
    values = {
        "notice_id": raw["id"], "ocid": raw.get("ocid"), "stage": stage,
        "raw_notice": raw, "card": card,
        "contractor_contact": contractor_contact(raw, card),
        "work_location": work_location(raw, result), "analysis_reason": result.get("reason"),
        "analysis_warnings": result.get("warnings", []), "analysis_sources": result.get("sources", []),
        "analysis_version": version, "analysis_run": run_id, "updated_at": stamp,
    }
    try:
        col = collection()
        prepare_collection(col)
        previous = col.find_one({"opportunity_key": key})
        if previous:
            # Preserve manual edits and lifecycle. A later UK6 must not replace UK7 evidence.
            newer = (previous.get("stage") != "UK7" or stage == "UK7") and (
                stage == "UK7" and previous.get("stage") != "UK7" or
                (as_date(raw.get("date")) or stamp) >= (as_date((previous.get("raw_notice") or {}).get("date")) or stamp))
            change = {"updated_at": stamp}
            if newer:
                change.update(values)
                if previous.get("edited_at"):
                    edited = previous["card"]
                    change.update(card=edited, contractor_contact=contractor_contact(raw, edited))
                end = contract_end(raw, change["card"])
                expires = as_date(previous.get("expires_at"))
                if end and expires and end < expires and not previous.get("expiry_manually_set"):
                    change["expires_at"] = end
            col.update_one({"_id": previous["_id"]}, {"$set": change, "$addToSet": {"source_notice_ids": {"$each": [previous.get("notice_id"), raw["id"]]}}})
            doc = col.find_one({"_id": previous["_id"]})
        else:
            expiry = default_expiry(raw, card, stamp)
            values.update(_id=uuid.uuid4().hex, dedupe_key=fingerprint(raw["id"], card),
                          opportunity_key=key, created_at=stamp, source_notice_ids=[raw["id"]],
                          expires_at=expiry, published=expiry > stamp, lifecycle="active" if expiry > stamp else "expired")
            try:
                col.insert_one(values)
                doc = col.find_one({"_id": values["_id"]})
            except DuplicateKeyError:
                doc = col.find_one({"opportunity_key": key})
                if not doc:
                    raise
                previous = doc
        if status(doc) == "expired" and doc.get("published"):
            col.update_one({"_id":doc["_id"]}, {"$set":{"published":False,"lifecycle":"expired"}})
            doc["published"],doc["lifecycle"]=False,"expired"
        return {"state": "saved", "id": doc["_id"], "duplicate": bool(previous),
                "lifecycle": status(doc), "created_at": as_date(doc["created_at"]).isoformat(),
                "similar": similar_candidates(col, raw, card, doc["_id"])}
    except StoreError:
        raise
    except Exception:
        raise StoreError("MongoDB write failed. Check Atlas access, credentials and connection; retry from the card.") from None


def serialize_card(doc, col):
    raw = doc.get("raw_notice") or {}
    return {"id": doc["_id"], "notice_id": doc.get("notice_id"), "ocid": doc.get("ocid"),
            "stage": doc.get("stage"), "card": doc.get("card"), "status": status(doc),
            "created_at": as_date(doc.get("created_at")).isoformat() if as_date(doc.get("created_at")) else None,
            "expires_at": as_date(doc.get("expires_at")).isoformat() if as_date(doc.get("expires_at")) else None,
            "edited_at": as_date(doc.get("edited_at")).isoformat() if as_date(doc.get("edited_at")) else None,
            "tender": (raw.get("tender") or {}).get("title"), "duplicate_of": doc.get("duplicate_of"),
            "source_notice_ids": [i for i in doc.get("source_notice_ids", [doc.get("notice_id")]) if i],
            "similar": similar_candidates(col, raw, doc.get("card") or {}, doc["_id"]) if status(doc) != "duplicate" else []}


def list_cards(state="all", query="", page=1):
    try:
        col = collection()
        prepare_collection(col)
        if state not in ("all", "active", "expired", "archived", "duplicate"):
            raise StoreError("Invalid lifecycle filter.")
        filters = {}
        if state != "all":
            filters["lifecycle"] = state
        if query:
            clause = {"$regex": re.escape(str(query)[:200]), "$options": "i"}
            filters["$or"] = [{k: clause} for k in ("_id", "card.target", "card.offer", "notice_id", "ocid", "raw_notice.tender.title")]
        page = max(1, min(int(page), 100000))
        count = col.count_documents(filters)
        rows = col.find(filters).sort("created_at", -1).skip((page-1)*30).limit(30)
        return {"rows":[serialize_card(d,col) for d in rows], "count":count, "page":page}
    except StoreError:
        raise
    except Exception:
        raise StoreError("Could not load opportunity management. Check MongoDB connection.") from None


def edit_card(oid, data):
    try:
        col=collection()
        prepare_collection(col)
        doc=col.find_one({"_id":oid})
        if not doc or doc.get("lifecycle") == "duplicate":
            raise StoreError("Opportunity not found or consolidated.")
        card=dict(doc.get("card") or {})
        for name,limit in (("offer",500),("rationale",4000),("uncertainty",2000)):
            value=data.get(name)
            if not isinstance(value,str) or len(value)>limit or (name!="uncertainty" and not value.strip()):
                raise StoreError("Invalid "+name+".")
            card[name]=value.strip()
        sectors=data.get("sectors")
        if not isinstance(sectors,list) or not sectors or any(x not in ALLOWED.values() for x in sectors):
            raise StoreError("Choose at least one valid sector.")
        card["sectors"]=list(dict.fromkeys(sectors))
        sale=dict(card.get("sale") or {})
        low,high=data.get("low"),data.get("high")
        if low is None and high is None:
            sale.update(low=None,high=None,min_gbp=None,max_gbp=None,band=sale.get("band","Unknown") if sale.get("min_gbp") is None and sale.get("max_gbp") is None else "Unknown")
        elif not all(type(n) in (int,float) and isfinite(n) and 0<=n<=1e15 for n in (low,high)) or low>high or high<=0:
            raise StoreError("Enter a valid minimum and maximum price.")
        else:
            sale.update(low=low,high=high,min_gbp=low,max_gbp=high,band=band(low) if band(low)==band(high) else band(low)+" – "+band(high))
        if data.get("confidence") not in ("low","medium","high","unknown") or data.get("period") not in (None,"one_off","monthly","annual","contract"):
            raise StoreError("Invalid confidence or period.")
        sale.update(confidence=data["confidence"],period=data["period"],kind="commercial" if low is not None else "unknown")
        if (low,high)!=(card.get("sale",{}).get("min_gbp"),card.get("sale",{}).get("max_gbp")):
            sale.update(reason="Manually edited commercial estimate.",quote=None,warnings=[])
        card["sale"]=sale
        stamp=datetime.now(timezone.utc)
        col.update_one({"_id":oid},{"$set":{"card":card,"edited_at":stamp,"updated_at":stamp}})
        return serialize_card(col.find_one({"_id":oid}),col)
    except StoreError:
        raise
    except Exception:
        raise StoreError("Could not update opportunity.") from None


def change_lifecycle(oid, action, expiry=None):
    try:
        col=collection()
        prepare_collection(col)
        doc=col.find_one({"_id":oid})
        if not doc or doc.get("lifecycle")=="duplicate":
            raise StoreError("Opportunity not found or consolidated.")
        stamp=datetime.now(timezone.utc)
        changes={"updated_at":stamp}
        if action=="archive":
            changes.update(published=False,lifecycle="archived")
        elif action in ("restore","expiry"):
            date=as_date(expiry)
            if not date or date<=stamp:
                raise StoreError("Select a future expiry date.")
            changes.update(expires_at=date,expiry_manually_set=True)
            if action=="restore" or status(doc)=="active":
                changes.update(published=True,lifecycle="active")
        else:
            raise StoreError("Invalid lifecycle action.")
        col.update_one({"_id":oid},{"$set":changes})
        return serialize_card(col.find_one({"_id":oid}),col)
    except StoreError:
        raise
    except Exception:
        raise StoreError("Could not update opportunity lifecycle.") from None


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
