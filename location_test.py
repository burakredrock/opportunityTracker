from work_location import work_location

raw = {
    "parties": [{"address": {"locality": "Wrong City"}}],
    "tender": {"title": "Installation in Edgware", "description": "Work at Edgware depot"},
    "awards": [{"items": [{"deliveryAddresses": [{"region": "UKI", "country": "GB"}]}]}],
}
assert work_location(raw) == {"cities": [], "regions": ["UKI"], "countries": ["United Kingdom"]}
assert work_location(raw, {"work_cities": [
    {"city": "Edgware", "evidence": "Work at Edgware depot"},
    {"city": "Wrong City", "evidence": "Wrong City"},
    {"city": "London", "evidence": "Work at Edgware depot"},
]})["cities"] == ["Edgware"]
raw["awards"][0]["items"][0]["deliveryAddresses"][0]["locality"] = "Barnet"
assert work_location(raw)["cities"] == ["Barnet"]
print("Work location sources verified")
