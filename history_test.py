"""History filters cover the complete database, not only the newest 300 runs."""
import app, tempfile, json

with tempfile.TemporaryDirectory() as tmp:
    app.DB = tmp + "/history.db"
    app.init()
    sector = app.ALLOWED["l"]
    other = next(s for s in app.ALLOWED.values() if s != sector)
    with app.db() as c:
        for n in range(1, 336):
            code = "UKI31" if n <= 30 else "UKH16"
            raw = {"id": str(n), "tender": {"title": "Test", "items": [{"deliveryAddresses": [{"region": code, "country": "GB"}]}]}, "parties": [{"address": {"region": "UKI"}}]}
            result = {"cards": [{"sectors": [sector, other]}]} if n % 2 else {"cards": []}
            date = "2026-01-15T23:59:59+00:00" if n <= 30 else "2026-12-01T00:00:00+00:00"
            c.execute("insert into runs(n,notice,raw,result,finished_at) values(?,?,?,?,?)",(n,str(n),json.dumps(raw),json.dumps(result),date))
    def history(**kwargs):
        return app.action({"op":"history","page":1,**kwargs})
    all_data = history()
    assert all_data["total"] == 335 and all_data["pages"] == 14
    assert len(all_data["rows"]) == 25 and all_data["rows"][0]["n"] == 335
    assert history(page=14)["rows"][-1]["n"] == 1
    old = history(**{"from":"2026-01-15","to":"2026-01-15","region":"UKI","sector":sector})
    assert old["total"] == 15 and old["rows"][-1]["n"] == 1
    assert old["rows"][0]["analysed_at"].startswith("2026-01-15")
    assert history(region="UKI",outcome="rejected")["total"] == 15
    assert history(region="UKH",sector=other)["total"] == 153
    assert history(**{"from":"2026-12-02"})["total"] == 0
    assert history(region="UK")["total"] == 0
    try:
        history(**{"from":"2026-12-01","to":"2026-01-01"})
        raise AssertionError("Expected invalid range to be rejected")
    except ValueError:
        pass
    assert len(app.action({"op":"history"})) == 335
    detail = app.action({"op":"history_detail","n":1})
    assert detail["n"] == 1 and detail["a"]["id"] == "1" and detail["result"]["cards"]
    assert detail["analysed_at"].startswith("2026-01-15")
    for invalid in (0, -1, "1", True, 999999):
        try:
            app.action({"op":"history_detail","n":invalid})
            raise AssertionError("Invalid or missing run accepted")
        except ValueError:
            pass
    print("History: date boundaries, >300 records, multi-sector, work region, outcomes, paging OK")
