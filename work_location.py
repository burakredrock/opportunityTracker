"""Extract delivery locations, never the buyer's or supplier's registered address."""
import re


def city_name(value):
    if not isinstance(value, str):
        return None
    value = " ".join(value.split())
    if 2 <= len(value) <= 64 and all(c.isalpha() or c in " -'’." for c in value):
        return value
    return None


def work_location(raw, result=None):
    cities, regions, countries = set(), set(), set()

    def visit(node):
        if isinstance(node, list):
            for child in node:
                visit(child)
        elif isinstance(node, dict):
            for key, value in node.items():
                if key in ("deliveryAddresses", "deliveryAddress"):
                    for address in value if isinstance(value, list) else [value]:
                        if not isinstance(address, dict):
                            continue
                        city = city_name(address.get("locality"))
                        if city:
                            cities.add(city)
                        code = address.get("region")
                        if isinstance(code, str) and re.fullmatch(r"UK[A-Z0-9]{0,3}", code):
                            regions.add(code)
                        if address.get("country") == "GB" or address.get("countryName") == "United Kingdom":
                            countries.add("United Kingdom")
                elif key not in ("suppliers", "buyer", "parties", "documents"):
                    visit(value)

    for key in ("tender", "awards", "contracts"):
        visit(raw.get(key))
    # AI may extract a city from explicit project text, but its excerpt must appear
    # in the original scope, with the city literally present. Not a geocoder.
    tender = raw.get("tender") or {}
    sources = [tender.get("title"), tender.get("description")]
    sources += [x.get("description") for x in tender.get("lots") or []]
    scope = [" ".join(s.split()).casefold() for s in sources if isinstance(s, str)]
    for claim in (result or {}).get("work_cities") or []:
        if not isinstance(claim, dict):
            continue
        city = city_name(claim.get("city"))
        quote = claim.get("evidence")
        if not city or not isinstance(quote, str):
            continue
        quote = " ".join(quote.split()).casefold()
        if re.search(r"(?<!\w)" + re.escape(city.casefold()) + r"(?!\w)", quote) and any(quote in s for s in scope):
            cities.add(city)
    return {"cities": sorted(cities), "regions": sorted(regions), "countries": sorted(countries)}
