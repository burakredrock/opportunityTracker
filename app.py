import re
import os, json, sqlite3, threading, secrets, random, time
from decimal import Decimal
from ai.context import snapshot, version, ALLOWED
from ai.valuation import valuation
from ai.research import research
from datetime import datetime, timezone, timedelta
from urllib.request import urlopen, Request
from urllib.parse import urlsplit, parse_qs
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from ai.context import build, read
from pathlib import Path
from dotenv import dotenv_values
import opportunity_store
from admin_security import AdminAuth
import admin_members
import system_events
from work_location import work_location

os.chdir(Path(__file__).parent)
DB = "data/history.db"
ENV_FILE = Path(__file__).resolve().parent / ".env"


def openai_api_key():
    """Prefer the project .env over stale exported terminal credentials."""
    config = dotenv_values(ENV_FILE, interpolate=False)
    value = config.get("OPENAI_API_KEY", os.getenv("OPENAI_API_KEY", ""))
    key = (value or "").strip()
    if not key:
        raise ValueError("OPENAI_API_KEY is missing. Set it in the project root .env file.")
    return key


def db():
    con = sqlite3.connect(DB, timeout=15)
    con.row_factory = sqlite3.Row
    return con


def init():
    with db() as c:
        c.execute(
            'create table if not exists runs(n integer primary key, notice text, ocid text, raw text, result text, version text, note text default "")'
        )
    migrate()


def now():
    return datetime.now(timezone.utc).replace(microsecond=0)


def fetch(end):
    fmt = lambda t: t.strftime("%Y-%m-%dT%H:%M:%S")
    start = end - timedelta(hours=24)
    url = f"https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages?limit=100&updatedFrom={fmt(start)}&updatedTo={fmt(end)}"
    seen = set()
    out = {}
    while url:
        if (
            url in seen
            or urlsplit(url).netloc != "www.find-tender.service.gov.uk"
            or not url.startswith("https://")
        ):
            raise ValueError("Pagination error")
        seen.add(url)
        with urlopen(url, timeout=60) as f:
            j = json.load(f)
        for a in j["releases"]:
            if start < datetime.fromisoformat(
                a["date"].replace("Z", "+00:00")
            ) <= end and stage(a):
                out[a["id"]] = a
        url = j.get("links", {}).get("next")
    return list(out.values())


def stage(a):
    for group in ("contracts", "awards", "tender"):
        for x in ([a.get(group) or {}] if group == "tender" else a.get(group, [])):
            for d in x.get("documents", []):
                if (
                    d.get("noticeType") in ("UK6", "UK7")
                    and d.get("id", a["id"]) == a["id"]
                ):
                    return d["noticeType"]


def project(a):
    r = {
        k: a.get(k)
        for k in ["ocid", "id", "date", "buyer", "tender", "awards", "contracts"]
    }
    r["stage"] = stage(a)
    r["as_of"] = now().isoformat()
    return r


def validate(r, v, pages=()):
    names = {
        s["name"]
        for x in r.get("awards") or []
        for s in x.get("suppliers", [])
        if s.get("name")
    }

    def strings(x):
        if isinstance(x, dict):
            for k, t in x.items():
                if k in ("title", "description") and isinstance(t, str):
                    yield t
                else:
                    yield from strings(t)
        if isinstance(x, list):
            for t in x:
                yield from strings(t)

    def normal(text):
        return " ".join((text or "").split()).casefold()

    def present(quote):
        return bool(normal(quote)) and any(
            normal(quote) in normal(text) for text in strings(r)
        )

    warnings = []
    for i, card in enumerate(v["cards"], 1):
        prefix = f"Card {i} · "
        card["sectors"] = list(dict.fromkeys(card["sectors"]))
        card["sale"] = valuation(card["sale"], strings(r), r)
        if not any(normal(card["target"]) == normal(n) for n in names):
            warnings.append(prefix + "Check contractor name against the notice.")
        if not present(card["evidence"]):
            warnings.append(prefix + "Scope excerpt not verified. Check the notice.")
        if card["basis"] == "explicit" and not present(
            card.get("outsourcing_evidence")
        ):
            card["basis"] = "hypothesis"
            warnings.append(prefix + "External purchasing is unconfirmed.")
        evidence = normal(card.get("capability_evidence"))
        if evidence:
            source = next(
                (
                    p["url"]
                    for p in pages
                    if normal(p["company"]) == normal(card["target"])
                    and evidence in normal(p["text"])
                ),
                None,
            )
            if source:
                card["capability_url"] = source
            else:
                warnings.append(prefix + "Company capability excerpt not verified.")
    v["policy"] = "english-commercial-v2"
    if warnings:
        v["warnings"] = warnings


