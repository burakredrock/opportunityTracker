import type { Db } from "mongodb";
import { connect } from "./mongodb";
import { locationIndex, locationOption, normalizeLocation, MAX_SERVICE_AREAS, type LocationRecord, type LocationOption } from "./location-matching";
import { englandRegions } from "./region-access";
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
type CompanyLocations={serviceAreaIds?:string[];serviceAreas?:string;serviceAreaExcludedIds?:string[]};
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
 return ids.flatMap(token=>{const excluded=token.startsWith("!");const row=index.byId.get(excluded?token.slice(1):token);return row?[{...locationOption(row,index),excluded}]:[]});
}
function selectionTokens(raw:string):string[]{
 if(!raw||raw==="all")return [];
 return [...new Set(raw.split(",").filter(x=>/^!?[a-z0-9:-]{1,100}$/i.test(x)))].slice(0,MAX_SERVICE_AREAS);
}
export async function loadLocationSelection(company?:CompanyLocations,raw?:string):Promise<{options:LocationOption[];available:boolean}>{
 try{
  const index=await getLocationCatalog();
  const ids=raw===undefined?[...companyLocationIds(company,index),...(company?.serviceAreaExcludedIds||[]).map(id=>"!"+id)]:selectionTokens(raw).flatMap(id=>index.byId.has(id.replace(/^!/,""))?[id]:idsForName(id,index));
  const regions=englandRegions(index);
  const regionIds=new Set(regions.map(r=>r._id));
  const selected=options([...new Set(ids.flatMap(token=>{
   if(token.startsWith("!"))return [];
   const row=index.byId.get(token);
   return row?regions.filter(r=>r._id===row._id||row.ancestor_ids.includes(r._id)).map(r=>r._id):[];
  }))].filter(id=>regionIds.has(id)),index);
  return {options:selected,available:true};
 }catch{
  return {options:[],available:false};
 }
}
export async function validateServiceAreas(raw:string){
 const index=await getLocationCatalog();
 const submitted=raw?raw.split(","):[];
 const tokens=selectionTokens(raw);
 const selected=options(tokens,index);
 const allowed=new Set(englandRegions(index).map(r=>r._id));
 if(selected.some(x=>x.excluded||!allowed.has(x.id))||submitted.length!==tokens.length||selected.length!==tokens.length||new Set(selected.map(x=>x.id)).size!==selected.length||
   selected.some(x=>x.excluded&&!selected.some(p=>!p.excluded&&x.ancestorIds?.includes(p.id))))throw new Error("Select valid service areas from the location list.");
 return {serviceAreaIds:selected.filter(x=>!x.excluded).map(x=>x.id),serviceAreaExcludedIds:selected.filter(x=>x.excluded).map(x=>x.id),serviceAreas:selected.map(x=>(x.excluded?"Except ":"")+x.name).join(", ")};
}
export async function subscriptionRegions(){
 const index=await getLocationCatalog();
 return englandRegions(index).map(r=>locationOption(r,index));
}
export async function validateSubscriptionRegion(id:string){
 const regions=await subscriptionRegions();
 if(!regions.some(r=>r.id===id))throw new Error("Select one English region.");
 return id;
}
export async function searchLocations(query:string){
 const index=await getLocationCatalog(),q=normalizeLocation(query.slice(0,100));
 const matches=englandRegions(index).flatMap(r=>{
  const names=[normalizeLocation(r.name),...r.search_names.map(normalizeLocation)];
  const score=q?names.some(n=>n===q)?0:names.some(n=>n.startsWith(q))?1:names.some(n=>n.includes(q))?2:99:["country_group","country","region"].includes(r.type)?0:99;
  return score===99?[]:[{r,score}];
 });
 return matches.sort((a,b)=>a.score-b.score||a.r.name.localeCompare(b.r.name)).slice(0,30).map(x=>locationOption(x.r,index));
}

export async function locationTree(){
 const index=await getLocationCatalog();
 return englandRegions(index).map(r=>({...locationOption(r,index),searchNames:r.search_names}));
}
