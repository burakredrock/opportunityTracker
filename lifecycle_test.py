"""Cross-stage deduplication, management, expiry, and cost report tests (no live APIs)."""
import copy
import json
import tempfile
from datetime import datetime, timezone, timedelta
import mongomock
import opportunity_store as store
import app

now=datetime.now(timezone.utc)
col=mongomock.MongoClient(tz_aware=True).test.opportunities
store.collection=lambda:col
raw={"id":"uk6","ocid":"ocds-example","date":now.isoformat(),"awards":[{"id":"1","suppliers":[{"name":"Example Ltd"}]}],"tender":{"title":"Project"}}
card={"target":"Example Ltd","offer":"Steel components","sectors":[app.ALLOWED["l"]],"rationale":"Initial","uncertainty":"None","sale":{"min_gbp":1000,"max_gbp":3000,"low":1000,"high":3000,"confidence":"low","period":"one_off"}}
first=store.save_card(raw,card,{},"v",1,"UK6")
second=store.save_card({**raw,"id":"uk7"}, {**card,"offer":" steel Components! "},{},"v",2,"UK7")
assert first["id"]==second["id"] and second["duplicate"] and col.count_documents({})==1
doc=col.find_one({"_id":first["id"]})
assert doc["stage"]=="UK7" and set(doc["source_notice_ids"])=={"uk6","uk7"}
other=store.save_card({**raw,"id":"uk7"},{**card,"offer":"Steel components fixings"},{},"v",3,"UK7")
assert other["id"]!=first["id"] and other["similar"]
edit={"offer":"Edited steel components","rationale":"Checked by admin","uncertainty":"","sectors":[app.ALLOWED["l"]],"low":2000,"high":6000,"confidence":"medium","period":"one_off"}
assert store.edit_card(first["id"],edit)["card"]["sale"]["band"]=="Small"
store.save_card(raw,card,{},"v",4,"UK6")
assert col.find_one({"_id":first["id"]})["card"]["offer"]=="Edited steel components"
assert store.change_lifecycle(first["id"],"archive")["status"]=="archived"
store.save_card(raw,card,{},"v",5,"UK6")
assert not col.find_one({"_id":first["id"]})["published"]
assert store.change_lifecycle(first["id"],"restore",(now+timedelta(days=4)).isoformat())["status"]=="active"
col.update_one({"_id":first["id"]},{"$set":{"expires_at":now-timedelta(seconds=1)}})
assert store.list_cards("expired")["rows"][0]["id"]==first["id"]
# Older docs consolidate without deletion, canonical ID preserved and UK7 evidence preferred.
legacy=copy.deepcopy(raw);legacy["ocid"]="ocds-legacy"
for i in range(2):
    r={**legacy,"id":f"legacy-{i}"}
    col.insert_one({"_id":f"legacy-{i}","card":card,"raw_notice":r,"notice_id":r["id"],"ocid":r["ocid"],"stage":"UK6" if i==0 else "UK7","dedupe_key":f"legacy-{i}","created_at":now+timedelta(seconds=i),"published":True})
store.prepare_collection(col)
assert col.find_one({"_id":"legacy-1"})["duplicate_of"]=="legacy-0"
assert col.find_one({"_id":"legacy-0"})["stage"]=="UK7"
# Contract end caps expiry.
r={**raw,"contracts":[{"awardID":"1","period":{"endDate":(now+timedelta(days=2)).isoformat()}}]}
assert store.default_expiry(r,card,now)==store.contract_end(r,card)
with tempfile.TemporaryDirectory() as d:
    app.DB=d+"/history.db";app.init()
    with app.db() as db:
        db.execute("insert into runs(notice,ocid,raw,result,metrics,finished_at) values(?,?,?,?,?,?)",("n","o","{}",json.dumps({"cards":[card]}),json.dumps({"calls":[{"usd":0.01,"model":"one","input":100,"cached":10,"output":20},{"usd":None,"model":"two","input":30}]}),now.isoformat()))
        db.execute("insert into runs(notice,ocid,raw,result,metrics,finished_at) values(?,?,?,?,?,?)",("old","o","{}","{}",json.dumps({"usd":2.0}),(now-timedelta(days=60)).isoformat()))
    report=app.cost_dashboard(30)
    assert report["totals"]["usd"]==0.01 and report["totals"]["unpriced"]==1 and report["totals"]["calls"]==2
    assert app.cost_dashboard(0)["totals"]["usd"]==2.01
print("Lifecycle, cross-stage dedupe, conservative similarity, editing and cost report OK")
