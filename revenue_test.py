from datetime import datetime,timezone,timedelta
import mongomock
from revenue_dashboard import report
db=mongomock.MongoClient().test
now=datetime.now(timezone.utc)
for i,mode,plan,interval,amount,status,paid in [
    (1,"test","starter","month",3999,"active",True),
    (2,"test","professional","year",74999,"active",True),
    (3,"test","professional","month",6999,"past_due",False),
    (4,"live","professional","month",6999,"active",True)]:
    db.billing.insert_one({"_id":str(i),"mode":mode,"plan":plan,"interval":interval,"amount":amount,"status":status,"paid":paid,"periodEnd":now+timedelta(days=5)})
    db.billing_invoices.insert_one({"mode":mode,"currency":"gbp","status":"paid","amountPaid":amount,"paidAt":now-timedelta(days=1)})
r=report("test",30,db,now)
assert r["active"]==2 and r["mrrPence"]==10249 and r["paidPence"]==85997,r
assert report("live",30,db,now)["active"]==1
print("Revenue reporting: test/live isolation, annual normalisation, invoice totals OK")