def migrate():
    with db() as c:
        c.execute(
            "create table if not exists batches(id integer primary key,created text,model text,mode text,skill text,settings text,source text,rates text)"
        )
        cols = {x[1] for x in c.execute("pragma table_info(runs)")}
        for name in ["batch integer", "metrics text", "error text", "publication text", "finished_at text"]:
            if name.split()[0] not in cols:
                c.execute("alter table runs add column " + name)
        c.execute(
            "create unique index if not exists once_per_batch on runs(batch,notice)"
        )
        c.execute("create index if not exists by_notice on runs(notice,n)")


def division(a):
    for area in [a["tender"], *a.get("awards", [])]:
        for item in [area, *area.get("items", [])]:
            for cat in [
                item.get("classification") or {},
                *item.get("additionalClassifications", []),
            ]:
                if cat.get("scheme") == "CPV":
                    return str(cat["id"])[:2]
    return "??"


def select(rows, method, limit, checked):
    rows = sorted(rows, key=lambda a: a["date"], reverse=True)
    if method == "manual":
        return [a for a in rows if a["id"] in checked]
    if method == "random":
        random.shuffle(rows)
    elif method == "diverse":
        buckets = {}
        for a in rows:
            buckets.setdefault(division(a), []).append(a)
        rows = [
            v[i]
            for i in range(max(map(len, buckets.values()), default=0))
            for v in buckets.values()
            if i < len(v)
        ]
    elif method != "latest":
        raise ValueError("Invalid selection method")
    if limit < 0:
        raise ValueError("Invalid limit")
    return rows[: limit or None]


cache = {}
token = secrets.token_urlsafe()
admin_auth = AdminAuth()
lock = threading.Lock()


def settings():
    models = read("prices.json")
    default = os.getenv("OPENAI_MODEL") or "gpt-4.1-mini"
    models.setdefault(default, None)
    cfg = snapshot()
    with db() as c:
        c.execute("create table if not exists skills(id text primary key,config text)")
        c.execute(
            "insert or ignore into skills values(?,?)", (version(cfg), json.dumps(cfg))
        )
        ids = [
            key
            for key, raw in c.execute(
                "select id,config from skills order by rowid desc"
            )
            if json.loads(raw).get("policy") == cfg["policy"]
            and json.loads(raw)["schema"] == cfg["schema"]
        ]
        batches = [
            dict(r)
            for r in c.execute(
                "select id,created,model,mode,skill from batches order by id desc"
            )
        ]
    return dict(
        models=list(models),
        default=default,
        current=version(cfg),
        skills=ids,
        sectors=list(ALLOWED.values()),
        batches=batches,
    )


def prepare(d):
    with db() as c:
        if d.get("repeat"):
            return json.loads(
                c.execute(
                    "select source from batches where id=?", (d["repeat"],)
                ).fetchone()[0]
            )
        candidates = [cache[i] for i in dict.fromkeys(d["ids"])]
        if d.get("pending"):
            done = {
                x[0]
                for x in c.execute(
                    "select distinct notice from runs where json_extract(result,'$.policy')='english-commercial-v2'"
                )
            }
            candidates = [a for a in candidates if a["id"] not in done]
        records = select(candidates, d["method"], int(d["limit"]), d["checked"])
        batch = []
        for a in records:
            notes = [
                dict(t)
                for t in c.execute(
                    "select notice,note from runs where note!='' and ocid=? order by n desc limit 3",
                    (a["ocid"],),
                )
            ]
            batch.append(dict(raw=a, notes=notes, as_of=now().isoformat()))
        return batch


