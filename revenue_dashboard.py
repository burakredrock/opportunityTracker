"""Revenue reporting from synced Stripe records, not a bank settlement ledger."""
from datetime import datetime, timezone, timedelta
from collections import Counter
from opportunity_store import collection

def report(mode="test", days=30, database=None, now=None):
    if mode not in ("test","live"): raise ValueError("Invalid billing environment")
    if days not in (0,1,7,30,90): raise ValueError("Invalid reporting period")
    database = database if database is not None else collection().database
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None: now = now.replace(tzinfo=timezone.utc)
    def aware(d):
        if not isinstance(d,datetime): return None
        return d.replace(tzinfo=timezone.utc) if d.tzinfo is None else d
    states=list(database.billing.find({"mode":mode}))
    statuses=Counter(s.get("status","not subscribed") for s in states)
    plans=Counter()
    mrr=0
    active=0
    scheduled=0
    for s in states:
        period=aware(s.get("periodEnd"))
        if s.get("status")!="active" or not s.get("paid") or not period or period <= now: continue
        if s.get("plan") not in ("starter","professional") or s.get("interval") not in ("month","year"): continue
        amount=s.get("amount")
        if not isinstance(amount,int) or amount<0: continue
        active+=1
        scheduled+=int(bool(s.get("cancelAtEnd")))
        plans[s["plan"]+"_"+s["interval"]]+=1
        mrr+=amount/(12 if s["interval"]=="year" else 1)
    query={"mode":mode,"currency":"gbp","status":"paid"}
    if days: query["paidAt"]={"$gte":now-timedelta(days=days),"$lte":now}
    paid=0
    count=0
    daily=Counter()
    for i in database.billing_invoices.find(query):
        amount=i.get("amountPaid",0)
        if not isinstance(amount,int): continue
        count+=1
        paid+=amount
        day=aware(i.get("paidAt"))
        daily[day.date().isoformat() if day else "Unknown date"]+=amount
    refreshed=[x for s in states if (x:=aware(s.get("refreshedAt")))]
    return {"mode":mode,"days":days,"active":active,"companies":len(states),"scheduledCancel":scheduled,
            "mrrPence":round(mrr),"arrPence":round(mrr*12),"paidPence":paid,"paidInvoices":count,
            "statuses":dict(statuses),"plans":dict(plans),"daily":dict(sorted(daily.items(), reverse=True)),
            "lastSync":max(refreshed).isoformat() if refreshed else None}
