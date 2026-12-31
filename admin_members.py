"""Operator-only membership view, with an independent suspension control."""
import re
from datetime import datetime, timezone
from opportunity_store import collection


def database():
    return collection().database


def stamp(value):
    return value.isoformat() if isinstance(value, datetime) else None


def list_members(query="", state="all", page=1, mode="test", db=None):
    if state not in ("all", "test_active", "suspended") or mode not in ("test", "live"):
        raise ValueError("Invalid member filter.")
    if not isinstance(query, str) or len(query)>200:
        raise ValueError("Invalid search.")
    db = db if db is not None else database()
    criteria = {}
    if state != "all":
        criteria["status"] = state
    if query.strip():
        term = re.escape(query.strip())
        criteria["$or"] = [{k:{"$regex":term,"$options":"i"}} for k in ("name","members.email","registrationNumber")]
    total = db.companies.count_documents(criteria)
    size = 25
    pages = max(1,(total+size-1)//size)
    page = min(pages,max(1,int(page)))
    rows=[]
    for c in db.companies.find(criteria,{"name":1,"website":1,"registrationNumber":1,"postcode":1,"phone":1,"plan":1,"billingInterval":1,"sector":1,"subscriptionRegionId":1,"regionChangedAt":1,"status":1,"createdAt":1,"members.email":1,"members.role":1,"members.userId":1}).sort("createdAt",-1).skip((page-1)*size).limit(size):
        b = db.billing.find_one({"_id":mode+":"+c["_id"]},{"status":1,"plan":1,"interval":1,"paid":1,"periodEnd":1,"cancelAtEnd":1,"amount":1})
        users = {u["_id"]:u for u in db.users.find({"companyId":c["_id"]},{"firstName":1,"lastName":1,"emailVerifiedAt":1,"lastLoginAt":1,"createdAt":1})}
        members=[]
        for m in c.get("members",[]):
            u=users.get(m.get("email"),{}) if m.get("userId") else {}
            members.append(dict(email=m.get("email",""),role=m.get("role","member"),name=" ".join(filter(None,[u.get("firstName"),u.get("lastName")])),verified=bool(u.get("emailVerifiedAt")),last_login=stamp(u.get("lastLoginAt")),joined=stamp(u.get("createdAt")),pending=not bool(m.get("userId"))))
        region = db.locations.find_one({"_id":c.get("subscriptionRegionId")},{"name":1}) if c.get("subscriptionRegionId") else None
        rows.append(dict(subscription_region=region.get("name") if region else None,region_changed_at=stamp(c.get("regionChangedAt")),id=c["_id"],name=c.get("name",""),website=c.get("website",""),registration=c.get("registrationNumber",""),postcode=c.get("postcode",""),phone=c.get("phone",""),plan=c.get("plan",""),interval=c.get("billingInterval",""),sector=c.get("sector"),status=c.get("status"),created=stamp(c.get("createdAt")),members=members,
            billing=dict(status=b.get("status") or "not subscribed",plan=b.get("plan"),interval=b.get("interval"),paid=bool(b.get("paid")),amount=b.get("amount"),period_end=stamp(b.get("periodEnd")),cancel_at_end=bool(b.get("cancelAtEnd"))) if b else None))
    return dict(rows=rows,total=total,page=page,pages=pages,mode=mode)


def set_member_status(company_id, state, db=None):
    if not isinstance(company_id,str) or not re.fullmatch(r"[\w-]{1,128}",company_id) or state not in ("test_active","suspended"):
        raise ValueError("Invalid membership action.")
    db = db if db is not None else database()
    result = db.companies.update_one({"_id":company_id,"status":{"$in":["test_active","suspended"]}},{"$set":{"status":state},"$inc":{"revision":1}})
    if not result.matched_count:
        raise ValueError("Company not found.")
    if state == "suspended":
        users = list(db.users.find({"companyId":company_id},{"_id":1}))
        db.sessions.delete_many({"email":{"$in":[u["_id"] for u in users]}})
    return {"status":state}
