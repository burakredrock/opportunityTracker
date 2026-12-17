"""Copy contact information only from the actual award supplier identified by a card."""
from urllib.parse import urlsplit


def _text(value):
    return value.strip() if isinstance(value, str) and value.strip() else None


def _name(value):
    return " ".join(str(value or "").split()).casefold()


def _web(value):
    value = _text(value)
    if not value:
        return None
    try:
        url = urlsplit(value if "://" in value else "https://" + value)
        _ = url.port  # reject malformed URLs
        return url.geturl() if url.scheme in ("http", "https") and url.hostname and not url.username and not url.password else None
    except ValueError:
        return None


def contractor_contact(raw, card):
    target = _name(card.get("target"))
    if not target:
        return None
    winners = [
        s for a in raw.get("awards") or [] for s in a.get("suppliers") or []
        if _name(s.get("name")) == target
    ]
    if not winners:
        return None
    ids = {s["id"] for s in winners if s.get("id")}
    if len(ids) > 1:
        return None
    parties = [
        p for p in raw.get("parties") or []
        if (p.get("id") in ids if ids else _name(p.get("name")) == target)
        and _name(p.get("name")) == target
        and ("supplier" in (p.get("roles") or []) or (not p.get("roles") and p.get("id") in ids))
    ]
    if len(parties) != 1:
        return None
    party = parties[0]
    point = party.get("contactPoint") or {}
    details = party.get("details") or {}
    contact = {key: _text(point.get(key)) for key in ("name", "email", "telephone", "faxNumber")}
    contact["url"] = _web(point.get("url"))
    return {
        "company_name": party.get("name"),
        "party_id": party.get("id"),
        "contact_point": {k: v for k, v in contact.items() if v},
        "website": _web(details.get("url") or party.get("url")),
    }
