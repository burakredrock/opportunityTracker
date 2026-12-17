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
     "notice_id": "119484-2026", "work_location": {"cities": ["London"], "regions": [], "countries": []},
     "raw_notice": {"tender": {"title": "PRIVATE PROJECT", "description": "Private contract description"}},
     "card": {"target": "PRIVATE COMPANY", "offer": "PRIVATE PRODUCT", "rationale": "Private rationale",
              "sectors": ["Heating, cooling and plumbing"], "basis": "hypothesis",
              "sale": {"min_gbp": 2000, "max_gbp": 8000, "confidence": "low", "period": "one_off"}}},
    {"_id": "b"*32, "published": True, "created_at": now,
     "work_location": {"cities": ["Leeds"]}, "card": {"sectors": ["Cleaning and hygiene"],
     "sale": {"min_gbp": 15000, "max_gbp": 35000, "confidence": "high", "period": "annual"}}},
]

def handle():
    while server.running:
        try:
            req = server.receives(timeout=1)
        except AssertionError:
            continue
        if not req:
            break
        if req.command_name.lower() == "find":
            req.reply({"ok": 1, "cursor": {"id": Int64(0), "ns": "opportunity_tracker.opportunities", "firstBatch": docs}})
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
        page.goto(base+"/opportunities/"+"a"*32)
        assert "PRIVATE PROJECT" in page.inner_text("body")
        page.get_by_role("button", name="Sign out").last.click()
        assert "/login" in page.url
        page.goto(base+"/opportunities")
        assert "PRIVATE" not in page.content()
        assert "PRIVATE" not in json.dumps(ctx.request.get(base+"/api/opportunities").json())
        ctx.close()
        browser.close()
    print("Website native filters, locations, login, protected details, logout OK")
finally:
    os.killpg(p.pid, signal.SIGTERM)
    p.wait(timeout=10)
    server.stop()
