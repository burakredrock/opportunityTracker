export const ANALYTICS_CHOICE = "cp_analytics_choice";
export const ANALYTICS_VISITOR = "cp_analytics_visitor";
export const ANALYTICS_SESSION = "cp_analytics_session";
export const ANALYTICS_YEAR_MS = 365 * 86400000;
export const SESSION_IDLE_MS = 30 * 60000;
export const TRAFFIC_PAGES = ["/", "/pricing", "/opportunities", "/opportunities/detail", "/dashboard", "/login", "/register", "/other"] as const;
type TrafficPage = typeof TRAFFIC_PAGES[number];
export type TrafficEvent = {visitorId:string;sessionId:string;page:TrafficPage};
export function trafficPage(path:string):TrafficPage {
  if (path.startsWith("/opportunities/")) return "/opportunities/detail";
  if (path.startsWith("/dashboard/")) return "/dashboard";
  return TRAFFIC_PAGES.find(p => p === path) ?? "/other";
}
export function isTrafficId(value:unknown):value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
}
export function parseTrafficEvent(value:unknown):TrafficEvent|null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string,unknown>;
  if (Object.keys(v).length !== 3 || !isTrafficId(v.visitorId) || !isTrafficId(v.sessionId) || !TRAFFIC_PAGES.some(p => p === v.page)) return null;
  return {visitorId:v.visitorId,sessionId:v.sessionId,page:v.page as TrafficPage};
}
export function nextTrafficSession(previous:unknown, now:number, createId:()=>string) {
  const p = previous as {id?:unknown;lastSeen?:unknown}|null;
  const reuse = p && isTrafficId(p.id) && typeof p.lastSeen === "number" && now >= p.lastSeen && now - p.lastSeen < SESSION_IDLE_MS;
  return {id:reuse ? p.id as string : createId(),lastSeen:now};
}

// Honour existing rejections even after the former consent expiry.
export function analyticsAllowed(choice:unknown, globalPrivacyControl=false):boolean {
  return !globalPrivacyControl && !(choice && typeof choice === "object" && (choice as {value?:unknown}).value === "deny");
}