def start(d):
    openai_api_key()
    cfg = settings()
    if (
        d["model"] not in cfg["models"]
        or d["mode"] not in ("compact", "full")
        or d["skill"] not in cfg["skills"]
    ):
        raise ValueError("Invalid configuration")
    source = prepare(d)
    if not source or len(source) != d["count"]:
        raise ValueError("Selection changed. Please try again.")
    with db() as c:
        config = c.execute(
            "select config from skills where id=?", (d["skill"],)
        ).fetchone()[0]
        config = json.dumps(
            json.loads(config) | {"research": bool(d.get("research", False))}
        )
        return c.execute(
            "insert into batches(created,model,mode,skill,settings,source,rates) values(?,?,?,?,?,?,?)",
            (
                now().isoformat(),
                d["model"],
                d["mode"],
                d["skill"],
                config,
                json.dumps(source),
                json.dumps(read("prices.json").get(d["model"])),
            ),
        ).lastrowid


def metrics(usage, rates, elapsed):
    inp = usage.get("input_tokens")
    cached = (usage.get("input_tokens_details") or {}).get("cached_tokens")
    out = usage.get("output_tokens")
    usd = None
    if (
        rates
        and all(isinstance(x, int) and x >= 0 for x in [inp, cached, out])
        and cached <= inp
    ):
        usd = float(
            sum(
                Decimal(str(rate)) * count
                for rate, count in zip(rates, [inp - cached, cached, out])
            )
            / 1000000
        )
    return dict(
        input=inp, cached=cached, output=out, usd=usd, seconds=round(elapsed, 3)
    )


def invoke(batch, index):
    with db() as c:
        b = c.execute("select * from batches where id=?", (batch,)).fetchone()
        item = json.loads(b["source"])[index]
        a = item["raw"]
        old = c.execute(
            "select * from runs where batch=? and notice=?", (batch, a["id"])
        ).fetchone()
        if old:
            return row(old)
    r = project(a)
    r["as_of"] = item["as_of"]
    config = json.loads(b["settings"])
    if config.get("policy") != "english-commercial-v2":
        raise ValueError("Replay with the current instructions.")
    ver, body = build(r, item["notes"], b["mode"], config)
    body["model"] = b["model"]
    rates = json.loads(b["rates"])
    calls = []
    api_key = openai_api_key()

    def request(payload, phase):
        req = Request(
            "https://api.openai.com/v1/responses",
            json.dumps(payload).encode(),
            {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + api_key,
            },
        )
        started = time.monotonic()
        res = {}
        try:
            with urlopen(req, timeout=120) as f:
                res = json.load(f)
            if res.get("status") != "completed":
                raise ValueError("Incomplete response")
            return json.loads(
                next(
                    block["text"]
                    for p in res["output"]
                    for block in p.get("content", [])
                    if block["type"] == "output_text"
                )
            )
        finally:
            calls.append(
                metrics(res.get("usage") or {}, rates, time.monotonic() - started)
                | dict(
                    phase=phase,
                    model=res.get("model", b["model"]),
                    response=res.get("id"),
                )
            )

    error = None
    v = None
    halt = False
    begin = time.monotonic()
    try:
        draft = request(body, "initial")
        candidate = json.loads(json.dumps(draft))
        validate(r, candidate)
        v = candidate
        if v["cards"]:
            v["research"] = "Website review disabled."
            if config.get("research"):
                v["research"] = (
                    "No readable supplier site in the notice. Initial assessment retained."
                )
                try:
                    pages = research(a, v["cards"])
                except (ValueError, OSError):
                    pages = []
                if pages:
                    payload = body | {
                        "input": json.dumps(
                            dict(
                                notice=r,
                                notes=item["notes"],
                                draft=draft,
                                company_pages=pages,
                            ),
                            ensure_ascii=False,
                        )
                    }
                    revised = request(payload, "website")
                    validate(r, revised, pages)
                    revised["research"] = "Reassessed using supplier website text."
                    revised["sources"] = [p["url"] for p in pages]
                    v = revised
    except Exception as exc:
        system_events.record("openai","analysis_failed",code=getattr(exc,"code",None))
        halt = isinstance(exc, OSError)
        if v is None:
            error = str(exc) or "Invalid response"
        else:
            v["research"] = "Website review failed. Initial assessment retained."
            v.setdefault("warnings", []).append(
                str(exc) or "Website review unavailable."
            )
    m = {
        k: (
            sum(c[k] for c in calls)
            if calls and all(c[k] is not None for c in calls)
            else None
        )
        for k in ("input", "output", "cached", "usd")
    }
    m.update(
        halt=halt,
        model=b["model"],
        calls=calls,
        seconds=round(time.monotonic() - begin, 3),
    )
    with db() as c:
        n = c.execute(
            "insert into runs(notice,ocid,raw,result,version,batch,metrics,error,finished_at) values(?,?,?,?,?,?,?,?,?)",
            (
                a["id"],
                a["ocid"],
                json.dumps(a),
                json.dumps(v) if v else None,
                b["model"] + " / " + b["mode"] + " / " + b["skill"] + " / " + ver,
                batch,
                json.dumps(m),
                error,
                now().isoformat(),
            ),
        ).lastrowid
    return publish_run(n)


