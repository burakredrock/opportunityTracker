"""Integration test: real Next server, wire-protocol mock Mongo, no live credentials."""
import json
from html.parser import HTMLParser
import hashlib, hmac
import mongomock
from pymongo.errors import DuplicateKeyError
import os
import signal
import subprocess
import threading
import time
import urllib.request
import tempfile
import re
from urllib.parse import parse_qs, urlparse
from datetime import datetime, timezone, timedelta

from bson.int64 import Int64
from mockupdb import MockupDB
from playwright.sync_api import sync_playwright

server = MockupDB(auto_ismaster=True, max_wire_version=17)
server.run()
server.autoresponds("hello", ok=1, isWritablePrimary=True, maxWireVersion=17, minWireVersion=0)
now = datetime.now(timezone.utc)
docs = [
    {"_id": "a"*32, "published": True, "created_at": now+timedelta(seconds=1),
     "notice_id": "119484-2026",
     "contractor_contact": {"company_name": "PRIVATE COMPANY", "contact_point": {"name": "PRIVATE CONTACT", "email": "private-contact@example.invalid", "telephone": "01234 567890"}, "website": "https://private-company.example.invalid"},
     "work_location": {"cities": ["London"], "regions": [], "countries": []},
     "raw_notice": {"tender": {"title": "PRIVATE PROJECT", "description": "Private contract description. " * 100 + "END OF CONTRACT TEXT"},
                    "awards": [{"id": "1", "suppliers": [{"name": "PRIVATE COMPANY"}], "contractPeriod": {"startDate": "2027-02-01"}}],
                    "contracts": [{"awardID": "1", "period": {"startDate": "2027-03-01"}}]},
     "card": {"target": "PRIVATE COMPANY", "offer": "PRIVATE PRODUCT", "rationale": "Private rationale",
              "customer_summary": "Private customer summary",
              "sectors": ["Heating, cooling and plumbing"], "basis": "hypothesis",
              "sale": {"min_gbp": 2000, "max_gbp": 8000, "confidence": "low", "period": "one_off"}}},
    {"_id": "b"*32, "published": True, "created_at": now,
     "work_location": {"cities": ["Leeds"]}, "card": {"sectors": ["Cleaning and hygiene"],
     "sale": {"min_gbp": 15000, "max_gbp": 35000, "confidence": "high", "period": "annual"}}},
]

db = mongomock.MongoClient(tz_aware=True).opportunity_tracker
db.opportunities.insert_many(docs)
db.locations.insert_many([
    {"_id":"uk", "name":"United Kingdom","type":"country_group","ancestor_ids":[],"search_names":["united kingdom","uk"]},
    {"_id":"england","name":"England","type":"country","ancestor_ids":["uk"],"search_names":["england"]},
    {"_id":"london-region","name":"Greater London","type":"region","ancestor_ids":["uk","england"],"search_names":["greater london","london"]},
    {"_id":"yorkshire","name":"Yorkshire and the Humber","type":"region","ancestor_ids":["uk","england"],"search_names":["yorkshire"]},
    {"_id":"leeds","name":"Leeds","type":"city","ancestor_ids":["uk","england","yorkshire"],"search_names":["leeds"]},
    {"_id":"scotland", "name":"Scotland","type":"country","ancestor_ids":["uk"],"search_names":["scotland"]},
    {"_id":"camden","name":"Camden","type":"town","ancestor_ids":["uk","england","london-region"],"search_names":["camden"]},
    {"_id":"croydon","name":"Croydon","type":"town","ancestor_ids":["uk","england","london-region"],"search_names":["croydon"]},
])
bookmarks = db.saved_opportunities

def handle():
    while server.running:
        try:
            req = server.receives(timeout=1)
        except AssertionError:
            continue
        if not req:
            break
        command = req.command_name.lower()
        try:
            if command == "find":
                name = req.doc["find"]
                cursor = db[name].find(req.doc.get("filter", {}), req.doc.get("projection"))
                if req.doc.get("sort"):
                    cursor = cursor.sort(list(req.doc["sort"].items()))
                if req.doc.get("limit"):
                    cursor = cursor.limit(req.doc["limit"])
                req.reply({"ok": 1, "cursor": {"id": Int64(0), "ns": "opportunity_tracker." + name, "firstBatch": list(cursor)}})
            elif command == "insert":
                db[req.doc["insert"]].insert_many(req.doc["documents"])
                req.reply({"ok": 1, "n": len(req.doc["documents"])})
            elif command == "update":
                n = modified = 0
                for update in req.doc["updates"]:
                    result = db[req.doc["update"]].update_one(update["q"], update["u"], upsert=update.get("upsert", False))
                    n += result.matched_count + int(result.upserted_id is not None)
                    modified += result.modified_count
                req.reply({"ok": 1, "n": n, "nModified": modified})
            elif command == "delete":
                n = 0
                for deletion in req.doc["deletes"]:
                    coll = db[req.doc["delete"]]
                    result = coll.delete_one(deletion["q"]) if deletion["limit"] else coll.delete_many(deletion["q"])
                    n += result.deleted_count
                req.reply({"ok": 1, "n": n})
            else:
                req.ok()
        except DuplicateKeyError:
            req.reply({"ok":1,"n":0,"writeErrors":[{"index":0,"code":11000,"errmsg":"Duplicate key"}]})
        except Exception as exc:
            print("Mock Mongo error:", command, str(exc), flush=True)
            req.reply({"ok":0,"errmsg":str(exc),"code":8})

threading.Thread(target=handle, daemon=True).start()
base = "http://127.0.0.1:3001"
mail_dir = tempfile.TemporaryDirectory()
mail_log = os.path.join(mail_dir.name,"mail.jsonl")

def email_link(address, path="/verify-email"):
    with open(mail_log) as f:
        messages = [json.loads(line) for line in f]
    message = next(m for m in reversed(messages) if address in m["to"] and path+"?token=" in m["text"])
    return re.search(r"https?://[^\s]+", message["text"]).group(0)

def verify(api,address,password):
    raw = parse_qs(urlparse(email_link(address)).query)["token"][0]
    return api.post("/api/auth/verify",form={"token":raw,"password":password})

env = {**os.environ, "RESEND_API_KEY":"re_test_mock","RESEND_FROM_EMAIL":"Contract-Pulse <onboarding@resend.dev>", "APP_URL":base,"MOCK_RESEND_LOG":mail_log,"NODE_OPTIONS":"--require="+os.path.abspath("website/tests/mock-resend.cjs"), "MONGODB_URI": server.uri + "/?directConnection=true",
       "MONGODB_DATABASE": "opportunity_tracker"}
