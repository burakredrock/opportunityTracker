import test from "node:test";
import assert from "node:assert/strict";
import { aggregateTraffic, trafficRegister } from "../lib/traffic-aggregate";

test("rollup stores only bounded aggregate register updates and daily counts",()=>{
  const id="12345678-1234-4abc-8def-123456789abc";
  const event={visitorId:id,sessionId:id,page:"/pricing"} as const;
  const result=aggregateTraffic(event,new Date("2026-07-01T23:30:00Z"));
  assert.equal(result.day,"2026-07-02");
  assert.deepEqual(result.update.$inc,{pageViews:1,pricingViews:1});
  assert.equal(Object.keys(result.update.$max).length,4);
  assert.ok(!JSON.stringify(result).includes(id));
  const home=aggregateTraffic({...event,page:"/"},new Date("2026-07-01T23:30:00Z"));
  assert.deepEqual(home.update.$inc,{pageViews:1});
  for(const [key,rank] of Object.entries(home.update.$max)){
    assert.equal(result.update.$max[key],rank);
    assert.ok(rank>=1&&rank<=21);
  }
  assert.deepEqual(trafficRegister("visitor:"+id),{index:1454,rank:1});
});
