"""Annotate model estimates. Preserve ranges and flag concerns for human review."""

from math import isfinite

BANDS = [
    (0, "Micro"),
    (2000, "Small"),
    (10000, "Medium"),
    (50000, "Large"),
    (250000, "Enterprise"),
    (1000000, "Major"),
]


def band(value):
    return next(label for floor, label in reversed(BANDS) if value >= floor)


def valuation(sale, texts, record):
    sale = dict(sale)
    notes = []
    low, high = sale.get("low"), sale.get("high")
    if sale.get("kind") in ("commercial", "scenario") or low is None:
        sale["confidence"] = "low" if sale.get("kind") != "unknown" else "unknown"
    valid = all(
        type(n) in (float, int) and 0 <= n <= 1e15 and isfinite(n) for n in (low, high)
    )
    if valid and low <= high and high > 0:
        sale.update(min_gbp=low, max_gbp=high)
        first, last = band(low), band(high)
        sale["band"] = first if first == last else first + " – " + last
        ceilings = [
            p[k]
            for group in ("awards", "contracts")
            for row in record.get(group) or []
            for p in [row.get("value") or {}]
            if p.get("currency") == "GBP"
            for k in ("amount", "amountGross")
            if isinstance(p.get(k), (float, int)) and p[k] > 0
        ]
        if ceilings and (low in ceilings or high in ceilings or high >= max(ceilings)):
            notes.append("Check the estimate against the main contract value.")
    elif low is not None or high is not None:
        notes.append(
            "Check the model's range. The bounds are incomplete or inconsistent."
        )
    if sale.get("kind") in ("quoted", "estimate", "scenario"):
        q = " ".join((sale.get("quote") or "").split()).casefold()
        if not q or not any(q in " ".join(t.split()).casefold() for t in texts):
            notes.append("Pricing excerpt not verified. Treat the range as indicative.")
    if notes:
        sale["confidence"] = "low"
        sale["warnings"] = notes
    return sale
