import json, hashlib
from pathlib import Path

P = Path(__file__).parent


def read(f):
    return json.loads((P / f).read_text())


ALLOWED = read("sectors.json")


def snapshot():
    schema = read("output.json")
    schema["properties"]["cards"]["items"]["properties"]["sectors"]["items"]["enum"] = (
        list(ALLOWED.values())
    )
    return dict(
        skills=[f.read_text() for f in sorted((P / "skills").glob("*.md"))],
        examples={
            name: read("examples/" + code + ".json") for code, name in ALLOWED.items()
        },
        schema=schema,
        policy="english-commercial-v2",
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
                "Possible: " + c["title"] + " → " + c["hypothesis"]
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
