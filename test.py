import app, json, tempfile, os
from unittest.mock import patch
from io import BytesIO
from pathlib import Path

with tempfile.TemporaryDirectory() as t:
    app.DB = t + "/test.db"
    app.init()
    a, b, c = [i["a"] for i in app.action({"op": "demo"})]
    assert list(map(app.stage, [a, b, c])) == ["UK6", "UK7", "UK7"]
    assert (
        sum(len(json.loads(p.read_text())) for p in Path("ai/examples").glob("*.json"))
        == 100
    )
    r = app.project(a)
    assert app.build(r, [])[0] != app.build(r, [], "full")[0]
    x = dict(
        offer="Test",
        sectors=[app.ALLOWED["l"]],
        sale=dict(kind="unknown",reason="Miktar eksik"),
        target="RESTORE PLC",
        supplier_type="Test",
        evidence="physical files",
        rationale="test",
        uncertainty="test",
        basis="hypothesis",
    )
    results = [
        dict(cards=[x], reason="test", review=False),
        dict(cards=[], reason="test", review=False),
        dict(cards=[], reason="test", review=True),
    ]

    def fake(req, timeout):
        j = json.loads(req.data)
        assert j["store"] == False
        return BytesIO(
            json.dumps(
                dict(
                    status="completed",
                    output=[
                        dict(
                            content=[
                                dict(
                                    type="output_text", text=json.dumps(results.pop(0))
                                )
                            ]
                        )
                    ],
                )
            ).encode()
        )

    with patch.dict(os.environ, OPENAI_API_KEY="test"), patch.object(
        app, "urlopen", fake
    ):
        cfg = app.settings()
        opt = dict(
            ids=[a["id"], b["id"], c["id"]],
            checked=[],
            limit=10,
            method="latest",
            count=3,
            model=cfg["default"],
            skill=cfg["current"],
            mode="compact",
        )
        first = app.start(opt)
        for i in range(3):
            z = app.invoke(first, i)
            assert not z["err"], z
            assert app.invoke(first, i)["n"] == z["n"]
        app.action(dict(op="note", n=1, note="test"))
        assert app.action(dict(op="history"))[-1]["note"] == "test"
        second = app.start(opt | dict(repeat=first, mode="full", model="gpt-4.1"))
        with app.db() as con:
            rows = con.execute("select * from batches order by id").fetchall()
            assert rows[0]["source"] == rows[1]["source"]
        with patch.object(
            app,
            "urlopen",
            return_value=BytesIO(
                b'{"status":"incomplete","usage":{"input_tokens":3500,"input_tokens_details":{"cached_tokens":2000},"output_tokens":450}}'
            ),
        ):
            bad = app.invoke(second, 0)
            assert bad["err"] and not bad["result"] and bad["metrics"]["usd"] == 0.0076
        assert not app.prepare(opt | dict(pending=True))
    usage = dict(
        input_tokens=3500,
        input_tokens_details=dict(cached_tokens=2000),
        output_tokens=450,
    )
    assert app.metrics(usage, [0.4, 0.1, 1.6], 1)["usd"] == 0.00152
    assert app.metrics({}, [0.4, 0.1, 1.6], 1)["usd"] is None
    assert app.metrics(usage, None, 1)["usd"] is None
    assert app.select([c, a, b], "latest", 2, []) == [a, b]
    assert app.select([a, b, c], "manual", 1, [c["id"]]) == [c]
    assert len(app.select([a, b, c], "random", 2, [])) == 2
    assert app.select([a, b, c], "diverse", 0, []) == [a, b, c]
    assert app.select([a, a, b], "diverse", 2, []) == [a, b]
    try:
        app.validate(
            r,
            dict(cards=[x | dict(evidence="NONEXISTENT")], reason="test", review=False),
        )
    except ValueError:
        pass
    else:
        raise AssertionError()
    mixed=dict(reason="test",review=False,cards=[
        x|dict(target="Restore plc",evidence='“PHYSICAL   files”'),
        x|dict(target="Another firm"),x|dict(offer=""),x|dict(evidence="not in source")])
    app.validate(r,mixed)
    assert len(mixed["warnings"])==3 and mixed["cards"]==[x]
    from ai.valuation import valuation
    sale = dict(kind="estimate", quantity=500, low=2, high=3, period="annual",
                quote="500 boxes", reason="Adet başına varsayım")
    notice = r | {"tender": dict(r["tender"], description="physical files in 500 boxes")}
    card = {k:v for k,v in x.items() if k!="sector"}
    decision=dict(cards=[card | dict(sectors=[app.ALLOWED["l"],app.ALLOWED["w"],app.ALLOWED["l"],"Enerji altyapısı"],sale=sale)],reason="test",review=False)
    app.validate(notice,decision)
    new=decision["cards"][0]
    assert new["sectors"] == [app.ALLOWED["l"],app.ALLOWED["w"]]
    assert (new["sale"]["min_gbp"],new["sale"]["max_gbp"])==(1000,1500)
    for change in [dict(quantity=501),dict(low=None),dict(high=1),dict(period=None),dict(quote="missing")]:
        assert valuation(sale|change,["500 boxes"],r)["kind"]=="unknown"
    quoted=sale|dict(kind="quoted",quantity=None,low=4000,high=4000,quote="£4,000")
    assert valuation(quoted,["£4,000"],r)["max_gbp"]==4000
    assert valuation(quoted,["£4,000"],{"contracts":[{"value":{"amount":4000,"currency":"GBP"}}]})["kind"]=="unknown"
    assert valuation(dict(kind="unknown",reason="Eksik"),[],r)["reason"]=="Eksik"
    enum=app.snapshot()["schema"]["properties"]["cards"]["items"]["properties"]["sectors"]["items"]["enum"]
    assert len(enum)==10 and set(enum)==set(app.ALLOWED.values())
    rejected=dict(cards=[x|dict(sectors=["Kültürel miras koruma","Mühendislik hizmetleri"])],reason="test",review=False)
    app.validate(r,rejected)
    assert rejected["cards"]==[] and not rejected["review"]
    scenario=dict(kind="scenario",quantity=2000,driver="m²",unit="m² zemin",units_min=1.05,units_max=1.1,low=8,high=12,period="one_off",reason="fire",quote="2,000 m²")
    price=valuation(scenario,["2,000 m²"],r)
    assert (price["min_gbp"],price["max_gbp"])==(16800,26400)
    for quote in ("£2,000","2,000 months","200 m²"):
        assert valuation(scenario|dict(quote=quote),[quote],r)["kind"]=="unknown"
    assert valuation(scenario|dict(units_min=2),["2,000 m²"],r)["kind"]=="unknown"
    print("OK")
