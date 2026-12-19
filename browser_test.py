from playwright.sync_api import sync_playwright
import app, json, tempfile, threading, os
import mongomock

mock_opportunities = mongomock.MongoClient(tz_aware=True).test.opportunities
mock_opportunities.create_index("dedupe_key", unique=True)
app.opportunity_store.collection = lambda: mock_opportunities
from io import BytesIO

calls = []


def mock(req, timeout):
    calls.append(req)
    body = json.loads(req.data)
    result = dict(cards=[], reason="test", review=True)
    if body["model"] == "gpt-4.1-mini":
        notice = json.loads(body["input"])["notice"]
        result = dict(
            reason="test",
            review=False,
            cards=[
                dict(
                    evidence=notice["tender"]["title"],
                    target=notice["awards"][0]["suppliers"][0]["name"],
                    sectors=[app.ALLOWED["l"], app.ALLOWED["w"]],
                    sale=dict(
                        kind="commercial",
                        low=1000,
                        high=3000,
                        period="annual",
                        confidence="low",
                        band="Micro",
                        reason="Indicative range",
                        quote=None,
                    ),
                    capability_evidence=None,
                    outsourcing_evidence=None,
                    offer="Test",
                    rationale="test",
                    supplier_type="test",
                    basis="hypothesis",
                    uncertainty="test",
                )
            ],
        )
    if len(calls) == 1:
        result["cards"][0]["evidence"] = "unverifiable text"
    return BytesIO(
        json.dumps(
            dict(
                status="completed",
                usage=dict(
                    input_tokens=3500,
                    input_tokens_details=dict(cached_tokens=2000),
                    output_tokens=450,
                ),
                output=[
                    dict(content=[dict(type="output_text", text=json.dumps(result))])
                ],
            )
        ).encode()
    )


os.environ["OPENAI_API_KEY"] = "fake"
app.urlopen = mock
app.research = lambda a, c: []
# A live-shaped feed with more notices than the default sample.
fixtures = app.read("../data/FTS-3.json")
for fixture in fixtures:
    fixture["tender"]["description"] += " 500 cartons"
