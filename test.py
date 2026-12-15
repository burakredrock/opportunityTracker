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
        sale=dict(
            kind="unknown",
            reason="No volume",
            band="Unknown",
            low=None,
            high=None,
            period=None,
            quote=None,
            confidence="unknown",
        ),
        capability_evidence=None,
        outsourcing_evidence=None,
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
                    usage=dict(
                        input_tokens=3500,
                        input_tokens_details=dict(cached_tokens=2000),
                        output_tokens=450,
                    ),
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
    from ai.valuation import valuation, band
    from ai.research import research, fetch_page

    cfg = app.snapshot()
    assert len(app.ALLOWED) == 10
    assert "English" in app.build(r, [], "full")[1]["instructions"]
    assert cfg["schema"]["properties"]["cards"]["items"]["properties"]["sectors"][
        "items"
    ]["enum"] == list(app.ALLOWED.values())
    assert [band(n) for n in [1999, 2000, 10000, 50000, 250000, 1000000]] == [
        "Micro",
        "Small",
        "Medium",
        "Large",
        "Enterprise",
        "Major",
    ]
    commercial = dict(
        kind="commercial",
        low=2000,
        high=6000,
        period="contract",
        confidence="high",
        band="Small",
        reason="Fabrication and labour reduce the material share",
        quote=None,
    )
    card = x | dict(
        sale=commercial,
        evidence="Unmatched excerpt",
        target="Unmatched name",
        basis="explicit",
    )
    v = dict(reason="Test", review=False, cards=[card])
    app.validate(r, v)
    assert len(v["cards"]) == 1 and len(v["warnings"]) == 3
    assert card["basis"] == "hypothesis" and card["sale"]["confidence"] == "low"
    assert card["sale"]["max_gbp"] == 6000 and card["sale"]["band"] == "Small"
    assert valuation(commercial | dict(high=12000), [], r)["band"] == "Small – Medium"
    assert valuation(commercial | dict(kind="estimate"), [], r)["min_gbp"] == 2000
    assert valuation(commercial | dict(low=None, high=None), [], r)["band"] == "Small"
    company = dict(
        name="RESTORE PLC",
        roles=["supplier"],
        details=dict(url="http://www.example.org"),
    )
    with patch(
        "ai.research.fetch_page",
        side_effect=[
            ("About us", ["https://www.example.org/services", "https://other.net/"]),
            ("We do assembly", []),
        ],
    ):
        pages = research({"parties": [company]}, [x])
        assert len(pages) == 2
    with patch(
        "socket.getaddrinfo",
        return_value=[(None, None, None, None, ("127.0.0.1", 443))],
    ):
        try:
            fetch_page("https://example.org/", "example.org")
        except ValueError:
            pass
        else:
            raise AssertionError()
    with patch.dict(os.environ, OPENAI_API_KEY="test"), patch.object(
        app, "urlopen", fake
    ), patch.object(app, "research", return_value=pages) as lookup:
        results.extend(
            [
                dict(cards=[x], reason="Draft", review=False),
                dict(
                    cards=[
                        x | dict(capability_evidence="We do assembly", sale=commercial)
                    ],
                    reason="Revised",
                    review=False,
                ),
                dict(cards=[], reason="Rejected", review=False),
            ]
        )
        bid = app.start(opt | dict(research=True))
        reviewed = app.invoke(bid, 0)
        assert reviewed["result"]["cards"][0]["capability_url"] == pages[1]["url"]
        assert reviewed["result"]["reason"] == "Revised"
        assert (
            len(reviewed["metrics"]["calls"]) == 2
            and round(reviewed["metrics"]["usd"], 6) == 0.00304
        )
        app.invoke(bid, 1)
        assert lookup.call_count == 1
        results.append(dict(cards=[x], reason="Keep me", review=False))
        lookup.return_value = []
        kept = app.invoke(bid, 2)
        assert (
            kept["result"]["reason"] == "Keep me" and len(kept["metrics"]["calls"]) == 1
        )
    print("OK")
