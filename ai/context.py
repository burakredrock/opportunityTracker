import json, hashlib
from pathlib import Path

P = Path(__file__).parent


def read(f):
    return json.loads((P / f).read_text())


def snapshot():
    return dict(
        skills=[f.read_text() for f in sorted((P / "skills").glob("*.md"))],
        examples={
            d["name"]: read("examples/" + d["code"] + ".json")
            for d in read("annual.json")[:10]
        },
        schema=read("output.json"),
    )


def version(cfg):
    return hashlib.sha256(json.dumps(cfg, ensure_ascii=False).encode()).hexdigest()[:12]


def build(record, feedback, mode="compact", config=None):
    cfg = config or snapshot()
    parts = list(cfg["skills"])
    for name, cases in cfg["examples"].items():
        if mode == "compact":
            cases = [cases[0], cases[5], cases[8]]
        lines = [
            (
                c["title"] + " → " + c["hypothesis"]
                if c["type"] == "candidate"
                else c["type"] + " " + c["case"]
            )
            for c in cases
            if c.get("notice") != record["id"]
        ]
        parts.append(name + "\n" + "\n".join(lines))
    inst = "\n\n".join(parts)
    schema = cfg["schema"]
    return version([inst, schema]), dict(
        instructions=inst,
        input=json.dumps(dict(notice=record, notes=feedback), ensure_ascii=False),
        text={
            "format": dict(
                type="json_schema", name="analysis", strict=True, schema=schema
            )
        },
        store=False,
    )
