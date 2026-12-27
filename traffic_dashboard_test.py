import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from traffic_dashboard import report, Counts
from traffic_migrate import rollup, register

class TrafficReportTest(unittest.TestCase):
    def test_merge_and_dedup_days(self):
        rows = [
            {"_id":"2026-07-01","pageViews":1,"registers":{"visitors":{"1":2},"sessions":{"5":1}}},
            {"_id":"2026-07-02","pageViews":3,"pricingViews":3,"registers":{
                "visitors":{"1":2,"2":1},"sessions":{"5":1,"6":2,"7":1},
                "pricingVisitors":{"1":2,"2":1},"pricingSessions":{"5":1,"6":2,"7":1}}},
        ]
        def find(query, projection):
            self.assertEqual(query,{"_id":{"$gte":"2026-07-01","$lte":"2026-07-02"}})
            self.assertNotIn("visitor_id",projection)
            return rows
        db=SimpleNamespace(website_traffic_daily=SimpleNamespace(find=find))
        data=report("2026-07-01","2026-07-02",db,datetime(2026,7,3,tzinfo=timezone.utc))
        self.assertEqual(data["totals"],{"visitors":2,"sessions":3,"pageViews":4,"pricingVisitors":2,"pricingSessions":3,"pricingViews":3})
        self.assertEqual(data["daily"][0]["pageViews"],3)
        self.assertEqual(data["daily"][1]["pageViews"],1)
    def test_range_validation(self):
        with self.assertRaises(ValueError):
            report("2026-12-10","2026-12-09")
    def test_merge_max_not_sum(self):
        counts=Counts()
        counts.merge({"pageViews":1,"registers":{"visitors":{"5":2}}})
        counts.merge({"pageViews":1,"registers":{"visitors":{"5":4}}})
        self.assertEqual(counts.registers["visitors"],{"5":4})
        self.assertEqual(counts.result()["visitors"],1)
        self.assertEqual(counts.result()["pageViews"],2)
    def test_legacy_rollup_keeps_only_registers(self):
        rows=[{"visitor_id":"visitor-old","session_id":"session-old","page":"/pricing","created_at":datetime(2026,7,1,23,30,tzinfo=timezone.utc)}]
        updates=rollup(rows)
        self.assertEqual(list(updates),["2026-07-02"])
        update=updates["2026-07-02"]
        self.assertEqual(update["$inc"],{"pageViews":1,"pricingViews":1})
        self.assertEqual(len(update["$max"]),4)
        self.assertNotIn("visitor-old",str(update))
        self.assertNotIn("session-old",str(update))
        self.assertEqual(register("visitor:12345678-1234-4abc-8def-123456789abc"),("1454",1))
if __name__=="__main__":
    unittest.main()
