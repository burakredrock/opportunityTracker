"""UK calendar-day reporting from aggregate counters, never individual visits."""
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo
import math

UK = ZoneInfo("Europe/London")
REGISTER_BITS = 12
REGISTER_COUNT = 1 << REGISTER_BITS
KEYS = ("visitors", "sessions", "pricingVisitors", "pricingSessions")

class Counts:
    def __init__(self):
        self.registers = {key: {} for key in KEYS}
        self.views = 0
        self.pricing_views = 0

    def merge(self, row):
        self.views += int(row.get("pageViews", 0))
        self.pricing_views += int(row.get("pricingViews", 0))
        for metric in KEYS:
            target = self.registers[metric]
            for index, rank in row.get("registers", {}).get(metric, {}).items():
                if isinstance(rank, int) and 1 <= rank <= 33-REGISTER_BITS and index.isdigit() and 0 <= int(index) < REGISTER_COUNT:
                    target[index] = max(target.get(index, 0), rank)

    @staticmethod
    def estimate(registers):
        m = REGISTER_COUNT
        zeros = m-len(registers)
        alpha = 0.7213/(1+1.079/m)
        estimate = alpha*m*m/(zeros+sum(2**(-rank) for rank in registers.values()))
        if zeros and estimate <= 2.5*m:
            estimate = m*math.log(m/zeros)
        return round(estimate)

    def result(self):
        result = {key: self.estimate(self.registers[key]) for key in KEYS}
        # Cardinality estimates cannot exceed the number of recorded page views.
        for key in ("visitors", "sessions"):
            result[key] = min(result[key], self.views)
        for key in ("pricingVisitors", "pricingSessions"):
            result[key] = min(result[key], self.pricing_views)
        return {**result, "pageViews":self.views, "pricingViews":self.pricing_views}

def report(from_date="", to_date="", database=None, now=None):
    now = now or datetime.now(timezone.utc)
    today = now.astimezone(UK).date()
    try:
        last = date.fromisoformat(to_date) if to_date else today
        first = date.fromisoformat(from_date) if from_date else last - timedelta(days=29)
        if first > last or (last-first).days > 365 or last > today:
            raise ValueError
    except (ValueError, TypeError, OverflowError):
        raise ValueError("Choose a valid UK date range of up to 366 days, ending no later than today.")
    if database is None:
        from opportunity_store import collection
        database = collection().database
    totals = Counts()
    daily = {(first + timedelta(days=i)).isoformat(): Counts() for i in range((last-first).days+1)}
    query = {"_id":{"$gte":first.isoformat(),"$lte":last.isoformat()}}
    for row in database.website_traffic_daily.find(query,{"_id":1,"registers":1,"pageViews":1,"pricingViews":1}):
        day = row.get("_id")
        if day not in daily:
            continue
        totals.merge(row)
        daily[day].merge(row)
    return {"from": first.isoformat(), "to": last.isoformat(), "totals": totals.result(),
            "daily": [{"date": day, **counts.result()} for day, counts in sorted(daily.items(), reverse=True)]}
