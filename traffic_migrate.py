"""Roll up legacy consented analytics and remove source events transactionally.
Run only after all website instances use the new aggregate-only API.
Default is a read-only check; --apply performs the migration in small transactions.
"""
import argparse
import hashlib
from datetime import datetime, timezone
from traffic_dashboard import UK, REGISTER_BITS

def register(value):
    word = int.from_bytes(hashlib.sha256(value.encode()).digest()[:4],"big")
    tail = (word << REGISTER_BITS) & 0xffffffff
    return str(word >> (32-REGISTER_BITS)), min(33-REGISTER_BITS,33-tail.bit_length())

def rollup(rows):
    days={}
    for row in rows:
        stamp=row.get("created_at")
        visitor, session=row.get("visitor_id"),row.get("session_id")
        if not isinstance(stamp,datetime) or not isinstance(visitor,str) or not isinstance(session,str):
            raise ValueError("Legacy analytics contains an invalid row; no batch was removed.")
        if stamp.tzinfo is None:
            stamp=stamp.replace(tzinfo=timezone.utc)
        day=stamp.astimezone(UK).date().isoformat()
        counts=days.setdefault(day,{"$inc":{"pageViews":0},"$max":{},"$setOnInsert":{"created_at":datetime.fromisoformat(day).replace(tzinfo=timezone.utc)}})
        counts["$inc"]["pageViews"]+=1
        fields={"visitors":register("visitor:"+visitor),"sessions":register("session:"+visitor+":"+session)}
        if row.get("page")=="/pricing":
            counts["$inc"]["pricingViews"]=counts["$inc"].get("pricingViews",0)+1
            fields.update(pricingVisitors=fields["visitors"],pricingSessions=fields["sessions"])
        for name,(index,rank) in fields.items():
            key="registers."+name+"."+index
            counts["$max"][key]=max(counts["$max"].get(key,0),rank)
    return days

def migrate(db, apply=False):
    old=db.website_traffic
    if not apply:
        return old.count_documents({})
    daily=db.website_traffic_daily
    daily.create_index("created_at",name="traffic_daily_created_at_ttl",expireAfterSeconds=365*86400)
    count=0
    with db.client.start_session() as session:
        def batch(s):
            rows=list(old.find({},{"visitor_id":1,"session_id":1,"page":1,"created_at":1},session=s).limit(500))
            if not rows:
                return 0
            for day,update in rollup(rows).items():
                daily.update_one({"_id":day},update,upsert=True,session=s)
            result=old.delete_many({"_id":{"$in":[row["_id"] for row in rows]}},session=s)
            if result.deleted_count!=len(rows):
                raise RuntimeError("Legacy analytics changed during migration")
            return result.deleted_count
        while True:
            moved=session.with_transaction(batch)
            if not moved:
                break
            count+=moved
    return count

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply",action="store_true")
    args=parser.parse_args()
    from opportunity_store import collection
    amount=migrate(collection().database,args.apply)
    print(("Migrated legacy events: " if args.apply else "Legacy events requiring migration: ")+str(amount))
