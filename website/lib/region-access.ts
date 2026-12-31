// Subscription geography is independent of supplier preferences and the stored
// evidence. Use only real catalogue IDs; never expand the persisted resolution.
import { locationIndex, normalizeLocation, resolveWorkLocation, type LocationResolution } from "./location-matching";
type Index = ReturnType<typeof locationIndex>;
const names = new Set(["north east england","north west england","yorkshire and the humber","east midlands","west midlands","east of england","greater london","south east england","south west england"]);
export function englandRegions(index: Index) {
  const england = index.records.find(r => r.type === "country" && normalizeLocation(r.name) === "england");
  return england ? index.records.filter(r => r.type === "region" && r.ancestor_ids.includes(england._id) && names.has(normalizeLocation(r.name))).sort((a,b)=>a.name.localeCompare(b.name)) : [];
}
export function workResolution(raw: unknown, index: Index): LocationResolution {
  const stored = (raw as {resolution?: LocationResolution} | null)?.resolution;
  if (stored?.version === 1 && Array.isArray(stored.location_ids) && Array.isArray(stored.match_ids) && Array.isArray(stored.labels) &&
      stored.location_ids.every(id=>index.byId.has(id)) && ["matched","regional","partial","unresolved","unknown"].includes(stored.status)) return stored;
  return resolveWorkLocation(raw,index);
}
export type RegionCoverage = { kind: "wide" | "regional" | "unknown" | "outside"; regionIds: string[] };
export function englandCoverage(resolution: LocationResolution, index: Index, raw?: unknown): RegionCoverage {
  const regions = englandRegions(index);
  const england = index.records.find(r=>r.type==="country" && normalizeLocation(r.name)==="england");
  const uk = index.records.find(r=>r.type==="country_group" && normalizeLocation(r.name)==="united kingdom");
  const direct = resolution.location_ids.map(id=>index.byId.get(id)).filter(r=>r!==undefined);
  const wide = direct.some(r=>r._id===england?._id || r._id===uk?._id);
  if(wide) return {kind:"wide",regionIds:regions.map(r=>r._id)};
  const ids = regions.filter(region=>direct.some(r=>r._id===region._id || r.ancestor_ids.includes(region._id))).map(r=>r._id);
  if(ids.length) return {kind:"regional",regionIds:ids};
  if(direct.length) {
    // Known English work without a region assignment remains visible as unknown.
    if(direct.some(r=>r.ancestor_ids.includes(england?._id||""))) return {kind:"unknown",regionIds:regions.map(r=>r._id)};
    return {kind:"outside",regionIds:[]};
  }
  // The resolver may leave ambiguous cities unresolved even with explicit
  // country evidence. Never publish an explicitly non-English-only record.
  const countries = (raw as {countries?:unknown}|null)?.countries;
  if(Array.isArray(countries)) {
    const stated=countries.filter((v):v is string=>typeof v==="string"&&!!v.trim()).map(normalizeLocation);
    if(stated.length && stated.every(n=>["scotland","wales","northern ireland"].includes(n))) return {kind:"outside",regionIds:[]};

  }
  const codes=(raw as {regions?:unknown}|null)?.regions;
  if(Array.isArray(codes)&&codes.length&&codes.every(c=>typeof c==="string"&&/^UK[LMN]/i.test(c))) return {kind:"outside",regionIds:[]};
  return {kind:"unknown",regionIds:regions.map(r=>r._id)};
}
