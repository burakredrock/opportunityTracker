import type { Db } from "mongodb";
import { connect } from "./mongodb";
import { locationIndex, locationOption, normalizeLocation, parseLocationIds, MAX_SERVICE_AREAS, type LocationRecord, type LocationOption } from "./location-matching";
type Index=ReturnType<typeof locationIndex>;
let cache:{expires:number;promise:Promise<Index>}|undefined;
export async function getLocationCatalog(db?:Db):Promise<Index>{
 if(cache&&cache.expires>Date.now())return cache.promise;
 const promise=(async()=>{
  const database=db??(await connect()).db(process.env.MONGODB_DATABASE||"opportunity_tracker");
  const rows=await database.collection<LocationRecord>("locations").find({}, {projection:{_id:1,name:1,type:1,ancestor_ids:1,search_names:1},maxTimeMS:5000}).toArray();
  if(!rows.length)throw new Error("Location catalogue unavailable");
  return locationIndex(rows);
 })();
 cache={expires:Date.now()+300000,promise};
 promise.catch(()=>{if(cache?.promise===promise)cache=undefined});
 return promise;
}
type CompanyLocations={serviceAreaIds?:string[];serviceAreas?:string};
function idsForName(name:string,index:Index):string[]{
 const n=normalizeLocation(name);
 const options=index.byName.get(n)||[];
 if(n==="london"||n==="greater london"){const broad=(index.byName.get("greater london")||[]).find(r=>r.type==="region");if(broad)return [broad._id]}
 return options.length===1?[options[0]._id]:[];
}
export function companyLocationIds(company:CompanyLocations|undefined,index:Index):string[]{
 if(!company)return [];
 if(Array.isArray(company.serviceAreaIds))return company.serviceAreaIds.filter(id=>index.byId.has(id));
 return [...new Set((company.serviceAreas||"").split(/[,;\n]/).flatMap(s=>idsForName(s,index)))].slice(0,MAX_SERVICE_AREAS);
}
function options(ids:string[],index:Index):LocationOption[]{
 return ids.flatMap(id=>{const row=index.byId.get(id);return row?[locationOption(row,index)]:[]});
}
export async function loadLocationSelection(company?:CompanyLocations,raw?:string):Promise<{options:LocationOption[];available:boolean}>{
 try{
  const index=await getLocationCatalog();
  const ids=raw===undefined?companyLocationIds(company,index):raw==="all"?[]:parseLocationIds(raw).flatMap(id=>index.byId.has(id)?[id]:idsForName(id,index));
  const selected=options([...new Set(ids)],index);
  return {options:selected,available:true};
 }catch{
  return {options:(raw===undefined?company?.serviceAreaIds||[]:parseLocationIds(raw)).map(id=>({id,name:id,context:"Location catalogue unavailable"})),available:false};
 }
}
export async function validateServiceAreas(raw:string){
 const index=await getLocationCatalog();
 const submitted=raw?raw.split(","):[];
 const ids=parseLocationIds(raw);
 if(submitted.length!==ids.length||ids.some(id=>!index.byId.has(id)))throw new Error("Select valid service areas from the location list.");
 return {serviceAreaIds:ids,serviceAreas:options(ids,index).map(x=>x.name).join(", ")};
}
export async function searchLocations(query:string){
 const index=await getLocationCatalog(),q=normalizeLocation(query.slice(0,100));
 const matches=index.records.flatMap(r=>{
  const names=[normalizeLocation(r.name),...r.search_names.map(normalizeLocation)];
  const score=q?names.some(n=>n===q)?0:names.some(n=>n.startsWith(q))?1:names.some(n=>n.includes(q))?2:99:["country_group","country","region"].includes(r.type)?0:99;
  return score===99?[]:[{r,score}];
 });
 return matches.sort((a,b)=>a.score-b.score||a.r.name.localeCompare(b.r.name)).slice(0,30).map(x=>locationOption(x.r,index));
}