def publication_state(x):
    v = json.loads(x["result"] or "null") or {}
    saved = json.loads(x["publication"] or "[]")
    return [saved[i] if i < len(saved) else {"state": "unpublished"}
            for i in range(len(v.get("cards", [])))]


def publish_run(n, only=None):
    """Save after SQLite commit, so DB failures never erase a paid AI result."""
    with db() as c:
        x = c.execute("select * from runs where n=?", (n,)).fetchone()
    if x is None:
        raise ValueError("Analysis not found.")
    raw = json.loads(x["raw"])
    result = json.loads(x["result"] or "null") or {}
    cards = result.get("cards", [])
    states = publication_state(x)
    if result.get("review"):
        return row(x)
    if only is not None and not 0 <= only < len(cards):
        raise ValueError("Invalid card.")
    for i, card in enumerate(cards):
        if (only is not None and i != only) or states[i]["state"] in ("saved", "deleted"):
            continue
        try:
            states[i] = opportunity_store.save_card(raw, card, result, x["version"], n, stage(raw))
        except opportunity_store.StoreError as exc:
            system_events.record("mongodb","publication_failed")
            states[i] = {"state": "failed", "error": str(exc)}
        with db() as c:
            c.execute("update runs set publication=? where n=?", (json.dumps(states), n))
    with db() as c:
        return row(c.execute("select * from runs where n=?", (n,)).fetchone())


def remove_opportunity(n, index):
    with db() as c:
        x = c.execute("select * from runs where n=?", (n,)).fetchone()
        if x is None:
            raise ValueError("Analysis not found.")
        states = publication_state(x)
        if not 0 <= index < len(states):
            raise ValueError("Invalid card.")
        state = states[index]
        if state["state"] == "deleted":
            return {"id": state.get("id")}
        if state["state"] != "saved":
            raise ValueError("This card has not been saved to MongoDB.")
        oid = state["id"]
    opportunity_store.delete_card(oid)
    # The same opportunity may have been updated by multiple analyses. Mark all
    # its existing references as deleted, without erasing the analysis history.
    with db() as c:
        matches = c.execute("select n,publication from runs where publication like ?", ("%" + oid + "%",)).fetchall()
        for match in matches:
            states = json.loads(match["publication"])
            for item in states:
                if item.get("id") == oid:
                    item["state"] = "deleted"
            c.execute("update runs set publication=? where n=?", (json.dumps(states), match["n"]))
    return {"id": oid}


def row(x):
    a = json.loads(x["raw"])
    return dict(
        a=a,
        stage=stage(a),
        work_location=work_location(a, json.loads(x["result"] or "null")),
        result=json.loads(x["result"] or "null"),
        note=x["note"],
        version=x["version"],
        n=x["n"],
        metrics=json.loads(x["metrics"] or "null"),
        err=x["error"],
        batch=x["batch"],
        publication=publication_state(x),
    )


# Broad delivery regions use the same code prefixes as the customer website.
HISTORY_REGIONS = {
    "UKC", "UKD", "UKE", "UKF", "UKG", "UKH", "UKI", "UKJ",
    "UKK", "UKL", "UKM", "UKN", "UK", "unknown",
}


