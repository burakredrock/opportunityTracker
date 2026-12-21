export type LocationRecord = {_id:string; name:string; type:string; ancestor_ids:string[]; search_names:string[]};
export type LocationOption = {id:string; name:string; context:string; ancestorIds?:string[]; type?:string; searchNames?:string[]; excluded?:boolean};
export type LocationResolution = {version:1; location_ids:string[]; match_ids:string[]; labels:string[]; status:"matched"|"regional"|"partial"|"unresolved"|"unknown"; unresolved:string[]; evidence_source?:string; evidence_text?:string};
export const MAX_SERVICE_AREAS=30;
export const normalizeLocation=(v:string)=>v.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().trim();
const uniq=<T,>(v:T[])=>[...new Set(v)];
const strings=(v:unknown):string[]=>Array.isArray(v)?v.filter((x):x is string=>typeof x==="string"&&!!x.trim()).map(x=>x.trim()):[];
const placeTypes=new Set(["city","town","settlement"]);
// UK NUTS geography (Eurostat 2022, pp. 130–135). Subregional codes
// are mapped only to named administrative areas that can be identified in
// our dictionary; other codes fall back to their known NUTS1 parent.
const REGION:Record<string,string>={UKC:"North East England",UKD:"North West England",UKE:"Yorkshire and the Humber",UKF:"East Midlands",UKG:"West Midlands",UKH:"East of England",UKI:"Greater London",UKJ:"South East England",UKK:"South West England",UKL:"Wales",UKM:"Scotland",UKN:"Northern Ireland"};
const SUB:Record<string,{label:string;areas?:string[]}>={
 UKC2:{label:"Northumberland and Tyne and Wear"}, UKC23:{label:"Sunderland",areas:["Sunderland"]},
 UKD11:{label:"West Cumbria"}, UKD12:{label:"East Cumbria"}, UKD3:{label:"Greater Manchester"},UKD4:{label:"Lancashire",areas:["Lancashire"]},UKD42:{label:"Blackpool",areas:["Blackpool"]},UKD47:{label:"Chorley and West Lancashire",areas:["Chorley","West Lancashire"]},UKD7:{label:"Merseyside"},
 UKE31:{label:"Barnsley, Doncaster and Rotherham",areas:["Barnsley","Doncaster","Rotherham"]},UKE4:{label:"West Yorkshire"},
 UKF14:{label:"Nottingham",areas:["City of Nottingham"]},UKF2:{label:"Leicestershire, Rutland and Northamptonshire"},UKF22:{label:"Leicestershire and Rutland",areas:["Leicestershire","Rutland"]},
 UKG1:{label:"Herefordshire, Worcestershire and Warwickshire"},UKG12:{label:"Worcestershire",areas:["Worcestershire"]},UKG31:{label:"Birmingham",areas:["Birmingham"]},UKG33:{label:"Coventry",areas:["Coventry"]},UKG37:{label:"Sandwell",areas:["Sandwell"]},UKG39:{label:"Wolverhampton",areas:["City of Wolverhampton"]},
 UKH14:{label:"Suffolk",areas:["Suffolk"]},UKH15:{label:"Norwich and East Norfolk",areas:["Norfolk"]},UKH16:{label:"North and West Norfolk",areas:["Norfolk"]},UKH23:{label:"Hertfordshire",areas:["Hertfordshire"]},UKH3:{label:"Essex"},UKH31:{label:"Southend-on-Sea",areas:["Southend-on-Sea"]},UKH32:{label:"Thurrock",areas:["Thurrock"]},
 UKI31:{label:"Camden and City of London",areas:["Camden","City and County of the City of London"]},UKI4:{label:"Inner London – East"},UKI41:{label:"Hackney and Newham",areas:["Hackney","Newham"]},UKI52:{label:"Barking and Dagenham and Havering",areas:["Barking and Dagenham","Havering"]},UKI62:{label:"Croydon",areas:["Croydon"]},UKI74:{label:"Harrow and Hillingdon",areas:["Harrow","Hillingdon"]},
 UKJ1:{label:"Berkshire, Buckinghamshire and Oxfordshire"},UKJ11:{label:"Berkshire"},UKJ2:{label:"Surrey, East and West Sussex"},UKJ3:{label:"Hampshire and Isle of Wight"},UKJ34:{label:"Isle of Wight",areas:["Isle of Wight"]},UKJ4:{label:"Kent"},UKJ41:{label:"Medway",areas:["Medway"]},
 UKK1:{label:"Gloucestershire, Wiltshire and Bristol/Bath area"},UKK12:{label:"Bath and North East Somerset, North Somerset and South Gloucestershire",areas:["Bath and North East Somerset","North Somerset","South Gloucestershire"]},UKK13:{label:"Gloucestershire",areas:["Gloucestershire"]},UKK15:{label:"Wiltshire",areas:["Wiltshire"]},UKK23:{label:"Somerset",areas:["Somerset"]},UKK3:{label:"Cornwall and Isles of Scilly",areas:["Cornwall","Isles of Scilly"]},UKK30:{label:"Cornwall and Isles of Scilly",areas:["Cornwall","Isles of Scilly"]},UKK41:{label:"Plymouth",areas:["City of Plymouth"]},UKK42:{label:"Torbay",areas:["Torbay"]},UKK43:{label:"Devon",areas:["Devon"]},
 UKL11:{label:"Isle of Anglesey",areas:["Sir Ynys Mon - Isle of Anglesey"]},UKL12:{label:"Gwynedd",areas:["Gwynedd - Gwynedd"]},UKL13:{label:"Conwy and Denbighshire",areas:["Conwy - Conwy","Sir Ddinbych - Denbighshire"]},UKL14:{label:"South West Wales"},UKL15:{label:"Central Valleys"},UKL17:{label:"Bridgend and Neath Port Talbot",areas:["Pen-y-bont ar Ogwr - Bridgend","Castell-nedd Port Talbot - Neath Port Talbot"]},UKL23:{label:"Flintshire and Wrexham",areas:["Sir y Fflint - Flintshire","Wrecsam - Wrexham"]},
};
export const NUTS_SOURCE="https://ec.europa.eu/eurostat/documents/3859598/15193590/KS-GQ-22-010-EN-N.pdf/82e738dc-fe63-6594-8b2c-1b131ab3f877";
export function locationIndex(records:LocationRecord[]){
 const byId=new Map(records.map(r=>[r._id,r]));
 const byName=new Map<string,LocationRecord[]>();
 for(const r of records) for(const n of uniq([normalizeLocation(r.name),...r.search_names].map(normalizeLocation))) {
  const list=byName.get(n)||[];list.push(r);byName.set(n,list);
 }
 return {records,byId,byName};
}
type Index=ReturnType<typeof locationIndex>;
export function locationOption(r:LocationRecord,index:Index):LocationOption{
 const parents=r.ancestor_ids.map(x=>index.byId.get(x)).filter((x):x is LocationRecord=>!!x&&x._id!=="uk");
 const labels=uniq(parents.map(x=>x.name)).filter(x=>x!==r.name);
 const kind=({country_group:"Nationwide",country:"Country",region:"Region",county_or_unitary:"County / unitary authority",district_or_borough:"District / borough",city:"City",town:"Town",settlement:"Settlement"} as Record<string,string>)[r.type]||r.type;
 return {id:r._id,name:r.name,context:[kind,...labels.slice(-2)].join(" · "),ancestorIds:r.ancestor_ids,type:r.type};
}
export function parseLocationIds(v:unknown):string[]{
 if(typeof v!=="string"||v==="all"||!v)return [];
 return uniq(v.split(",").filter(x=>x.length<=100&&/^[a-z0-9:-]+$/i.test(x))).slice(0,MAX_SERVICE_AREAS);
}
export function matchesLocations(n:{locationMatchIds?:string[]},selected:string[]){
 return !selected.length||selected.some(x=>n.locationMatchIds?.includes(x));
}
export function resolveWorkLocation(raw:unknown,index:Index):LocationResolution{
 const loc=raw&&typeof raw==="object"?raw as Record<string,unknown>:{};
 const cities=strings(loc.cities),codes=strings(loc.regions).map(x=>x.toUpperCase()),countries=strings(loc.countries);
 const resolved:LocationRecord[]=[],labels:string[]=[],unresolved:string[]=[];
 let regional=false;
 const add=(r:LocationRecord,label?:string)=>{resolved.push(r);if(label)labels.push(label)};
 const admin=(name:string,ancestor?:string)=> (index.byName.get(normalizeLocation(name))||[]).filter(r=>!placeTypes.has(r.type)&&(!ancestor||r._id===ancestor||r.ancestor_ids.includes(ancestor)));
 const regionFor=(code:string)=>{
  const name=REGION[code.slice(0,3)];if(!name)return undefined;
  // Greater London has separate region and county entries; region is the canonical broad identifier.
  return admin(name).find(r=>r.type==="region"||r.type==="country");
 };
 const specific=codes.filter(c=>c!=="UK");
 const contexts=specific.map(regionFor).filter((x):x is LocationRecord=>!!x);
 for(const name of cities){
  // The London populated-place point lies in Westminster; a generic "London"
  // notice does not establish a Westminster work site.
  const candidates=normalizeLocation(name)==="mount vernon hospital"?[index.byId.get("os:place:osgb4000000074541727")].filter((r):r is LocationRecord=>!!r):normalizeLocation(name)==="london"?admin("Greater London").filter(r=>r.type==="region"):(index.byName.get(normalizeLocation(name))||[]).filter(r=>placeTypes.has(r.type));
  const contextual=contexts.length?candidates.filter(r=>contexts.some(c=>r._id===c._id||r.ancestor_ids.includes(c._id))):candidates;
  if(contextual.length===1)add(contextual[0],name);
  else unresolved.push(name);
 }
 const cityResolved=[...resolved];
 for(const code of specific){
  const r=regionFor(code);if(!r){unresolved.push(code);continue;}
  // A known city in this region already supplies precise work-location evidence,
  // so a broad supplementary code is not an independent additional site.
  if(specific.filter(c=>regionFor(c)?._id===r._id).length===1&&cityResolved.some(x=>x._id===r._id||x.ancestor_ids.includes(r._id)))continue;
  const sub=SUB[code];
  const areas=(sub?.areas||[]).map(n=>admin(n,r._id)).filter(x=>x.length===1).map(x=>x[0]);
  if(areas.length&&areas.length===sub?.areas?.length){areas.forEach(x=>add(x));labels.push(sub.label)}
  else {add(r,sub?.label||r.name+(code.length>3?" ("+code+")":""));regional=true;}
 }
 if(!resolved.length&&!unresolved.length){
  if(codes.includes("UK")||countries.some(c=>normalizeLocation(c)==="united kingdom")){
   const r=index.byId.get("uk");if(r)add(r,"United Kingdom");else unresolved.push("United Kingdom");
  }else for(const n of countries){const a=admin(n).filter(r=>r.type==="country");if(a.length===1)add(a[0],a[0].name);else unresolved.push(n)}
 }
 const location_ids=uniq(resolved.map(r=>r._id)),match_ids=uniq(resolved.flatMap(r=>[r._id,...r.ancestor_ids]));
 // London/Greater London are equivalent at the broad region level; the
 // City of London borough remains distinct. Do not expand other regions to cities.
 const london=index.byName.get("greater london")||[];
 if(london.some(r=>match_ids.includes(r._id))){
  for(const r of [...london,...(index.byName.get("london")||[]).filter(r=>r.type==="city")])if(!match_ids.includes(r._id))match_ids.push(r._id);
 }
 return {version:1,location_ids,match_ids,labels:uniq(labels),unresolved:uniq(unresolved),status:location_ids.length?(unresolved.length?"partial":regional?"regional":"matched"):unresolved.length?"unresolved":"unknown"};
}
