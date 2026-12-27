"""Date-filtered, consented first-party website analytics (UK calendar days)."""
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

UK = ZoneInfo("Europe/London")

class Counts:
    def __init__(self):
        self.visitors = set()
        self.sessions = set()
        self.views = 0
        self.pricing_visitors = set()
        self.pricing_sessions = set()
        self.pricing_views = 0

    def add(self, visitor, session, page):
        self.visitors.add(visitor)
        self.sessions.add((visitor, session))
        self.views += 1
        if page == "/pricing":
            self.pricing_visitors.add(visitor)
            self.pricing_sessions.add((visitor, session))
            self.pricing_views += 1

    def result(self):
        return {"visitors": len(self.visitors), "sessions": len(self.sessions),
                "pageViews": self.views, "pricingVisitors": len(self.pricing_visitors),
                "pricingSessions": len(self.pricing_sessions), "pricingViews": self.pricing_views}

def report(from_date="", to_date="", database=None, now=None):
    now = now or datetime.now(timezone.utc)
    today = now.astimezone(UK).date()
    try:
        last = date.fromisoformat(to_date) if to_date else today
        first = date.fromisoformat(from_date) if from_date else last - timedelta(days=29)
        if first > last or (last-first).days > 365 or last > today:
            raise ValueError
        start = datetime.combine(first, time.min, UK).astimezone(timezone.utc)
        end = datetime.combine(last + timedelta(days=1), time.min, UK).astimezone(timezone.utc)
    except (ValueError, TypeError, OverflowError):
        raise ValueError("Choose a valid UK date range of up to 366 days, ending no later than today.")
    if database is None:
        from opportunity_store import collection
        database = collection().database
    totals = Counts()
    daily = {first + timedelta(days=i): Counts() for i in range((last-first).days+1)}
    query = {"created_at": {"$gte": start, "$lt": end}}
    for row in database.website_traffic.find(query, {"_id":0, "visitor_id":1, "session_id":1, "page":1, "created_at":1}):
        stamp = row.get("created_at")
        visitor, session = row.get("visitor_id"), row.get("session_id")
        if not isinstance(stamp, datetime) or not isinstance(visitor,str) or not isinstance(session,str):
            continue
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=timezone.utc)
        day = stamp.astimezone(UK).date()
        if day not in daily:
            continue
        totals.add(visitor,session,row.get("page"))
        daily[day].add(visitor,session,row.get("page"))
    return {"from": first.isoformat(), "to": last.isoformat(), "totals": totals.result(),
            "daily": [{"date": day.isoformat(), **counts.result()} for day, counts in sorted(daily.items(), reverse=True)]}