billing_test = os.getenv("BILLING_TEST") == "1"
stripe_file = os.path.join(mail_dir.name,"stripe.json")
if billing_test:
    with open(stripe_file,"w") as f: json.dump({"products":{},"prices":{},"sessions":{},"calls":[],"invoices":[],"subscription":None},f)
    env.update({"STRIPE_API_KEY":"sk_test_mock","STRIPE_BILLING_MODE":"test","STRIPE_WEBHOOK_SECRET":"whsec_mock","MOCK_STRIPE_STATE":stripe_file,
        "NODE_OPTIONS":env["NODE_OPTIONS"]+" --require="+os.path.abspath("website/tests/mock-stripe.cjs")})
else:
    for k in ("STRIPE_API_KEY","STRIPE_BILLING_MODE","STRIPE_WEBHOOK_SECRET"): env.pop(k,None)
p = subprocess.Popen(["npm", "run", "start", "--", "--hostname", "127.0.0.1", "--port", "3001"],
                     cwd="website", env=env, start_new_session=True)
try:
    for _ in range(60):
        try:
            with urllib.request.urlopen(base+"/api/opportunities", timeout=2) as r:
                guest = json.load(r)
            break
        except Exception:
            time.sleep(.5)
    else:
        raise AssertionError("Website failed to start. Run npm run build first.")
    assert len(guest["opportunities"]) == 2
    assert "PRIVATE" not in json.dumps(guest)
    class Markup(HTMLParser):
        def __init__(self, source):
            super().__init__()
            self.nodes=[]
            self.feed(source)
        def handle_starttag(self, tag, attrs):
            self.nodes.append((tag,dict(attrs)))
        def controls(self, name):
            return [(tag,attrs) for tag,attrs in self.nodes if tag in ("input","select") and attrs.get("name")==name]
        def links(self):
            return [attrs.get("href") for tag,attrs in self.nodes if tag=="a"]
    with sync_playwright() as pw:
        def selected_sector(html):
            select=re.search(r'<select[^>]*name="category"[^>]*>(.*?)</select>',html,re.S)
            assert select, "sector filter missing"
            option=re.search(r'<option[^>]*selected[^>]*>(.*?)</option>',select.group(1),re.S)
            return option.group(1) if option else None
        # API integration runs independently of the browser executable.
        api = pw.request.new_context(base_url=base)
        # Legal pages are public; old account-conditions URL remains valid.
        for route, heading in [("/privacy-policy", "Privacy Policy"), ("/terms-and-conditions", "Terms &amp; Conditions"), ("/cookie-policy", "Cookie Policy")]:
            legal = api.get(route)
            assert legal.ok and heading in legal.text(), route
            assert "31 December 2026" in legal.text()
            assert "support@contract-pulse.co.uk" in legal.text() and "12246683" in legal.text()
            assert 'href="/privacy-policy"' in legal.text()
        assert "/terms-and-conditions" in api.get("/account-conditions").url
        home=api.get("/").text()
        assert "Test memberships, registration and sign-in are available" not in home
        assert "complete secure checkout through Stripe" in home
        cookie_html = api.get("/cookie-policy").text()
        assert "ot_session" in cookie_html and "ot_guest_saved" in cookie_html
        pricing=api.get("/pricing?interval=year")
        assert pricing.ok and "£379.99" in pricing.text() and "£749.99" in pricing.text()
        assert "/register?plan=starter&interval=year" in Markup(pricing.text()).links()
        assert "/register?plan=professional&interval=year" in Markup(pricing.text()).links()
        assert "/pricing" in api.get("/register").url
        form_html = api.get("/register?plan=starter&interval=year").text()
        form=Markup(form_html)
        assert form.controls("plan")==[("input",{"type":"hidden","name":"plan","value":"starter"})],form.controls("plan")
        assert form.controls("interval")==[("input",{"type":"hidden","name":"interval","value":"year"})],form.controls("interval")
        assert "£379.99" in form_html and len(form.controls("sector"))==1
        pro_form=api.get("/register?plan=professional&interval=month").text()
        assert "£69.99" in pro_form and len(Markup(pro_form).controls("sector"))==1

        assert 'name="termsVersion"' in form_html and 'href="/terms-and-conditions"' in form_html
        payload = {"plan":"starter","subscriptionRegionId":"london-region","sector":"Heating, cooling and plumbing","companyName":"API test company","firstName":"API","lastName":"Admin","email":"api-admin@example.invalid","password":"api-password-only","terms":"yes","termsVersion":"2026-12-31-region-v1"}
        if billing_test:
            assert "/verify-email" in api.post("/api/auth/register",form={**payload,"interval":"year"}).url
            verified=verify(api,payload["email"],payload["password"])
            assert "tab=subscription" in verified.url
            def assert_order(r, plan, interval, amount):
                assert r.ok and "Complete your membership" in r.text() and amount in r.text()
                markup=Markup(r.text())
                assert markup.controls("plan")==[("input",{"type":"hidden","name":"plan","value":plan})]
                assert markup.controls("interval")==[("input",{"type":"hidden","name":"interval","value":interval})]
                assert not markup.controls("sector")
                assert not any(t=="input" and a.get("type")=="radio" for t,a in markup.nodes)
                assert sum(t=="form" and a.get("action")=="/api/billing/checkout" for t,a in markup.nodes)==1
            assert_order(verified,"starter","year","£379.99")
            # A user can intentionally change and return to the summary without re-registering.
            changed=api.post("/api/auth/account",form={"action":"billing_selection","plan":"professional","interval":"month"})
            assert_order(changed,"professional","month","£69.99")
            assert_order(api.get("/dashboard?tab=subscription&checkout=canceled"),"professional","month","£69.99")
            stale=api.post("/api/billing/checkout",form={"plan":"starter","interval":"year"})
            assert "error=" in stale.url
            assert not db.billing.find_one({})
            changed=api.post("/api/auth/account",form={"action":"billing_selection","plan":"starter","interval":"year","subscriptionRegionId":"london-region"})
            assert_order(changed,"starter","year","£379.99")
            assert "Change membership" in api.get("/dashboard?tab=subscription&change=1").text()

            def visible(): return [bool(n.get("member")) for n in api.get("/api/opportunities").json()["opportunities"]]
            def stripe_read():
                with open(stripe_file) as f: return json.load(f)
            def stripe_write(s):
                with open(stripe_file,"w") as f: json.dump(s,f)
            def event(kind, id="evt_mock"):
                body=json.dumps({"id":id,"livemode":False,"type":kind,"data":{"object":{"customer":"cus_mock"}}},separators=(",",":"))
                t=int(time.time()); sig=hmac.new(b"whsec_mock",f"{t}.{body}".encode(),hashlib.sha256).hexdigest()
                return api.post("/api/billing/webhook",data=body,headers={"Content-Type":"application/json","Stripe-Signature":f"t={t},v1={sig}"})
            assert visible()==[]
            assert api.get("/api/opportunities/export").status==403
            assert "error=" in api.post("/api/auth/account",form={"action":"plan","plan":"professional"}).url
            assert api.post("/api/billing/webhook",data="{}").status==400
            assert pw.request.new_context(base_url=base).post("/api/billing/checkout",form={"plan":"starter","interval":"year"}).status==403
            checkout=api.post("/api/billing/checkout",form={"plan":"starter","interval":"year"},max_redirects=0)
            assert checkout.status==303 and checkout.headers["location"].startswith("https://checkout.stripe.com/"),checkout.headers
            again=api.post("/api/billing/checkout",form={"plan":"starter","interval":"year"},max_redirects=0)
            assert again.headers["location"]==checkout.headers["location"]
            s=stripe_read()
            assert len(s["sessions"])==1
            session=next(iter(s["sessions"].values()))
            assert s["prices"][session["price"]]["unit_amount"]==37999
            assert session["automatic_tax"]["enabled"] is False
            # A prior open session with different tax settings must not be reused.
            session["automatic_tax"]["enabled"]=True;stripe_write(s)
            replaced=api.post("/api/billing/checkout",form={"plan":"starter","interval":"year"},max_redirects=0)
            assert replaced.status==303 and replaced.headers["location"]!=checkout.headers["location"]
            s=stripe_read();assert s["sessions"][session["id"]]["status"]=="expired"
            session=next(x for x in s["sessions"].values() if x["status"]=="open")
            assert session["automatic_tax"]["enabled"] is False
            assert visible()==[]
            session["status"]="complete";session["subscription"]="sub_mock"
            invoice={"id":"in_mock","customer":"cus_mock","livemode":False,"currency":"gbp","status":"paid","amount_paid":37999,"amount_due":37999,"number":"TEST-1","created":int(time.time()),"status_transitions":{"paid_at":int(time.time())},"hosted_invoice_url":"https://invoice.stripe.com/i/mock","invoice_pdf":"https://pay.stripe.com/invoice/mock/pdf"}
            s["subscription"]={"id":"sub_mock","customer":"cus_mock","livemode":False,"status":"active","latest_invoice":invoice,"cancel_at_period_end":False,"items":{"data":[{"quantity":1,"price":s["prices"][session["price"]],"current_period_end":int(time.time())+86400}]}}
            s["invoices"]=[invoice];stripe_write(s)
            assert event("checkout.session.completed").ok
            assert visible()==[True]
            assert db.billing_invoices.count_documents({})==1
            assert event("checkout.session.completed").ok
            assert db.billing_invoices.count_documents({})==1
            paid_page=api.get("/dashboard?tab=subscription").text()
            assert "TEST-1" in paid_page and "Manage billing" in paid_page and "Continue to secure payment" not in paid_page
            assert "Cancel membership" in paid_page
            cancel=api.post("/api/billing/portal",form={"action":"cancel"},max_redirects=0)
            assert cancel.headers["location"].startswith("https://billing.stripe.com/")
            cancel_call=[c for c in stripe_read()["calls"] if c["path"]=="billing_portal/sessions"][-1]
            assert cancel_call["params"]["flow_data[type]"]=="subscription_cancel"
            assert cancel_call["params"]["flow_data[subscription_cancel][subscription]"]=="sub_mock"
            assert stripe_read()["subscription"]["status"]=="active"
            # Owner-granted test access is not an actual Stripe subscription.
            company_id=db.users.find_one({"_id":payload["email"]})["companyId"]
            billing_id="test:"+company_id
            db.billing.update_one({"_id":billing_id},{"$set":{"subscriptionId":"manual-test-access:"+company_id,"manualTestAccess":True}})
            test_page=api.get("/dashboard?tab=subscription").text()
            assert "Temporary test access" in test_page and 'name="action" value="cancel"' not in test_page
            assert "error=" in api.post("/api/billing/portal",form={"action":"cancel"}).url
            db.billing.update_one({"_id":billing_id},{"$set":{"subscriptionId":"sub_mock"},"$unset":{"manualTestAccess":""}})
            assert "error=" in api.post("/api/auth/account",form={"action":"billing_selection","plan":"professional","interval":"month"}).url

            portal=api.post("/api/billing/portal",max_redirects=0)
            assert portal.headers["location"].startswith("https://billing.stripe.com/"),portal.headers
            s=stripe_read();assert len(s["prices"])==4
            assert sorted(p["unit_amount"] for p in s["prices"].values())==[3999,6999,37999,74999]
            s["subscription"]["items"]["data"][0]["price"]=s["prices"]["price_ot_professional_month_6999"]
            stripe_write(s);assert event("customer.subscription.updated","evt_upgrade").ok
            assert visible()==[True,True] and api.get("/api/opportunities/export").ok
            # Team seat entitlement follows the paid plan, not the signup choice.
            assert "emailSent=1" in api.post("/api/auth/account",form={"action":"invite","email":"billing-team@example.invalid"}).url
            team=pw.request.new_context(base_url=base)
            team_token=parse_qs(urlparse(email_link("billing-team@example.invalid","/join")).query)["token"][0]
            assert "/verify-email" in team.post("/api/auth/join",form={"token":team_token,"firstName":"Bill","lastName":"Team","password":"team-password-123","terms":"yes","termsVersion":"2026-12-31-region-v1"}).url
            team_verified=verify(team,"billing-team@example.invalid","team-password-123")
            assert "/dashboard" in team_verified.url and "tab=subscription" not in team_verified.url

            assert team.get("/api/opportunities/export").ok
            assert team.post("/api/billing/portal").status==403
            s=stripe_read();s["subscription"]["items"]["data"][0]["price"]=s["prices"]["price_ot_starter_month_3999"];stripe_write(s)
            assert event("customer.subscription.updated","evt_downgrade").ok
            assert visible()==[True]
            assert [bool(n.get("member")) for n in team.get("/api/opportunities").json()["opportunities"]]==[]
            assert team.get("/api/opportunities/export").status==403
            s=stripe_read();s["subscription"]["items"]["data"][0]["price"]=s["prices"]["price_ot_professional_month_6999"];stripe_write(s)
            assert event("customer.subscription.updated","evt_reupgrade").ok
            s=stripe_read();s["subscription"]["status"]="past_due";stripe_write(s)
            assert event("invoice.payment_failed","evt_failed").ok
            assert visible()==[] and api.get("/api/opportunities/export").status==403
            s=stripe_read();s["subscription"]["status"]="active";s["subscription"]["cancel_at_period_end"]=True;stripe_write(s)
            assert event("customer.subscription.updated","evt_cancel_later").ok
            assert visible()==[True,True]
            assert 'name="action" value="cancel"' not in api.get("/dashboard?tab=subscription").text()
            s=stripe_read();s["subscription"]["status"]="canceled";stripe_write(s)
            assert event("customer.subscription.deleted","evt_cancel").ok
            assert visible()==[]
            print("Stripe mocked integration: signup/paywall, exact annual amount, idempotent checkout, signed replay, invoice history, portal, upgrade, payment failure, cancel OK",flush=True)
            raise SystemExit(0)
        for invalid in [{"terms":"no"}, {"termsVersion":"old"}, {"subscriptionRegionId":""}, {"subscriptionRegionId":"uk"}, {"subscriptionRegionId":"camden"}]:
            rejected = api.post("/api/auth/register", form={**payload, **invalid})
            assert "error=" in rejected.url and not db.users.find_one({"_id":payload["email"]})
        r = api.post("/api/auth/register", form=payload)
        accepted = db.users.find_one({"_id":payload["email"]})
        assert accepted["termsVersion"] == "2026-12-31-region-v1" and accepted["termsAcceptedAt"]
        assert "/verify-email?status=sent" in r.url, r.url
        assert "PRIVATE" not in json.dumps(api.get("/api/opportunities").json())
        assert api.get("/api/opportunities/export").status == 403
        raw = parse_qs(urlparse(email_link(payload["email"])).query)["token"][0]
        assert db.users.find_one({"_id":payload["email"]})["verificationHash"] != raw
        assert api.post("/api/auth/verify",form={"token":raw,"password":"wrong"}).url.find("error=")>=0
        assert api.post("/api/auth/login",form={"email":payload["email"],"password":payload["password"]}).url.endswith("status=cooldown")
        db.users.update_one({"_id":payload["email"]},{"$set":{"verificationExpiresAt":now-timedelta(hours=1),"verificationSentAt":now-timedelta(minutes=2),"verificationAttemptAt":now-timedelta(minutes=2)}})
        assert api.post("/api/auth/verify",form={"token":raw,"password":payload["password"]}).url.find("error=")>=0
        assert api.post("/api/auth/login",form={"email":payload["email"],"password":payload["password"]}).url.endswith("status=sent")
        assert raw != parse_qs(urlparse(email_link(payload["email"])).query)["token"][0]
        assert "/dashboard" in verify(api,payload["email"],payload["password"]).url
        assert db.users.find_one({"_id":payload["email"]}).get("emailVerifiedAt")
        assert api.post("/api/auth/verify",form={"token":raw,"password":payload["password"]}).url.find("error=")>=0
        assert db.users.find_one({"_id":payload["email"]})["passwordHash"] != payload["password"]
        data = api.get("/api/opportunities").json()
        assert [bool(n.get("member")) for n in data["opportunities"]] == [True]
        assert selected_sector(api.get("/opportunities").text())==payload["sector"]
        assert selected_sector(api.get("/dashboard?tab=opportunities").text())==payload["sector"]
        assert selected_sector(api.get("/opportunities?category=all").text())=="All sectors"
        assert selected_sector(api.get("/opportunities?category=Cleaning%20and%20hygiene").text())=="Cleaning and hygiene"
        home_links=Markup(api.get("/").text()).links()
        assert "/opportunities/"+"a"*32 in home_links and "/opportunities/"+"b"*32 not in home_links
        assert api.get("/api/opportunities/export").status == 403
        r = api.post("/api/auth/account",form={"action":"plan","plan":"starter","subscriptionRegionId":"yorkshire"})
        assert "error=" in r.url, r.url
        pricing = api.get("/pricing").text()
        assert "Current plan" in pricing and "Switch to Professional" in pricing
        profile = api.post("/api/auth/account",form={"action":"profile","companyName":"API test company","website":"www.abcd.com","orderSize":"Under £10k"})
        assert "success=1" in profile.url and "https://www.abcd.com/" in profile.text()
        assert "Supplier sector" in profile.text()
        for removed in ("Manage your sector","Save preferences","Minimum preferred sale","Maximum preferred sale"):
            assert removed not in profile.text()
        changed_profile = api.post("/api/auth/account",form={"action":"profile","companyName":"API test company","sector":"Cleaning and hygiene"})
        assert "success=1" in changed_profile.url
        company_id=db.users.find_one({"_id":payload["email"]})["companyId"]
        assert db.companies.find_one({"_id":company_id})["subscriptionRegionId"]=="london-region"
        locked_region=api.post("/api/auth/account",form={"action":"region","subscriptionRegionId":"yorkshire"})
        assert "error=" in locked_region.url and "30 days" in locked_region.text()
        assert api.post("/api/saved",form={"id":"a"*32,"operation":"save"},headers={"Accept":"application/json"}).json()["saved"]
        db.companies.update_one({"_id":company_id},{"$set":{"regionChangedAt":now-timedelta(days=31)}})
        assert "success=1" in api.post("/api/auth/account",form={"action":"region","subscriptionRegionId":"yorkshire"}).url
        assert [x["id"] for x in api.get("/api/opportunities").json()["opportunities"]]==["b"*32]
        assert "PRIVATE COMPANY" not in api.get("/opportunities/"+"a"*32).text()
        assert db.saved_opportunities.count_documents({"opportunity_id":"a"*32})==1
        db.companies.update_one({"_id":company_id},{"$set":{"subscriptionRegionId":"london-region","regionChangedAt":now}})
        assert api.post("/api/saved",form={"id":"a"*32,"operation":"remove"},headers={"Accept":"application/json"}).json()["saved"] is False
        db.companies.update_one({"_id":company_id},{"$unset":{"subscriptionRegionId":"","regionChangedAt":""}})
        assert api.get("/api/opportunities").json()["opportunities"]==[]
        assert "tab=profile" in api.get("/dashboard").url
        assert "success=1" in api.post("/api/auth/account",form={"action":"region","subscriptionRegionId":"london-region"}).url
        assert "API test company" in api.get("/dashboard?tab=profile").text()
        assert "Manage your sector" not in api.get("/dashboard?tab=subscription").text()
        assert "Personal information" not in api.get("/dashboard?tab=settings").text()
        assert [n["id"] for n in api.get("/api/opportunities").json()["opportunities"]]==["a"*32]
        assert api.post("/api/saved",form={"id":"b"*32,"operation":"save"},headers={"Accept":"application/json"}).status == 400
        assert api.post("/api/saved",form={"id":"a"*32,"operation":"save"},headers={"Accept":"application/json"}).json()["saved"] is True
        assert api.post("/api/saved",form={"id":"a"*32,"operation":"remove"},headers={"Accept":"application/json"}).json()["saved"] is False
        # Geography, not primary sector, controls all access paths.
        extra=[{**docs[1],"_id":c*32,"work_location":loc} for c,loc in [
            ("c",{"countries":["Scotland"]}),("d",{"countries":["United Kingdom"]}),
            ("e",{"cities":["London","Leeds"]}),("f",{}),
            ("9",{"cities":["London"]})]]
        db.opportunities.insert_many(extra)
        guest_check=pw.request.new_context(base_url=base)
        assert {n["id"] for n in guest_check.get("/api/opportunities").json()["opportunities"]}=={c*32 for c in "abdef9"}
        assert {n["id"] for n in api.get("/api/opportunities").json()["opportunities"]}=={c*32 for c in "adef9"}
        assert api.post("/api/saved",form={"id":"c"*32,"operation":"save"},headers={"Accept":"application/json"}).status==400
        assert "Opportunity unavailable" in api.get("/opportunities/"+"c"*32).text()
        guest_check.dispose()
        db.opportunities.delete_many({"_id":{"$in":[x["_id"] for x in extra]}})
        changed = api.post("/api/auth/account",form={"action":"plan","plan":"professional","interval":"month","returnTo":"pricing"})
        assert "/pricing?" in changed.url and "success=1" in changed.url
        assert api.get("/api/opportunities/export").status == 200
        r = api.post("/api/auth/account",form={"action":"invite","email":"api-team@example.invalid"},max_redirects=0)
        assert "emailSent=1" in r.headers["location"]
        invite = parse_qs(urlparse(email_link("api-team@example.invalid","/join")).query)["token"][0]
        invitee = pw.request.new_context(base_url=base)
        r = invitee.post("/api/auth/join",form={"token":invite,"firstName":"API","lastName":"Member","password":"api-team-password","terms":"yes","termsVersion":"2026-12-31-region-v1"})
        assert "/verify-email" in r.url, r.url
        assert invitee.get("/api/opportunities/export").status == 403
        assert "/dashboard" in verify(invitee,"api-team@example.invalid","api-team-password").url
        assert invitee.get("/api/opportunities/export").status == 200
        assert "/dashboard" in invitee.get("/pricing").url
        assert "/pricing" not in Markup(invitee.get("/dashboard").text()).links()
        assert "/dashboard?tab=subscription" not in Markup(invitee.get("/dashboard").text()).links()
        r = invitee.post("/api/auth/account",form={"action":"plan","plan":"starter","subscriptionRegionId":"yorkshire"},max_redirects=0)
        assert "error=" in r.headers["location"] and invitee.get("/api/opportunities/export").ok
        api.post("/api/auth/account",form={"action":"invite","email":"api-third@example.invalid"})
        r = api.post("/api/auth/account",form={"action":"invite","email":"api-fourth@example.invalid"})
        assert "error=" in r.url, r.url
        api.post("/api/auth/account",form={"action":"remove","email":"api-team@example.invalid"})
        assert invitee.get("/api/opportunities/export").status == 403
        # Recovery: neutral response for unknown addresses, hashed single-use link,
        # expiry and session invalidation after changing password.
        resetter = pw.request.new_context(base_url=base)
        assert resetter.post("/api/auth/forgot-password",form={"email":"not-found@example.invalid"}).url.endswith("sent=1")
        assert resetter.post("/api/auth/forgot-password",form={"email":payload["email"]}).url.endswith("sent=1")
        reset_raw=parse_qs(urlparse(email_link(payload["email"],"/reset-password")).query)["token"][0]
        assert db.users.find_one({"_id":payload["email"]})["resetHash"] != reset_raw
        reset_form={"token":reset_raw,"password":"new-long-password","confirmPassword":"wrong"}
        assert "error=" in resetter.post("/api/auth/reset-password",form=reset_form).url
        reset_form["confirmPassword"]="new-long-password"
        assert "notice=password" in resetter.post("/api/auth/reset-password",form=reset_form).url
        assert api.get("/api/opportunities/export").status==403
        assert "error=" in resetter.post("/api/auth/reset-password",form=reset_form).url
        assert "error=" in api.post("/api/auth/login",form={"email":payload["email"],"password":payload["password"]}).url
        assert "/dashboard" in api.post("/api/auth/login",form={"email":payload["email"],"password":"new-long-password"}).url
        resetter.dispose()
        db.opportunities.update_one({"_id":"a"*32},{"$set":{"published":True,"expires_at":now-timedelta(seconds=1)}})
        assert len(api.get("/api/opportunities").json()["opportunities"])==1
        assert "PRIVATE COMPANY" not in api.get("/api/opportunities/export").text()
        db.opportunities.update_one({"_id":"a"*32},{"$unset":{"expires_at":""}})
        api.post("/api/auth/logout")
        assert api.get("/api/opportunities/export").status == 403
        # Initial team invitations must wait until the company admin verifies.
        pro = pw.request.new_context(base_url=base)
        pro_payload={**payload,"plan":"professional","email":"pro-admin@example.invalid","invite1":"initial-team@example.invalid","preferredMinGbp":"2000","preferredMaxGbp":"5000"}
        assert "error=" in pro.post("/api/auth/register",form={**pro_payload,"sector":""}).url
        assert "/verify-email" in pro.post("/api/auth/register",form=pro_payload).url
        with open(mail_log) as f:
            assert "initial-team@example.invalid" not in f.read()
        assert "emailSent=1" in verify(pro,pro_payload["email"],pro_payload["password"]).url
        assert "/join?token=" in email_link("initial-team@example.invalid","/join")
        account_user=db.users.find_one({"_id":pro_payload["email"]})
        company=db.companies.find_one({"_id":account_user["companyId"]})
        assert company["sector"]==payload["sector"] and company["preferredMinGbp"]==2000 and company["preferredMaxGbp"]==5000
        assert account_user.get("lastLoginAt")
        assert 'Recommended for you' in pro.get("/opportunities").text()
        assert selected_sector(pro.get("/opportunities").text())==payload["sector"]
        assert "success=1" in pro.post("/api/auth/account",form={"action":"profile","companyName":"API test company","sector":payload["sector"],"serviceAreaIds":"london-region"}).url
        for route in ("/opportunities","/dashboard?tab=opportunities"):
            html=pro.get(route).text()
            assert selected_sector(html)==payload["sector"]
            assert any(attrs.get("value")=="london-region" for _,attrs in Markup(html).controls("location"))
        html=pro.get("/opportunities?category=all&location=yorkshire").text()
        assert selected_sector(html)=="All sectors"
        assert any(attrs.get("value")=="yorkshire" for _,attrs in Markup(html).controls("location"))
        assert any(attrs.get("value")=="all" for _,attrs in Markup(pro.get("/opportunities?category=all&location=all").text()).controls("location"))
        assert "success=1" in pro.post("/api/auth/account",form={"action":"preferences","sector":"Cleaning and hygiene","preferredMinGbp":"10000","preferredMaxGbp":"35000"}).url
        assert db.companies.find_one({"_id":company["_id"]})["sector"]=="Cleaning and hygiene"
        assert "success=1" in pro.post("/api/auth/account",form={"action":"profile","companyName":"Updated professional company","sector":payload["sector"]}).url
        saved_company=db.companies.find_one({"_id":company["_id"]})
        assert saved_company["sector"]==payload["sector"] and saved_company["name"]=="Updated professional company"
        assert saved_company["preferredMinGbp"]==10000 and saved_company["preferredMaxGbp"]==35000
        from admin_members import set_member_status
        set_member_status(company["_id"],"suspended",db)
        assert pro.get("/api/opportunities/export").status==403
        assert "error=" in pro.post("/api/auth/login",form={"email":pro_payload["email"],"password":pro_payload["password"]}).url
        set_member_status(company["_id"],"test_active",db)
        assert "/dashboard" in pro.post("/api/auth/login",form={"email":pro_payload["email"],"password":pro_payload["password"]}).url
        assert pro.get("/api/opportunities/export").status==200
        pro.dispose()
        failure = pw.request.new_context(base_url=base)
        fail_payload={**payload,"email":"retry-admin@example.invalid"}
        failed = failure.post("/api/auth/register",form=fail_payload)
        assert "status=failed" in failed.url
        assert "Resend verification email" in failed.text()
        assert "The link is valid for 24 hours" not in failed.text()
        assert "check your spam" not in failed.text()
        assert failure.get("/api/opportunities/export").status == 403
        failed_user = db.users.find_one({"_id":fail_payload["email"]})
        assert failed_user["verificationDelivery"] == "failed"
        assert "verificationHash" not in failed_user and "verificationSentAt" not in failed_user
        credentials = {"email":fail_payload["email"],"password":fail_payload["password"],"intent":"verification"}
        immediate = failure.post("/api/auth/login",form=credentials)
        assert "status=failed_cooldown" in immediate.url
        assert "The link is valid for 24 hours" not in immediate.text()
        assert "Resend verification email" in immediate.text()
        db.users.update_one({"_id":fail_payload["email"]},{"$set":{"verificationAttemptAt":now-timedelta(minutes=2)}})
        retried = failure.post("/api/auth/login",form=credentials)
        assert "status=sent" in retried.url, retried.url
        assert "The link is valid for 24 hours" in retried.text()
        assert db.users.find_one({"_id":fail_payload["email"]})["verificationDelivery"] == "sent"
        assert "/dashboard" in verify(failure,fail_payload["email"],fail_payload["password"]).url
        assert db.users.find_one({"_id":fail_payload["email"]})["emailVerifiedAt"]
        assert db.users.count_documents({"_id":fail_payload["email"]}) == 1
        failure.dispose()
        api.dispose()
        invitee.dispose()
        print("Membership HTTP integration: register, Starter scope, cooldown, upgrade, CSV, one-time invite, seat limit, role enforcement, removal, logout OK",flush=True)
        if os.getenv("API_ONLY") == "1":
            raise SystemExit(0)
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--no-sandbox", "--disable-gpu"])
        ctx = browser.new_context(java_script_enabled=False)
        page = ctx.new_page()
        page.goto(base+"/opportunities")
        assert page.locator("article.notice-card").count() == 2
        assert "London" in page.inner_text("body")
        assert "PRIVATE" not in page.content()
        page.goto(base+"/opportunities/"+"a"*32)
        assert page.get_by_role("heading",name="Why this is a sales opportunity").is_visible()
        assert page.get_by_text("Private customer summary",exact=True).is_visible()
        assert page.get_by_role("heading",name="Contract details").is_visible()
        assert page.locator(".detail-section").filter(has=page.get_by_role("heading",name="Contract details")).get_by_text("Members only",exact=True).is_visible()
        assert "£2,000 – £8,000" in page.inner_text("body")
        assert "PRIVATE COMPANY" not in page.content() and "PRIVATE PROJECT" not in page.content()
        assert "END OF CONTRACT TEXT" not in page.content() and "private-contact@example.invalid" not in page.content()
        db.opportunities.update_one({"_id":"a"*32},{"$set":{"card.customer_summary":"PRIVATE COMPANY is the contractor."}})
        page.reload()
        assert "PRIVATE COMPANY" not in page.content()
        assert "Sales opportunity summary is not available yet." in page.inner_text("body")
        db.opportunities.update_one({"_id":"a"*32},{"$set":{"card.customer_summary":"Private customer summary"}})
        page.goto(base+"/opportunities")
        # Guest bookmarks also work before browser JavaScript starts.
        page.locator("article.notice-card").first.get_by_role("button", name="Save opportunity").click()
        assert page.locator("article.notice-card").first.get_by_role("button", name="Remove saved opportunity").is_visible()
        page.goto(base+"/dashboard?tab=saved")
        assert page.locator("article.notice-card").count() == 1
        page.locator("article.notice-card").first.get_by_role("button", name="Remove saved opportunity").click()
        assert page.locator("article.notice-card").count() == 0
        page.goto(base+"/opportunities?location=london-region")
        assert page.locator("article.notice-card").count() == 1
        assert "London" in page.locator("article.notice-card").inner_text()
        page.get_by_role("link", name="Reset").click()
        page.get_by_label("Search opportunities").fill("cleaning")
        page.get_by_label("Estimated sale (GBP)").select_option("10000:50000")
        page.get_by_role("button", name="Apply filters").click()
        assert page.locator("article.notice-card").count() == 1
        assert "Leeds" in page.locator("article.notice-card").inner_text()
        page.goto(base+"/login")
        page.get_by_label("Work email").fill("demo@example.invalid")
        page.get_by_label("Password", exact=True).fill("wrong-password")
        page.get_by_role("button", name="Sign in").click()
        assert "error=" in page.url, page.url
        page.goto(base+"/register?plan=starter")
        page.get_by_label("Company name").fill("Test Company")
        page.get_by_label("First name").fill("Test")
        page.get_by_label("Last name").fill("Admin")
        page.get_by_label("Work email").fill("demo@example.invalid")
        page.get_by_label("Password", exact=True).fill("test-password-only")
        page.locator("select[name=subscriptionRegionId]").select_option("london-region")
        page.locator("select[name=sector]").select_option("Heating, cooling and plumbing")
        page.locator('input[name="terms"]').check()
        page.get_by_role("button", name="Create account").click()
        assert "/verify-email" in page.url, page.url
        page.goto(email_link("demo@example.invalid"))
        page.get_by_label("Password",exact=True).fill("test-password-only")
        page.get_by_role("button",name="Verify and continue").click()
        assert "/dashboard" in page.url, page.url
        assert "Test Company" in page.inner_text("body")
        assert "PRIVATE COMPANY" in page.inner_text("body")
        assert "Price confidence" not in page.inner_text("body")
        assert ctx.request.get(base+"/api/opportunities/export").status == 403
        assert len(ctx.request.get(base+"/api/opportunities").json()["opportunities"]) == 1
        member_data = ctx.request.get(base+"/api/opportunities").json()
        assert member_data["opportunities"][0]["member"]["contractor"] == "PRIVATE COMPANY"
        assert member_data["opportunities"][0]["member"]["contact"]["email"] == "private-contact@example.invalid"
        page.goto(base+"/")
        assert page.locator(".category-card").count() == 1 and page.locator("a.category-card").count() == 0
        page.goto(base+"/dashboard?tab=profile")
        assert page.get_by_role("button",name="Save company profile").count()==1
        assert page.get_by_role("button",name="Save preferences").count()==0
        assert page.get_by_label("Supplier sector",exact=True).is_visible()
        assert page.locator("input[name=preferredMinGbp], input[name=preferredMaxGbp]").count()==0
        page.get_by_label("Website").fill("www.abcd.com")
        page.get_by_label("Preferred order size").select_option("Under £10k")
        page.get_by_role("button",name="Save company profile").click()
        assert "success=1" in page.url
        page.goto(base+"/opportunities")
        assert page.get_by_label("Estimated sale (GBP)").input_value() == "0:10000"
        assert page.locator("article.notice-card").count() == 1
        assert page.get_by_label("Supplier sector").input_value()=="Heating, cooling and plumbing"
        page.get_by_label("Supplier sector").select_option("Cleaning and hygiene")
        page.get_by_role("button",name="Apply filters").click()
        assert page.locator("article.notice-card").count()==0
        page.get_by_role("link",name="Reset").click()
        assert page.get_by_label("Supplier sector").input_value()=="all"
        assert page.locator("article.notice-card").count()==1
        assert "Price confidence" not in page.inner_text("body")
        assert all("confidence" not in n for n in member_data["opportunities"])
        page.locator("article.notice-card").first.get_by_role("button", name="Save opportunity").click()
        assert bookmarks.count_documents({}) == 1
        list_url = page.url
        first_card = page.locator("article.notice-card").first
        assert first_card.locator(".notice-title").get_attribute("target") == "_blank"
        with page.expect_popup() as opened:
            first_card.get_by_role("link", name="View opportunity").click()
        detail = opened.value
        detail.wait_for_load_state()
        assert page.url == list_url
        assert detail.url.endswith("/opportunities/"+"a"*32)
        detail.close()
        page.goto(base+"/opportunities/"+"a"*32)
        assert "PRIVATE PROJECT" in page.inner_text("body")
        assert "private-contact@example.invalid" in page.inner_text("body")
        assert page.get_by_text("Winning company", exact=True).is_visible()
        assert page.get_by_role("heading", name="Work location").is_visible()
        assert page.get_by_role("heading", name="Work start date").is_visible()
        assert page.get_by_text("1 Mar 2027", exact=True).is_visible()
        assert page.get_by_role("heading", name="Why this is a sales opportunity").is_visible()
        assert "Private customer summary" in page.inner_text("body")
        assert "noticeUrl" not in member_data["opportunities"][0]["member"]
        assert not page.get_by_role("link", name="Original notice").count()
        page.set_viewport_size({"width": 1440, "height": 1000})
        overview = page.locator(".detail-overview").bounding_box()
        contact = page.locator(".detail-contact").bounding_box()
        summary = page.locator(".detail-summary").bounding_box()
        contract = page.locator(".detail-contract").bounding_box()
        assert abs(overview["y"] - contact["y"]) < 2
        assert abs(overview["height"] - contact["height"]) < 2
        start_card = page.locator(".detail-start").bounding_box()
        assert abs(start_card["y"] - contract["y"]) < 2
        assert abs(summary["y"] + summary["height"] - contract["y"] - contract["height"]) < 2
        assert abs(summary["x"] - overview["x"]) < 2
        assert abs(contract["x"] - contact["x"]) < 2
        assert abs(summary["width"] - overview["width"]) < 2
        assert abs(contract["width"] - contact["width"]) < 2
        copy = page.locator(".detail-contract-copy")
        assert copy.evaluate("el => el.scrollHeight > el.clientHeight")
        toggle = page.locator(".detail-contract-toggle summary")
        toggle.click()
        assert page.locator(".detail-contract-toggle").get_attribute("open") is not None
        assert page.locator(".detail-contract").bounding_box()["height"] > contract["height"]
        assert copy.evaluate("el => el.scrollHeight <= el.clientHeight + 1")
        toggle.click()
        assert page.locator(".detail-contract-toggle").get_attribute("open") is None
        assert abs(page.locator(".detail-contract").bounding_box()["height"] - contract["height"]) < 2
        for hidden in ("Price confidence", "Supplier sectors", "About this opportunity", "Acceptance rationale", "Private rationale"):
            assert hidden not in page.inner_text("body")
        assert page.get_by_role("link", name="Company website").get_attribute("href") == "https://private-company.example.invalid/"
        assert page.get_by_role("button", name="Remove saved opportunity").is_visible()
        page.get_by_role("button", name="Remove saved opportunity").click()
        assert bookmarks.count_documents({}) == 0
        page.get_by_role("button", name="Save opportunity").click()
        assert bookmarks.count_documents({}) == 1
        page.goto(base+"/dashboard?tab=saved")
        assert page.locator("article.notice-card").count() == 1
        # Hydrated save updates the current document, not a navigation.
        js = browser.new_context(storage_state=ctx.storage_state())
        js_page = js.new_page()
        js_page.goto(base+"/opportunities")
        js_page.wait_for_load_state("networkidle")
        js_page.evaluate("window.__saveTestMarker = true")
        js_page.locator("article.notice-card").first.get_by_role("button",name="Remove saved opportunity").click()
        js_page.locator("article.notice-card").first.get_by_role("button",name="Save opportunity").wait_for()
        assert js_page.evaluate("window.__saveTestMarker === true")
        js_page.locator("article.notice-card").first.get_by_role("button",name="Save opportunity").click()
        js_page.locator("article.notice-card").first.get_by_role("button",name="Remove saved opportunity").wait_for()
        assert js_page.evaluate("window.__saveTestMarker === true")
        js_page.goto(base+"/dashboard?tab=profile")
        js_page.get_by_label("Service areas").click()
        region=js_page.get_by_role("checkbox",name="Greater London",exact=True)
        region.wait_for()
        assert not js_page.get_by_role("checkbox",name="England",exact=True).count()
        assert not js_page.get_by_role("checkbox",name="Camden",exact=True).count()
        region.check()
        assert js_page.locator("input[name=serviceAreaIds]").input_value()=="london-region"
        js_page.get_by_role("button",name="Close location list").click()
        js_page.get_by_role("button",name="Save company profile").click()
        assert "success=1" in js_page.url
        js_page.goto(base+"/opportunities")
        assert js_page.get_by_label("Work location").input_value()=="Greater London"
        assert js_page.locator("article.notice-card").count() == 1
        js_page.goto(base+"/dashboard?tab=opportunities")
        assert js_page.get_by_label("Work location").input_value()=="Greater London"
        js_page.goto(base+"/dashboard")
        assert "Latest opportunities" in js_page.inner_text("body")
        js.close()
        # A new browser logged in to the same test account sees the saved record.
        other = browser.new_context(java_script_enabled=False)
        other_page = other.new_page()
        other_page.goto(base+"/login")
        other_page.get_by_label("Work email").fill("demo@example.invalid")
        other_page.get_by_label("Password", exact=True).fill("test-password-only")
        other_page.get_by_role("button", name="Sign in").click()
        other_page.goto(base+"/dashboard?tab=saved")
        assert other_page.locator("article.notice-card").count() == 1
        other_page.locator("article.notice-card").first.get_by_role("button", name="Remove saved opportunity").click()
        assert bookmarks.count_documents({}) == 0
        # Upgrade, invite and claim; the fourth seat is rejected and removed users lose access.
        page.goto(base+"/dashboard?tab=subscription")
        page.get_by_role("button", name="Switch to Professional (test)").click()
        export = ctx.request.get(base+"/api/opportunities/export")
        assert export.status == 200
        assert '"Source"' not in export.text().splitlines()[0]
        assert '"Confidence"' not in export.text().splitlines()[0]
        assert "find-tender.service.gov.uk/Notice/" not in export.text()
        page.goto(base+"/dashboard?tab=team")
        page.get_by_label("New team member email").fill("colleague@example.invalid")
        page.get_by_role("button", name="Send invitation").click()
        invite_url = email_link("colleague@example.invalid","/join")
        assert "/join?token=" in invite_url
        team = browser.new_context(java_script_enabled=False)
        team_page = team.new_page()
        team_page.goto(invite_url)
        team_page.get_by_label("First name").fill("Team")
        team_page.get_by_label("Last name").fill("Member")
        team_page.get_by_label("Password", exact=True).fill("colleague-password")
        team_page.locator('input[name="terms"]').check()
        team_page.get_by_role("button",name="Join team").click()
        assert "/verify-email" in team_page.url, team_page.url
        team_page.goto(email_link("colleague@example.invalid"))
        team_page.get_by_label("Password",exact=True).fill("colleague-password")
        team_page.get_by_role("button",name="Verify and continue").click()
        assert "/dashboard" in team_page.url, team_page.url
        assert team.request.get(base+"/api/opportunities/export").status == 200
        denied = team.request.post(base+"/api/auth/account", form={"action":"plan","plan":"starter","subscriptionRegionId":"yorkshire"},max_redirects=0)
        assert "error=" in denied.headers["location"]
        page.goto(base+"/dashboard?tab=team")
        page.get_by_label("New team member email").fill("third@example.invalid")
        page.get_by_role("button",name="Send invitation").click()
        assert "3/3 seats" in page.inner_text("body")
        assert ctx.request.post(base+"/api/auth/account",form={"action":"invite","email":"fourth@example.invalid"}).url.find("error=")>=0
        page.locator(".team-member").filter(has_text="colleague@example.invalid").get_by_role("button",name="Remove").click()
        assert team.request.get(base+"/api/opportunities/export").status == 403
        team.close()
        other.close()
        page.get_by_role("button", name="Sign out").last.click()
        assert "/login" in page.url
        page.goto(base+"/opportunities")
        assert "PRIVATE" not in page.content()
        assert "PRIVATE" not in json.dumps(ctx.request.get(base+"/api/opportunities").json())
        assert "private-contact@example.invalid" not in page.content()
        assert "private-contact@example.invalid" not in json.dumps(ctx.request.get(base+"/api/opportunities").json())
        # Latest feed works without hydration, wraps seamlessly and caps at 15 unique cards.
        page.goto(base+"/")
        assert page.locator(".ticker-original").count() == 2
        assert page.locator(".ticker-cycle").count() == 2
        assert page.locator(".ticker-cycle").first.evaluate("el => el.scrollWidth") >= page.locator(".ticker-viewport").evaluate("el => el.clientWidth")
        db.opportunities.insert_many([{**docs[1], "_id": f"{i:032x}"} for i in range(1, 15)])
        page.reload()
        assert page.locator(".ticker-original").count() == 15
        assert page.locator(".ticker-card").count() == 30
        assert page.locator(".ticker-duplicate a[tabindex='-1']").count() == 30
        track = page.locator(".ticker-track")
        assert track.evaluate("el => getComputedStyle(el).animationName") == "ticker-slide"
        assert track.evaluate("""el => {
          const animation = el.getAnimations()[0];
          animation.pause();
          animation.currentTime = 0;
          const start = el.querySelector(".ticker-cycle").getBoundingClientRect().left;
          animation.currentTime = animation.effect.getTiming().duration - 0.001;
          const end = el.querySelector(".ticker-copy").getBoundingClientRect().left;
          animation.play();
          return Math.abs(start - end) < 1;
        }""")
        page.get_by_label("Pause scrolling").check()
        assert track.evaluate("el => getComputedStyle(el).animationName") == "none"
        assert page.locator(".ticker-copy").is_hidden()
        assert page.locator(".ticker-viewport").evaluate("el => el.scrollWidth > el.clientWidth")
        page.get_by_label("Pause scrolling").uncheck()
        page.set_viewport_size({"width": 390, "height": 844})
        assert page.locator(".ticker-card").first.evaluate("el => el.getBoundingClientRect().width") <= page.locator(".ticker-viewport").evaluate("el => el.clientWidth")
        page.emulate_media(reduced_motion="reduce")
        assert track.evaluate("el => getComputedStyle(el).animationName") == "none"
        assert page.locator(".ticker-copy").is_hidden()
        ctx.close()
        browser.close()
    print("Website native filters, locations, login, protected details, logout, looping latest opportunities, saved persistence and contact privacy OK")
finally:
    os.killpg(p.pid, signal.SIGTERM)
    p.wait(timeout=10)
    server.stop()
    mail_dir.cleanup()
