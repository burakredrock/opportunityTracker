import { createHash } from "node:crypto";
import type { TrafficEvent } from "./traffic";

// HyperLogLog registers store only an aggregate maximum, not a visitor hash or event.
// 4096 registers: typical relative standard error about 1.6%.
export const REGISTER_BITS = 12;
export function trafficRegister(value:string) {
  const word = createHash("sha256").update(value).digest().readUInt32BE(0);
  return {index:word >>> (32-REGISTER_BITS), rank:Math.min(33-REGISTER_BITS,Math.clz32((word << REGISTER_BITS) >>> 0)+1)};
}
export function ukTrafficDay(now:Date) {
  const parts = new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  const part = (name:string)=>parts.find(p=>p.type===name)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export function aggregateTraffic(event:TrafficEvent,now:Date) {
  const day = ukTrafficDay(now);
  const visitor = trafficRegister("visitor:"+event.visitorId);
  const session = trafficRegister("session:"+event.visitorId+":"+event.sessionId);
  const max:Record<string,number> = {
    ["registers.visitors."+visitor.index]:visitor.rank,
    ["registers.sessions."+session.index]:session.rank,
  };
  const inc:Record<string,number> = {pageViews:1};
  if(event.page === "/pricing") {
    max["registers.pricingVisitors."+visitor.index]=visitor.rank;
    max["registers.pricingSessions."+session.index]=session.rank;
    inc.pricingViews=1;
  }
  return {day,update:{$setOnInsert:{created_at:new Date(day+"T00:00:00Z")},$inc:inc,$max:max}};
}
