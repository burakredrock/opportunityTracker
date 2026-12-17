"""Integration test: real Next server, wire-protocol mock Mongo, no live credentials."""
import json
import os
import signal
import subprocess
import threading
import time
import urllib.request
from datetime import datetime, timezone

from bson.int64 import Int64
from mockupdb import MockupDB
from playwright.sync_api import sync_playwright

server = MockupDB(auto_ismaster=True, max_wire_version=17)
server.run()
server.autoresponds("hello", ok=1, isWritablePrimary=True, maxWireVersion=17, minWireVersion=0)
now = datetime.now(timezone.utc)
docs = [
    {"_id": "a"*32, "published": True, "created_at": now,
     "notice_id": "119484-2026",
     "contractor_contact": {"company_name": "PRIVATE COMPANY", "contact_point": {"name": "PRIVATE CONTACT", "email": "private-contact@example.invalid", "telephone": "01234 567890"}, "website": "https://private-company.example.invalid"},
     "work_location": {"cities": ["London"], "regions": [], "countries": []},
     "raw_notice": {"tender": {"title": "PRIVATE PROJECT", "description": "Private contract description"}},
     "card": {"target": "PRIVATE COMPANY", "offer": "PRIVATE PRODUCT", "rationale": "Private rationale",
              "sectors": ["Heating, cooling and plumbing"], "basis": "hypothesis",
              "sale": {"min_gbp": 2000, "max_gbp": 8000, "confidence": "low", "period": "one_off"}}},
    {"_id": "b"*32, "published": True, "created_at": now,
     "work_location": {"cities": ["Leeds"]}, "card": {"sectors": ["Cleaning and hygiene"],
     "sale": {"min_gbp": 15000, "max_gbp": 35000, "confidence": "high", "period": "annual"}}},
]

bookmarks = {}

def handle():
    while server.running:
        try:
            req = server.receives(timeout=1)
        except AssertionError:
            continue
        if not req:
            break
        command = req.command_name.lower()
        if command == "find":
            name = req.doc["find"]
            query = req.doc.get("filter", {})
            if name == "saved_opportunities":
                batch = [v for v in bookmarks.values() if v["owner"] == query.get("owner")]
            else:
                batch = [v for v in docs if not query.get("_id") or v["_id"] == query["_id"]]
            req.reply({"ok": 1, "cursor": {"id": Int64(0), "ns": "opportunity_tracker." + name, "firstBatch": batch}})
        elif command == "update" and req.doc.get("update") == "saved_opportunities":
            update = req.doc["updates"][0]
            key = update["q"]["_id"]
            bookmarks.setdefault(key, {"_id": key, **update["u"]["$setOnInsert"]})
            req.reply({"ok": 1, "n": 1, "nModified": 1})
        elif command == "delete" and req.doc.get("delete") == "saved_opportunities":
            key = req.doc["deletes"][0]["q"]["_id"]
            bookmarks.pop(key, None)
            req.reply({"ok": 1, "n": 1})
        else:
            req.ok()

threading.Thread(target=handle, daemon=True).start()
base = "http://127.0.0.1:3001"
env = {**os.environ, "MONGODB_URI": server.uri + "/?directConnection=true",
       "MONGODB_DATABASE": "opportunity_tracker", "DEMO_LOGIN_EMAIL": "demo@example.invalid",
       "DEMO_LOGIN_PASSWORD": "test-password-only", "DEMO_SESSION_SECRET": "test-only-secret-"*4}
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
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--no-sandbox", "--disable-gpu"])
        ctx = browser.new_context(java_script_enabled=False)
        page = ctx.new_page()
        page.goto(base+"/opportunities")
        assert page.locator("article.notice-card").count() == 2
        assert "London" in page.inner_text("body")
        assert "PRIVATE" not in page.content()
        # Guest bookmarks also work before browser JavaScript starts.
        page.locator("article.notice-card").first.get_by_role("button", name="Save opportunity").click()
        assert page.locator("article.notice-card").first.get_by_role("button", name="Remove saved opportunity").is_visible()
        page.goto(base+"/dashboard?tab=saved")
        assert page.locator("article.notice-card").count() == 1
        page.locator("article.notice-card").first.get_by_role("button", name="Remove saved opportunity").click()
        assert page.locator("article.notice-card").count() == 0
        page.goto(base+"/opportunities")
        page.get_by_label("Work location").select_option("London")
        page.get_by_role("button", name="Apply filters").click()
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
        assert "error=invalid" in page.url, page.url
        page.get_by_label("Work email").fill("demo@example.invalid")
        page.get_by_label("Password", exact=True).fill("test-password-only")
        page.get_by_role("button", name="Sign in").click()
        assert "/dashboard" in page.url, page.url
        assert "Signed in" in page.inner_text("body")
        assert "PRIVATE COMPANY" in page.inner_text("body")
        member_data = ctx.request.get(base+"/api/opportunities").json()
        assert member_data["opportunities"][0]["member"]["contractor"] == "PRIVATE COMPANY"
        assert member_data["opportunities"][0]["member"]["contact"]["email"] == "private-contact@example.invalid"
        page.goto(base+"/opportunities")
        page.locator("article.notice-card").first.get_by_role("button", name="Save opportunity").click()
        assert len(bookmarks) == 1
        page.goto(base+"/opportunities/"+"a"*32)
        assert "PRIVATE PROJECT" in page.inner_text("body")
        assert "private-contact@example.invalid" in page.inner_text("body")
        assert page.get_by_role("link", name="Company website").get_attribute("href") == "https://private-company.example.invalid/"
        assert page.get_by_role("button", name="Remove saved opportunity").is_visible()
        page.get_by_role("button", name="Remove saved opportunity").click()
        assert len(bookmarks) == 0
        page.get_by_role("button", name="Save opportunity").click()
        assert len(bookmarks) == 1
        page.goto(base+"/dashboard?tab=saved")
        assert page.locator("article.notice-card").count() == 1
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
        assert len(bookmarks) == 0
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
        docs.extend({**docs[1], "_id": f"{i:032x}"} for i in range(1, 15))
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
