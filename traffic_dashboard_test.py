import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from traffic_dashboard import report

class TrafficReportTest(unittest.TestCase):
    def test_dedup_and_uk_day(self):
        rows = [
            {"visitor_id":"a","session_id":"s1","page":"/","created_at":datetime(2026,7,1,22,50)},
            {"visitor_id":"a","session_id":"s1","page":"/pricing","created_at":datetime(2026,7,1,23,5)},
            {"visitor_id":"a","session_id":"s2","page":"/pricing","created_at":datetime(2026,7,2,11)},
            {"visitor_id":"b","session_id":"s3","page":"/pricing","created_at":datetime(2026,7,2,12)},
        ]
        def find(query, projection):
            self.assertEqual(query["created_at"]["$gte"],datetime(2026,6,30,23,tzinfo=timezone.utc))
            self.assertEqual(query["created_at"]["$lt"],datetime(2026,7,2,23,tzinfo=timezone.utc))
            return rows
        db = SimpleNamespace(website_traffic=SimpleNamespace(find=find))
        data = report("2026-07-01","2026-07-02",db,datetime(2026,7,3,tzinfo=timezone.utc))
        self.assertEqual(data["totals"],{"visitors":2,"sessions":3,"pageViews":4,"pricingVisitors":2,"pricingSessions":3,"pricingViews":3})
        self.assertEqual(data["daily"][0]["pageViews"],3)
        self.assertEqual(data["daily"][1]["pageViews"],1)
    def test_range_validation(self):
        with self.assertRaises(ValueError):
            report("2026-12-10","2026-12-09")
if __name__ == "__main__":
    unittest.main()
