from playwright.sync_api import sync_playwright
import app, json, tempfile, threading, os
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
                    sectors=[app.ALLOWED["l"],app.ALLOWED["w"]],
                    sale=dict(kind="scenario", quantity=500, low=2, high=3, period="annual", units_min=1, units_max=2,driver="kutu",unit="etiket",
                              reason="Test varsayımı", quote="500 cartons"),
                    offer="Test",
                    rationale="test",
                    supplier_type="test",
                    basis="hypothesis",
                    uncertainty="test",
                )
            ],
        )
    if len(calls)==1:
        result["cards"][0]["evidence"]="unverifiable text"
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
# A live-shaped feed with more notices than the default sample.
fixtures=app.read("../data/FTS-3.json")
for fixture in fixtures:
    fixture["tender"]["description"] += " 500 cartons"
app.fetch=lambda end: [dict(fixtures[i%3], id=f"test-{i}") for i in range(12)]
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
    t.locator("article").first.wait_for()
    assert "12 bildirim" in t.inner_text("#dataset")
    t.click("#go")
    t.wait_for_function("document.getElementById('info').innerText.includes('10 / 10 çağrı')")
    assert len(calls)==10
    assert "1 hata" in t.inner_text("#info")
    assert "Alıntı" in t.inner_text("#items")
    assert t.locator(".industry").count() == 18
    assert "£1,000 – £3,000 · Yıllık" in t.inner_text("#items")
    assert "Eski analiz" in t.evaluate("opportunity({sector:'Old'})")
    assert "Miktar eksik" in t.evaluate("opportunity({sectors:['A'],sale:{kind:'unknown',reason:'Miktar eksik'}})")
    assert "Kabul · 9" in t.inner_text("#tabs")
    t.click("#scope summary")
    assert t.locator("#allowed li").count()==10
    t.fill("#capacity","50000")
    assert "Dönem farklı" in t.locator(".fit").first.inner_text()
    t.fill("#capacity","2000")
    assert "Dönem farklı" in t.locator(".fit").first.inner_text()
    t.select_option("#horizon","annual")
    assert "sınırı kesiyor" in t.locator(".fit").first.inner_text()
    t.fill("#capacity","4000")
    assert "Kapasite içinde" in t.locator(".fit").first.inner_text()
    t.fill("#capacity","500")
    assert "Kapasiteyi aşıyor" in t.locator(".fit").first.inner_text()
    t.locator("header button").first.click()
    t.wait_for_function("document.getElementById('dataset').innerText.includes('Yerel örnekler')")
    t.select_option("#limit", "custom")
    t.fill("#custom", "2")
    t.click("#go")
    t.wait_for_selector("#right option", state="attached")
    t.wait_for_function(
        "document.getElementById('info').innerText.includes('#2 · 2 / 2 çağrı')"
    )
    assert "$0.00304" in t.inner_text("#stats")
    t.fill("#n0", "good")
    t.locator("article button").first.click()
    t.select_option("#model", "gpt-4.1")
    t.select_option("#mode", "full")
    t.click("#compare summary")
    t.select_option("#left","2")
    t.get_by_text("A’yı tekrarla").click()
    t.wait_for_function(
        "document.getElementById('info').innerText.includes('#3 · 2 / 2 çağrı')"
    )
    t.get_by_text("A ve B’yi karşılaştır").click()
    t.wait_for_selector(".cols")
    assert len(t.query_selector_all("article")) == 4
    t.get_by_text("3 örnek").click()
    t.wait_for_selector("article input[type=checkbox]")
    t.locator("article input[type=checkbox]").last.check()
    t.click("#go")
    t.wait_for_function(
        "document.getElementById('info').innerText.includes('#4 · 1 / 1 çağrı')"
    )
    print(t.inner_text("#stats"))
    print("browser OK")
