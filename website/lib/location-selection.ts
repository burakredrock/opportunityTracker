// Selection rules are separate from the evidence-based opportunity resolver.
// A full region uses one inclusion rule; individual deselections use exclusions.
import type { LocationOption } from "./location-matching";

export const locationTokens=(options:LocationOption[])=>options.map(x=>(x.excluded?"!":"")+x.id);
export const isWithin=(child:LocationOption,parent:LocationOption)=>child.id===parent.id||!!child.ancestorIds?.includes(parent.id);
export function checkedLocation(row:LocationOption,rules:LocationOption[]):boolean{
 const path=[...(row.ancestorIds||[]),row.id];
 for(let i=path.length-1;i>=0;i--){
  const rule=rules.find(x=>x.id===path[i]);
  if(rule)return !rule.excluded;
 }
 return false;
}
export function locationCheckState(row:LocationOption,rules:LocationOption[]):boolean|"mixed"{
 const checked=checkedLocation(row,rules);
 return rules.some(r=>r.id!==row.id&&isWithin(r,row)&&!!r.excluded===checked)?"mixed":checked;
}
export function toggleLocation(row:LocationOption,rules:LocationOption[],check:boolean):LocationOption[]{
 const retained=rules.filter(r=>!isWithin(r,row));
 // An inherited selection does not need a duplicate rule for a child.
 if(checkedLocation(row,retained)===check)return retained;
 return [...retained,{...row,excluded:!check}];
}
export function matchesLocationOptions(n:{locationMatchIds?:string[];locationPaths?:string[][]},rules:LocationOption[]){
 if(!rules.length)return true;
 if(!rules.some(x=>x.excluded))return rules.some(x=>n.locationMatchIds?.includes(x.id));
 const paths=n.locationPaths?.length?n.locationPaths:[n.locationMatchIds||[]];
 return paths.some(path=>{
  const relevant=rules.filter(r=>path.includes(r.id)).sort((a,b)=>(b.ancestorIds?.length||0)-(a.ancestorIds?.length||0));
  return !!relevant.length&&!relevant[0].excluded;
 });
}
