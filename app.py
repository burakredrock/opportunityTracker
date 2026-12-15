import re
import os, json, sqlite3, threading, secrets, random, time
from decimal import Decimal
from ai.context import snapshot, version, ALLOWED
from ai.valuation import sectors, valuation
from datetime import datetime, timezone, timedelta
from urllib.request import urlopen, Request
from urllib.parse import urlsplit
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from ai.context import build, read
from pathlib import Path

os.chdir(Path(__file__).parent)
DB = "data/history.db"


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
            raise ValueError("Sayfalama hatası")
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


def validate(r, v):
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

    if not v["reason"].strip() or v["review"] and v["cards"]:
        raise ValueError("Karar tutarsız")
    valid, issues = [], []
    excluded = 0
    for number, card in enumerate(v["cards"], 1):
        prefix = f"Kart {number} · "
        empty = [k for k, value in card.items() if isinstance(value, str) and not value.strip()]
        tags = sectors(card.get("sectors", []))
        card["sectors"] = [tag for tag in tags if tag in ALLOWED.values()]
        if not card["sectors"]:
            excluded += 1
            continue
        card["sale"] = valuation(card["sale"], strings(r), r)
        if empty:
            issues.append(prefix + "Boş alan: " + ", ".join(empty))
            continue
        matches = [n for n in names if " ".join(n.split()).casefold() ==
                   " ".join(card["target"].split()).casefold()]
        if len(matches) != 1:
            issues.append(prefix + "Firma ilandaki tedarikçilerle eşleşmedi: " + card["target"][:120])
            continue
        # Tolerate display whitespace, never substitute a paraphrase for source text.
        quote = card["evidence"].strip()
        if (quote[:1],quote[-1:]) in [('"','"'),('“','”'),("'","'")]:
            quote = quote[1:-1].strip()
        pattern = re.compile(r"\s+".join(re.escape(word) for word in quote.split()),re.I)
        match = next((m for t in strings(r) if (m:=pattern.search(t))),None)
        if not quote or not match:
            issues.append(prefix + "Alıntı başlık veya açıklamada bulunamadı: " + quote[:180])
            continue
        valid.append(card | {"target":matches[0], "evidence":match.group()})
    if issues and not valid:
        raise ValueError(" · ".join(issues))
    if excluded and not valid:
        v.update(reason="İzinli 10 sektöre uyan satış kalemi bulunamadı.", review=False)
    v["cards"] = valid
    v["policy"] = "fixed-sectors-v1"
    if issues:
        v["warnings"] = issues


def migrate():
    with db() as c:
        c.execute(
            "create table if not exists batches(id integer primary key,created text,model text,mode text,skill text,settings text,source text,rates text)"
        )
        cols = {x[1] for x in c.execute("pragma table_info(runs)")}
        for name in ["batch integer", "metrics text", "error text"]:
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
        raise ValueError("Seçim yöntemi geçersiz")
    if limit < 0:
        raise ValueError("Sınır geçersiz")
    return rows[: limit or None]


