from contractor_contact import contractor_contact
import mongomock
import opportunity_store

raw = {"id": "notice-1", "awards": [{"suppliers": [{"id": "supplier-1", "name": "Winner Ltd"}]}],
       "parties": [
           {"id": "buyer-1", "name": "Council", "roles": ["buyer"], "contactPoint": {"email": "buyer@example.invalid"}},
           {"id": "supplier-1", "name": "WINNER LTD", "roles": ["supplier"],
            "contactPoint": {"name": "Sales Desk", "email": "winner@example.invalid", "telephone": "01234 567890"},
            "details": {"url": "https://winner.example.invalid"}}
       ]}
card = {"target": "Winner Ltd", "offer": "Equipment"}
contact = contractor_contact(raw, card)
assert contact["party_id"] == "supplier-1"
assert contact["contact_point"]["email"] == "winner@example.invalid"
assert contact["website"] == "https://winner.example.invalid"
assert contractor_contact(raw, {"target":"Council"}) is None
assert contractor_contact(raw, {"target":"Unknown"}) is None
col = mongomock.MongoClient(tz_aware=True).test.opportunities
col.create_index("dedupe_key", unique=True)
opportunity_store.collection = lambda: col
saved = opportunity_store.save_card(raw, card, {}, "v", 1, "UK7")
doc = col.find_one({"_id":saved["id"]})
assert doc["contractor_contact"] == contact
col.update_one({"_id":saved["id"]},{"$unset":{"contractor_contact":1}})
assert opportunity_store.backfill_contacts() == 1
assert opportunity_store.backfill_contacts() == 0
assert col.find_one({"_id":saved["id"]})["contractor_contact"] == contact
assert col.find_one({"_id":saved["id"]})["created_at"] == doc["created_at"]
print("Contractor-only matching, Mongo save and contact backfill OK")