def history_results(c, filters):
    """Filter the entire saved history before paging, using the analysis date."""
    def date_filter(key):
        value = filters.get(key) or ""
        if value:
            if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
                raise ValueError("Invalid analysis date.")
            datetime.strptime(value, "%Y-%m-%d")
        return value

    start, end = date_filter("from"), date_filter("to")
    if start and end and start > end:
        raise ValueError("Start date must not be after end date.")
    sector, region = filters.get("sector") or "", filters.get("region") or ""
    if sector and sector not in ALLOWED.values():
        raise ValueError("Invalid sector.")
    if region and region not in HISTORY_REGIONS:
        raise ValueError("Invalid region.")
    outcome = filters.get("outcome", "all")
    if outcome not in ("all", "accepted", "rejected"):
        raise ValueError("Invalid outcome.")
    page = max(1, int(filters.get("page", 1)))
    size = 25
    # Unknown legacy dates remain accessible when no date filter is selected.
    date_expr = "date(coalesce(r.finished_at, b.created))"
    where, args = [], []
    if start:
        where.append(date_expr + " >= ?")
        args.append(start)
    if end:
        where.append(date_expr + " <= ?")
        args.append(end)
    sql = ("select r.*, coalesce(r.finished_at, b.created) as analysed_at "
           "from runs r left join batches b on r.batch=b.id")
    if where:
        sql += " where " + " and ".join(where)
    sql += " order by r.n desc"
    counts = {"all": 0, "accepted": 0, "rejected": 0}
    matches = []
    for rec in c.execute(sql, args):
        result = json.loads(rec["result"] or "null")
        cards = (result or {}).get("cards", [])
        if sector and not any(sector in (card.get("sectors") or []) for card in cards):
            continue
        if region:
            loc = work_location(json.loads(rec["raw"]), result)
            regions = loc["regions"]
            if region == "unknown":
                found = not regions and not loc["countries"]
            elif region == "UK":
                found = "UK" in regions or (not regions and "United Kingdom" in loc["countries"])
            else:
                found = any(code.startswith(region) for code in regions)
            if not found:
                continue
        status = "accepted" if cards else "rejected" if result is not None else "error"
        counts["all"] += 1
        if status != "error":
            counts[status] += 1
        if outcome == "all" or outcome == status:
            matches.append(rec["n"])
    pages = max(1, (len(matches) + size - 1) // size)
    page = min(page, pages)
    ids = matches[(page-1)*size:page*size]
    records = []
    if ids:
        marks = ",".join("?" for _ in ids)
        for rec in c.execute(
            "select r.*, coalesce(r.finished_at, b.created) as analysed_at from runs r "
            "left join batches b on r.batch=b.id where r.n in (" + marks + ") order by r.n desc", ids
        ):
            records.append(row(rec) | {"analysed_at": rec["analysed_at"]})
    return {"rows": records, "counts": counts, "page": page, "pages": pages, "total": len(matches)}


def cost_dashboard(days=30):
    days=int(days)
    if days not in (1,7,30,90,0):
        raise ValueError("Invalid reporting period.")
    cutoff=(now()-timedelta(days=days)).isoformat() if days else ""
    totals={"notices":0,"calls":0,"unpriced":0,"input":0,"cached":0,"output":0,"usd":0.0,"cards":0,"errors":0,"unknown_date":0}
    daily,models={},{}
    with db() as c:
        records=c.execute("select runs.*, batches.created as batch_created, batches.model as batch_model from runs left join batches on runs.batch=batches.id")
        for r in records:
            date=r["finished_at"] or r["batch_created"]
            if not date:
                totals["unknown_date"]+=1
                if days:
                    continue
            elif days and date<cutoff:
                continue
            m=json.loads(r["metrics"] or "null") or {}
            cards=len((json.loads(r["result"] or "null") or {}).get("cards",[]))
            totals["notices"]+=1
            totals["cards"]+=cards
            totals["errors"]+=bool(r["error"])
            group=daily.setdefault(date[:10] if date else "Unknown date", {"usd":0.0,"calls":0,"unpriced":0})
            calls=m.get("calls") or ([m] if m else [])
            if not calls:
                totals["unpriced"]+=1
                group["unpriced"]+=1
            for call in calls:
                model=call.get("model") or m.get("model") or r["batch_model"] or "Unknown"
                model_group=models.setdefault(model,{"calls":0,"usd":0.0,"unpriced":0,"input":0,"cached":0,"output":0})
                totals["calls"]+=1
                group["calls"]+=1
                model_group["calls"]+=1
                for key in ("input","cached","output"):
                    n=call.get(key)
                    if isinstance(n,int) and n>=0:
                        totals[key]+=n
                        model_group[key]+=n
                cost=call.get("usd")
                if isinstance(cost,(int,float)) and cost>=0:
                    for target in (totals,group,model_group):
                        target["usd"]+=cost
                else:
                    for target in (totals,group,model_group):
                        target["unpriced"]+=1
    return {"totals":totals,"daily":[{"date":k,**v} for k,v in sorted(daily.items(),reverse=True)],
            "models":[{"model":k,**v} for k,v in sorted(models.items(),key=lambda item:item[1]["usd"],reverse=True)],
            "days":days}


def action(d):
    op = d["op"]
    if op == "members":
        return admin_members.list_members(d.get("query",""),d.get("state","all"),d.get("page",1),d.get("mode","test"))
    if op == "member_status":
        result=admin_members.set_member_status(d["id"],d["state"])
        system_events.record("admin","company_suspended" if d["state"]=="suspended" else "company_restored","info")
        return result
    if op == "system_events":
        return system_events.read_events(d.get("category","all"),d.get("level","all"),int(d.get("days",7)))
    if op == "traffic_dashboard":
        from traffic_dashboard import report
        return report(d.get("from",""),d.get("to",""))
    if op == "revenue_dashboard":
        from revenue_dashboard import report
        return report(d.get("mode","test"),d.get("days",30))
    if op == "cost_dashboard":
        return cost_dashboard(d.get("days",30))
    if op == "opportunities":
        with lock:
            return opportunity_store.list_cards(d.get("state","all"),d.get("query",""),d.get("page",1))
    if op == "edit_opportunity":
        with lock:
            return opportunity_store.edit_card(d["id"],d["data"])
    if op == "opportunity_lifecycle":
        with lock:
            return opportunity_store.change_lifecycle(d["id"],d["action"],d.get("expiry"))
    if op == "settings":
        return settings()
    if op == "start":
        return {"batch": start(d)}
    if op == "run":
        with lock:
            return invoke(d["batch"], d["index"])
    if op == "publish_card":
        with lock:
            return publish_run(int(d["n"]), int(d["index"]))
    if op == "delete_opportunity":
        with lock:
            return remove_opportunity(int(d["n"]), int(d["index"]))
    with db() as c:
        if op == "note":
            c.execute(
                "update runs set note=? where n=?", (d["note"][:1200], int(d["n"]))
            )
            return {}
        if op == "history_detail":
            n = d.get("n")
            if type(n) is not int or not 0 < n <= 9223372036854775807:
                raise ValueError("Invalid analysis ID.")
            rec = c.execute(
                "select r.*, coalesce(r.finished_at, b.created) as analysed_at from runs r "
                "left join batches b on r.batch=b.id where r.n=?", (n,)
            ).fetchone()
            if rec is None:
                raise ValueError("Analysis not found.")
            return row(rec) | {"analysed_at": rec["analysed_at"]}
        if op == "history":
            if "page" in d:
                return history_results(c, d)
            # Keep the existing internal API shape for older clients.
            return [row(x) for x in c.execute("select * from runs order by n desc")]
        if op == "batch":
            return [
                row(x)
                for x in c.execute(
                    "select * from runs where batch=? order by n", (d["batch"],)
                )
            ]
        if op == "source":
            data = [
                x["raw"]
                for x in json.loads(
                    c.execute(
                        "select source from batches where id=?", (d["batch"],)
                    ).fetchone()[0]
                )
            ]
        elif op == "live":
            data = fetch(now())
        elif op == "demo":
            data = read("../data/FTS-3.json")
        else:
            raise ValueError("Invalid action")
        out = []
        for a in data:
            cache[a["id"]] = a
            old = c.execute(
                "select * from runs where notice=? and json_extract(result,'$.policy')='english-commercial-v2' order by n desc limit 1",
                (a["id"],),
            ).fetchone()
            out.append(
                (row(old) if old else {"work_location": work_location(a)})
                | dict(a=a, stage=stage(a), division=division(a))
            )
        return out


class Handler(BaseHTTPRequestHandler):
    def send(self, b, m, status=200, extra=None):
        self.send_response(status)
        self.send_header("Content-Type", m + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        # no-referrer can cause a same-origin HTML form POST to carry
        # Origin: null. Keep origin information on our own loopback host,
        # without leaking a referrer to external notice links.
        self.send_header("Referrer-Policy", "same-origin")
        for k,v in (extra or {}).items():
            self.send_header(k,v)
        self.end_headers()
        self.wfile.write(b.encode())

    def safe_request(self):
        host=self.headers.get("Host")
        origin=self.headers.get("Origin")
        site=self.headers.get("Sec-Fetch-Site")
        # Some browsers send Origin: null for forms under a restrictive
        # referrer policy. Accept that only with browser-generated proof
        # of same-origin initiation; a sandboxed/cross-site origin remains
        # forbidden. All protected POSTs still require a session + CSRF token.
        same_origin = not origin or origin=="http://127.0.0.1:8741" or (origin=="null" and site=="same-origin")
        return host=="127.0.0.1:8741" and same_origin and site!="cross-site"

    def login_page(self, error="", status=200):
        self.send(Path("admin-login.html").read_text().replace("__ERROR__", '<p class="error">'+error+'</p>' if error else ""), "text/html",status)

    def do_GET(self):
        if not self.safe_request():
            return self.send_error(403)
        if urlsplit(self.path).path not in ("/","/login"):
            return self.send_error(404)
        raw=admin_auth.read_cookie(self.headers.get("Cookie"))
        if not admin_auth.valid(raw):
            return self.login_page()
        self.send(Path("index.html").read_text().replace("__TOKEN__", token), "text/html")

    def do_POST(self):
        if not self.safe_request():
            return self.send_error(403)
        raw=admin_auth.read_cookie(self.headers.get("Cookie"))
        if self.path=="/login":
            try:
                length=int(self.headers.get("Content-Length","0"))
                if not 0<length<=4096:
                    return self.send_error(400)
                form=parse_qs(self.rfile.read(length).decode())
                session,error=admin_auth.login(form.get("username",[""])[0],form.get("password",[""])[0])
            except (ValueError,UnicodeError):
                return self.send_error(400)
            if not session:
                system_events.record("admin","sign_in_failed","warning")
                return self.login_page("Too many attempts. Try again in five minutes." if error=="rate_limited" else "Invalid username or password.",429 if error=="rate_limited" else 401)
            return self.send("","text/plain",303,{"Location":"/","Set-Cookie":f"ot_admin={session}; HttpOnly; SameSite=Strict; Path=/; Max-Age={admin_auth.ttl}"})
        if not admin_auth.valid(raw):
            return self.send(json.dumps({"error":"Admin session expired. Sign in again."}),"application/json",401)
        if self.headers.get("X-Local") != token:
            return self.send_error(403)
        if self.path=="/logout":
            admin_auth.logout(raw)
            return self.send("{}","application/json",extra={"Set-Cookie":"ot_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0"})
        if self.path!="/":
            return self.send_error(404)
        op=""
        try:
            length=int(self.headers.get("Content-Length","0"))
            if not 0<length<=2*1024*1024:
                return self.send_error(400)
            d=json.loads(self.rfile.read(length))
            op=d.get("op","")
            v=action(d)
        except Exception as exc:
            category={"live":"tender","members":"mongodb","member_status":"mongodb","opportunities":"mongodb","edit_opportunity":"mongodb","opportunity_lifecycle":"mongodb","publish_card":"mongodb","delete_opportunity":"mongodb","revenue_dashboard":"mongodb","traffic_dashboard":"mongodb","run":"openai","start":"openai"}.get(op,"admin")
            system_events.record(category,"request_failed",code=getattr(exc,"code",None))
            # Mongo exceptions may contain credentials or topology, never expose them.
            v={"error": ("Database operation failed. Check system events and MongoDB configuration." if category=="mongodb" and not isinstance(exc,(ValueError,opportunity_store.StoreError)) else str(exc) or "Unexpected response")}
        self.send(json.dumps(v), "application/json")


if __name__ == "__main__":
    init()
    print("http://127.0.0.1:8741", flush=True)
    print("Admin username: "+admin_auth.username,flush=True)
    if admin_auth.generated:
        print("Admin password (changes on restart): "+admin_auth.password,flush=True)
    print("Admin is bound to loopback only.",flush=True)
    ThreadingHTTPServer(("127.0.0.1",8741),Handler).serve_forever()