cache = {}
token = secrets.token_urlsafe()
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
            key for key, raw in c.execute("select id,config from skills order by rowid desc")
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
                    "select distinct notice from runs where json_extract(result,'$.policy')='fixed-sectors-v1'"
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
    if not os.getenv("OPENAI_API_KEY"):
        raise ValueError("OPENAI_API_KEY tanımlı değil")
    cfg = settings()
    if (
        d["model"] not in cfg["models"]
        or d["mode"] not in ("compact", "full")
        or d["skill"] not in cfg["skills"]
    ):
        raise ValueError("Ayarlar geçersiz")
    source = prepare(d)
    if not source or len(source) != d["count"]:
        raise ValueError("Seçim değişti, tekrar deneyin")
    with db() as c:
        config = c.execute(
            "select config from skills where id=?", (d["skill"],)
        ).fetchone()[0]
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
    if config.get("policy") != "fixed-sectors-v1":
        raise ValueError("Eski çalışma. Güncel talimatla tekrar başlatın.")
    ver, body = build(r, item["notes"], b["mode"], config)
    body["model"] = b["model"]
    req = Request(
        "https://api.openai.com/v1/responses",
        json.dumps(body).encode(),
        {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + os.environ["OPENAI_API_KEY"],
        },
    )
    res = {}
    error = None
    v = None
    halt = False
    begin = time.monotonic()
    try:
        with urlopen(req, timeout=120) as f:
            res = json.load(f)
        if res.get("status") != "completed":
            raise ValueError("Yanıt tamamlanamadı")
        candidate = json.loads(
            next(
                block["text"]
                for p in res["output"]
                for block in p.get("content", [])
                if block["type"] == "output_text"
            )
        )
        validate(r, candidate)
        v = candidate
    except Exception as exc:
        # Per-notice output errors are recoverable. Stop on transport/API failures.
        halt = not bool(res)
        error = str(exc) or "Geçersiz yanıt"
    m = metrics(
        res.get("usage") or {}, json.loads(b["rates"]), time.monotonic() - begin
    )
    m.update(halt=halt, model=res.get("model", b["model"]), response=res.get("id"))
    with db() as c:
        n = c.execute(
            "insert into runs(notice,ocid,raw,result,version,batch,metrics,error) values(?,?,?,?,?,?,?,?)",
            (
                a["id"],
                a["ocid"],
                json.dumps(a),
                json.dumps(v) if v else None,
                b["model"] + " / " + b["mode"] + " / " + b["skill"] + " / " + ver,
                batch,
                json.dumps(m),
                error,
            ),
        ).lastrowid
        return row(c.execute("select * from runs where n=?", (n,)).fetchone())


def row(x):
    a = json.loads(x["raw"])
    return dict(
        a=a,
        stage=stage(a),
        result=json.loads(x["result"] or "null"),
        note=x["note"],
        version=x["version"],
        n=x["n"],
        metrics=json.loads(x["metrics"] or "null"),
        err=x["error"],
        batch=x["batch"],
    )


def action(d):
    op = d["op"]
    if op == "settings":
        return settings()
    if op == "start":
        return {"batch": start(d)}
    if op == "run":
        with lock:
            return invoke(d["batch"], d["index"])
    with db() as c:
        if op == "note":
            c.execute(
                "update runs set note=? where n=?", (d["note"][:1200], int(d["n"]))
            )
            return {}
        if op == "history":
            return [
                row(x)
                for x in c.execute("select * from runs order by n desc limit 300")
            ]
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
            raise ValueError("Geçersiz işlem")
        out = []
        for a in data:
            cache[a["id"]] = a
            old = c.execute(
                "select * from runs where notice=? and json_extract(result,'$.policy')='fixed-sectors-v1' order by n desc limit 1",
                (a["id"],),
            ).fetchone()
            out.append(
                (row(old) if old else {})
                | dict(a=a, stage=stage(a), division=division(a))
            )
        return out


class Handler(BaseHTTPRequestHandler):
    def send(self, b, m):
        self.send_response(200)
        self.send_header("Content-Type", m + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(b.encode())

    def do_GET(self):
        if self.headers.get("Host") != "127.0.0.1:8741":
            return self.send_error(403)
        self.send(
            Path("index.html").read_text().replace("__TOKEN__", token), "text/html"
        )

    def do_POST(self):
        if self.headers.get("X-Local") != token:
            return self.send_error(403)
        try:
            v = action(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
        except Exception as e:
            v = {"error": str(e) or "Beklenmeyen yanıt"}
        self.send(json.dumps(v), "application/json")


if __name__ == "__main__":
    init()
    print("http://127.0.0.1:8741", flush=True)
    ThreadingHTTPServer(("127.0.0.1", 8741), Handler).serve_forever()
