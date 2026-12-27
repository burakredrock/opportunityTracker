import test from "node:test";
import assert from "node:assert/strict";
import { hasUpcomingWork } from "../lib/opportunities";
import { parseTrafficEvent, nextTrafficSession, trafficPage, SESSION_IDLE_MS, analyticsAllowed } from "../lib/traffic";

test("UK work start calendar dates filter only known past starts for the winner",()=>{
  const now=new Date("2026-07-01T23:30:00Z");
  const raw=(start:string)=>({awards:[{id:"1",suppliers:[{name:"Test Company"}],contractPeriod:{startDate:start}}]});
  assert.equal(hasUpcomingWork(raw("2026-07-01"),"Test Company",now),false);
  assert.equal(hasUpcomingWork(raw("2026-07-02"),"Test Company",now),true);
  assert.equal(hasUpcomingWork(raw("2026-07-03"),"Test Company",now),true);
  assert.equal(hasUpcomingWork(raw("2026-07-01"),"Other Company",now),true);
  assert.equal(hasUpcomingWork({...raw("2026-07-01"),contracts:[{awardID:"1",period:{startDate:"2026-07-03"}}]},"Test Company",now),true);
});
test("analytics validation rejects private paths and unexpected data",()=>{
  const id="12345678-1234-4abc-8def-123456789abc";
  const event={visitorId:id,sessionId:id,page:"/pricing"};
  assert.deepEqual(parseTrafficEvent(event),event);
  assert.equal(parseTrafficEvent({...event,email:"private"}),null);
  assert.equal(parseTrafficEvent({...event,page:"/pricing?email=private"}),null);
  assert.equal(trafficPage("/opportunities/secret-id"),"/opportunities/detail");
  assert.equal(nextTrafficSession({id,lastSeen:0},SESSION_IDLE_MS-1,()=>"new").id,id);
  assert.equal(nextTrafficSession({id,lastSeen:0},SESSION_IDLE_MS,()=>"new").id,"new");
});

test("analytics defaults on but honours prior objections and GPC",()=>{
  assert.equal(analyticsAllowed(null),true);
  assert.equal(analyticsAllowed({value:"deny",expires:0}),false);
  assert.equal(analyticsAllowed({value:"allow"}),true);
  assert.equal(analyticsAllowed(null,true),false);
});
