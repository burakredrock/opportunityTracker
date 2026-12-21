"use client";
import {useEffect,useId,useMemo,useRef,useState,type ReactNode} from "react";
import {MAX_SERVICE_AREAS,normalizeLocation,type LocationOption} from "@/lib/location-matching";
import {locationTokens,locationCheckState,toggleLocation} from "@/lib/location-selection";

let cataloguePromise:Promise<LocationOption[]>|undefined;
function catalogue(){
 if(!cataloguePromise){
  cataloguePromise=fetch("/api/locations?tree=1").then(async r=>{
   if(!r.ok)throw Error("Location list unavailable");
   return (await r.json()).locations as LocationOption[];
  }).catch(e=>{cataloguePromise=undefined;throw e});
 }
 return cataloguePromise;
}
function Check({row,state,onChange}:{row:LocationOption;state:boolean|"mixed";onChange:(v:boolean)=>void}){
 const ref=useRef<HTMLInputElement>(null);
 useEffect(()=>{if(ref.current)ref.current.indeterminate=state==="mixed"},[state]);
 return <label className="location-check" title={row.context}>
  <input ref={ref} type="checkbox" checked={state===true} aria-checked={state==="mixed"?"mixed":state} onChange={e=>onChange(e.target.checked)}/>
  <span>{row.name}</span>
 </label>;
}
export function LocationPicker({label,name,initial=[],selected,onChange,emptyValue="",disabled=false,placeholder="Search UK locations"}:{label:string;name:string;initial?:LocationOption[];selected?:LocationOption[];onChange?:(v:LocationOption[])=>void;emptyValue?:string;disabled?:boolean;placeholder?:string}){
 const id=useId(),[local,setLocal]=useState(initial),[query,setQuery]=useState(""),[open,setOpen]=useState(false),[rows,setRows]=useState<LocationOption[]>([]),[status,setStatus]=useState(""),[expanded,setExpanded]=useState<string[]>([]),[limits,setLimits]=useState<Record<string,number>>({});
 const values=selected??local;
 const update=(next:LocationOption[])=>{
  if(next.length>MAX_SERVICE_AREAS){setStatus("Maximum "+MAX_SERVICE_AREAS+" individual location choices.");return;}
  setStatus("");setLocal(next);onChange?.(next);
 };
 useEffect(()=>{
  if(!open||disabled||rows.length)return;
  let active=true;setStatus("Loading locations…");
  catalogue().then(list=>{if(active){setRows(list);setStatus("");}}).catch(()=>{if(active)setStatus("Location list unavailable. Reopen to try again.");});
  return ()=>{active=false};
 },[open,disabled,rows.length]);
 const {groups,top,byId}=useMemo(()=>{
  const byId=new Map(rows.map(r=>[r.id,r]));
  const regions=rows.filter(r=>r.type==="region"||(r.type==="country"&&r.id!=="uk:country:england"&&!rows.some(c=>c.type==="region"&&c.ancestorIds?.includes(r.id))));
  const regionIds=new Set(regions.map(r=>r.id));
  const top=rows.filter(r=>r.type==="country_group"||(r.type==="country"&&!regionIds.has(r.id)));
  const children=new Map(regions.map(r=>[r.id,[] as LocationOption[]]));
  for(const row of rows){
   const parent=[...(row.ancestorIds||[])].reverse().find(a=>regionIds.has(a));
   if(parent)children.get(parent)!.push(row);
  }
  const sort=(a:LocationOption,b:LocationOption)=>a.name.localeCompare(b.name)||a.context.localeCompare(b.context);
  return {byId,top,groups:regions.sort(sort).map(region=>({region,items:children.get(region.id)!.sort(sort)}))};
 },[rows]);
 const rules=values.map(v=>({...v,...(byId.get(v.id)||{}),excluded:v.excluded}));
 const q=normalizeLocation(query);
 const matches=(x:LocationOption)=>!q||[x.name,x.context,...(x.searchNames||[])].some(s=>normalizeLocation(s).includes(q));
 const visible=groups.map(g=>({...g,visible:q&&!matches(g.region)?g.items.filter(matches):g.items})).filter(g=>!q||matches(g.region)||g.visible.length);
 const change=(row:LocationOption,checked:boolean)=>update(toggleLocation(row,rules,checked));
 const toggleExpanded=(region:string)=>setExpanded(v=>v.includes(region)?v.filter(x=>x!==region):[...v,region]);
 // Use the catalogue's real ancestor IDs for layout, rather than drawing
 // countries and regions as flat siblings. Keep existing region expansion.
 const topIds=new Set(top.map(row=>row.id));
 const parentFor=(row:LocationOption)=>[...(row.ancestorIds||[])].reverse().find(id=>topIds.has(id));
 const visibleTop=top.filter(row=>matches(row)||visible.some(g=>g.region.ancestorIds?.includes(row.id))||
  top.some(child=>child.ancestorIds?.includes(row.id)&&matches(child)));
 const renderGroup = ({region,visible:items}: (typeof visible)[number])=>{
    const show=!!q||expanded.includes(region.id);
    const limit=limits[region.id]||100;
    return <div className="location-tree-group" key={region.id} data-location-branch={region.id}>
     <div className="location-tree-region">
      <button className="location-expand" type="button" aria-label={(show?"Collapse ":"Expand ")+region.name} aria-expanded={show} onClick={()=>{if(q)setQuery("");toggleExpanded(region.id)}}>{show?"▾":"▸"}</button>
      <Check row={region} state={locationCheckState(region,rules)} onChange={v=>{change(region,v);if(v&&!show)setExpanded(x=>[...x,region.id])}}/>
     </div>
     {show&&<div className="location-tree-children">{items.slice(0,limit).map(row=><div className="location-tree-child" key={row.id}><Check row={row} state={locationCheckState(row,rules)} onChange={v=>change(row,v)}/><small>{row.context}</small></div>)}{items.length>limit&&<button className="location-more" type="button" onClick={()=>setLimits(v=>({...v,[region.id]:limit+100}))}>Show more locations ({items.length-limit})</button>}</div>}
    </div>;
   };
 const renderLevel=(parent?:string):ReactNode=><>
  {visibleTop.filter(row=>parentFor(row)===parent).sort((a,b)=>a.name.localeCompare(b.name)).map(row=><div key={row.id} data-location-branch={row.id}>
   <div className="location-tree-region"><span className="location-expand" aria-hidden="true"/><Check row={row} state={locationCheckState(row,rules)} onChange={v=>change(row,v)}/></div>
   <div className="location-tree-children">{renderLevel(row.id)}</div>
  </div>)}
  {visible.filter(g=>parentFor(g.region)===parent).map(renderGroup)}
 </>;
 return <div className="location-picker">
  <label htmlFor={id}>{label}</label>
  {!disabled&&<input type="hidden" name={name} value={locationTokens(values).join(",")||emptyValue}/>}
  {!!values.length&&<div className="location-chips">{values.map(x=><span key={x.id} title={x.context}>{x.excluded?"Except ":""}{x.name}{!disabled&&<button type="button" aria-label={"Remove "+(x.excluded?"exception ":"")+x.name} onClick={()=>update(toggleLocation(rules.find(v=>v.id===x.id)||x,rules,!!x.excluded))}>×</button>}</span>)}</div>}
  <input id={id} value={query} disabled={disabled} placeholder={values.length?"Add a location":placeholder} aria-expanded={open} aria-controls={id+"-list"} autoComplete="off" onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setOpen(true)}} onKeyDown={e=>{if(e.key==="Escape")setOpen(false);if(e.key==="Enter")e.preventDefault()}}/>
  {open&&!disabled&&<div className="location-results location-tree" id={id+"-list"}>
   <div className="location-result-heading"><small role="status">{status||"Select regions or individual locations"}</small><button type="button" onClick={()=>setOpen(false)} aria-label="Close location list">×</button></div>
   {renderLevel()}
   {rows.length>0&&!visible.length&&!top.some(matches)&&<p className="location-empty">No matching locations</p>}
  </div>}
 </div>
}