app.fetch = lambda end: [dict(fixtures[i % 3], id=f"test-{i}", ocid=f"ocds-test-{i}") for i in range(12)]
with tempfile.TemporaryDirectory() as d, sync_playwright() as p:
    app.DB = d + "/history.db"
    app.init()
    server = app.ThreadingHTTPServer(("127.0.0.1", 8741), app.Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    b = p.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH"),
        args=["--no-sandbox", "--disable-gpu"],
    )
    t = b.new_page()
    t.set_default_timeout(5000)
    t.on("pageerror", lambda e: print(e))
    t.on("dialog", lambda d: d.accept())
    t.goto("http://127.0.0.1:8741")
    t.locator('input[name="username"]').fill(app.admin_auth.username)
    t.locator('input[name="password"]').fill(app.admin_auth.password)
    t.get_by_role("button",name="Sign in",exact=True).click()
    t.locator("article").first.wait_for()
    assert "12 notices" in t.inner_text("#dataset")
    t.click("#go")
    t.wait_for_function(
        "document.getElementById('info').innerText.includes('10 / 10 notices')"
    )
    assert len(calls) == 10
    assert "Micro – Small" in t.inner_text("#items")
    assert "Commercial estimate" in t.inner_text("#items")
    assert "0 errors" in t.inner_text("#info")
    assert "Scope excerpt" in t.inner_text("#items")
    assert t.locator(".industry").count() == 20
    first = t.locator("article").first
    assert "£1,000 – £3,000" in first.locator(".sale strong").inner_text()
    assert "Micro – Small · Annual" in first.locator(".sale").inner_text()
    assert first.locator(".badge").get_attribute("data-level") == "low"
    assert first.locator("aside .decision").is_visible()
    assert first.locator(".scope").inner_text().endswith("500 cartons")
    assert "£1,000,000" in t.inner_text("#items")
    assert "11 Jan 2027" in t.inner_text("#items")
    assert "£21,464.8" in t.inner_text("#items")
    assert "29 Jan 2027" in t.inner_text("#items")
    assert t.evaluate("workDate('2026-10-22T00:00:00+01:00')") == "22 Oct 2026"
    assert t.evaluate("contractFacts({contracts:[{id:1},{id:2}]})").count("Not provided") == 4
    first.locator(".raw summary").click()
    assert json.loads(first.locator("pre").inner_text())["tender"]["description"].endswith("500 cartons")
    first.locator(".raw summary").click()
    t.set_viewport_size({"width": 390, "height": 840})
    assert first.evaluate("el => el.scrollWidth <= el.clientWidth")
    t.set_viewport_size({"width": 1280, "height": 900})
    assert "Previous analysis" in t.evaluate("opportunity({sector:'Old'})")
    assert "No quantity" in t.evaluate(
        "opportunity({sectors:['A'],sale:{kind:'unknown',band:'Unknown',confidence:'unknown',reason:'No quantity'}})"
    )
    assert "Accepted · 10" in t.inner_text("#tabs")
    assert mock_opportunities.count_documents({}) == 10
    def visible_workspace(name):
        assert t.locator('[role="tabpanel"]:visible').count() == 1
        assert t.locator("#"+name).is_visible()
        assert t.locator('[role="tab"][aria-selected="true"]').count() == 1
    t.click("#nav-revenue")
    t.get_by_text("Active paying companies",exact=True).wait_for()
    visible_workspace("revenueDashboard")
    t.click("#nav-demo")
    t.wait_for_function("document.getElementById('dataset').innerText.includes('3 notices')")
    visible_workspace("analysisWorkspace")
    assert t.locator("article").count() == 3
    t.click("#nav-live")
    visible_workspace("analysisWorkspace")
    assert "Accepted · 10" in t.inner_text("#tabs")
    t.click("#nav-management")
    visible_workspace("management")
    t.locator("#manageResults .manage-card").first.wait_for()
    managed=t.locator("#manageResults .manage-card").first
    managed.locator("summary").click()
    managed.locator('input[name="offer"]').fill("Manually edited offer")
    managed.get_by_role("button",name="Save changes").click()
    t.get_by_text("Manually edited offer",exact=True).wait_for()
    # Use future date and explicit restore to cover both lifecycle actions.
    managed=t.locator("#manageResults .manage-card").first
    if managed.get_by_role("button",name="Archive",exact=True).count():
        managed.get_by_role("button",name="Archive",exact=True).click()
        t.get_by_text("archived",exact=True).first.wait_for()
    t.click("#nav-cost")
    visible_workspace("costDashboard")
    t.get_by_text("Known estimated cost",exact=True).wait_for()
    assert "Cost by model" in t.inner_text("#costResults")
    t.click("#nav-live")
    visible_workspace("analysisWorkspace")
    first.locator("button.remove-opportunity").click()
    t.wait_for_function("document.getElementById('info').innerText.includes('deleted from MongoDB')")
    assert mock_opportunities.count_documents({}) == 9
    assert "Deleted from website" in first.inner_text()
    assert "Raw API data" in first.inner_text()
    t.click("#scope summary")
    assert t.locator("#allowed li").count() == 10
    t.fill("#capacity", "50000")
    assert "Different periods" in t.locator(".fit").first.inner_text()
    t.fill("#capacity", "2000")
    assert "Different periods" in t.locator(".fit").first.inner_text()
    t.select_option("#horizon", "annual")
    assert "crosses capacity" in t.locator(".fit").first.inner_text()
    t.fill("#capacity", "4000")
    assert "Within capacity" in t.locator(".fit").first.inner_text()
    t.fill("#capacity", "500")
    assert "Above capacity" in t.locator(".fit").first.inner_text()
    t.click("#nav-demo")
    t.wait_for_function(
        "document.getElementById('dataset').innerText.includes('Local examples')"
    )
    t.select_option("#limit", "custom")
    t.fill("#custom", "2")
    t.click("#go")
    t.wait_for_function(
        "document.getElementById('info').innerText.includes('#2 · 2 / 2 notices')"
    )
    assert "$0.00304" in t.inner_text("#stats")
    t.fill("#n0", "good")
    t.locator("article").first.get_by_role("button", name="Save note").click()
    t.select_option("#model", "gpt-4.1")
    t.select_option("#mode", "full")
    t.click("#nav-history")
    t.wait_for_function("document.getElementById('dataset').innerText.includes('12 matching analyses')")
    visible_workspace("analysisWorkspace")
    assert t.locator("#historyFilters").is_visible()
    assert not t.locator("#analysisSettings").is_visible()
    assert not t.locator("#scope").is_visible()
    t.fill("#historyFrom", "1900-01-01")
    t.fill("#historyTo", "1900-12-31")
    t.get_by_role("button",name="Apply filters").click()
    t.get_by_text("No results match these filters.").wait_for()
    t.get_by_role("button",name="Clear filters").click()
    t.wait_for_function("document.getElementById('dataset').innerText.includes('12 matching analyses')")
    # The new history grid must preserve saved details and allow both outcomes.
    with app.db() as c:
        c.execute("insert into runs(notice, raw, result, finished_at) values(?,?,?,?)",
                  ("rejected-test", json.dumps(fixtures[0] | {"id":"rejected-test"}),
                   json.dumps({"cards":[], "reason":"No distinct external purchase."}), app.now().isoformat()))
    t.get_by_role("button", name="Refresh history").click()
    t.wait_for_function("document.querySelectorAll('.history-card').length === 13")
    assert t.locator("#items article").count() == 0
    assert t.locator(".history-card").first.locator(".history-status").inner_text() == "Rejected"
    assert t.locator(".history-card").nth(1).locator(".history-status").inner_text() == "Accepted"
    assert t.locator(".history-card").nth(1).locator(".history-estimate").count() == 1
    assert t.locator("#items").evaluate("el => getComputedStyle(el).gridTemplateColumns.split(' ').length") == 2
    assert t.locator(".history-card").first.bounding_box()["y"] == t.locator(".history-card").nth(1).bounding_box()["y"]
    for index, status in [(0, "Rejected"), (1, "Accepted")]:
        with t.expect_popup() as popup:
            t.locator(".history-card").nth(index).click()
        detail = popup.value
        detail.locator("#items article").wait_for()
        assert detail.url.startswith("http://127.0.0.1:8741/?run=")
        assert detail.locator("#items article").count() == 1
        assert detail.locator("#items .decision").last.inner_text().startswith(status)
        assert detail.locator("#items .raw").count() == 1
        assert detail.locator("#historyFilters").is_hidden()
        assert detail.get_by_role("button", name="Save note").is_visible()
        assert not detail.locator("#historyBack").is_hidden()
        detail.close()
    assert t.locator(".history-card").count() == 13
    t.get_by_role("button", name="Rejected · 1").click()
    t.wait_for_function("document.querySelectorAll('.history-card').length === 1")
    assert "No distinct external purchase" in t.locator(".history-card").inner_text()
    t.get_by_role("button", name="All · 13").click()
    t.wait_for_function("document.querySelectorAll('.history-card').length === 13")
    t.set_viewport_size({"width":390,"height":840})
    assert t.locator("#items").evaluate("el => getComputedStyle(el).gridTemplateColumns.split(' ').length") == 1
    assert t.locator(".history-card").first.evaluate("el => el.scrollWidth <= el.clientWidth")
    t.set_viewport_size({"width":1280,"height":900})
    t.click("#nav-demo")
    t.wait_for_selector("article input[type=checkbox]")
    t.locator("article input[type=checkbox]").last.check()
    t.click("#go")
    t.wait_for_function(
        "document.getElementById('info').innerText.includes('#3 · 1 / 1 notices')"
    )
    print(t.inner_text("#stats"))
    print("browser OK")
