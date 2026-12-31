"use client";
import {useEffect,useId,useState} from "react";
import {MAX_SERVICE_AREAS,normalizeLocation,type LocationOption} from "@/lib/location-matching";
import {locationTokens} from "@/lib/location-selection";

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
export function LocationPicker({label,name,initial=[],selected,onChange,emptyValue="",disabled=false,placeholder="Search English regions"}:{label:string;name:string;initial?:LocationOption[];selected?:LocationOption[];onChange?:(v:LocationOption[])=>void;emptyValue?:string;disabled?:boolean;placeholder?:string}){
 const id=useId(),[local,setLocal]=useState(initial),[query,setQuery]=useState(""),[open,setOpen]=useState(false),[rows,setRows]=useState<LocationOption[]>([]),[status,setStatus]=useState("");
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
 const q=normalizeLocation(query);
 const visible=rows.filter(row=>!q||[row.name,...(row.searchNames||[])].some(name=>normalizeLocation(name).includes(q)));
 const toggle=(row:LocationOption,checked:boolean)=>update(checked?[...values.filter(v=>v.id!==row.id),row]:values.filter(v=>v.id!==row.id));
 return <div className="location-picker">
  <label htmlFor={id}>{label}</label>
  {!disabled&&<input type="hidden" name={name} value={locationTokens(values).join(",")||emptyValue}/>}
  {!!values.length&&<div className="location-chips">{values.map(x=><span key={x.id} title={x.context}>{x.excluded?"Except ":""}{x.name}{!disabled&&<button type="button" aria-label={"Remove "+(x.excluded?"exception ":"")+x.name} onClick={()=>toggle(x,false)}>×</button>}</span>)}</div>}
  <input id={id} value={query} disabled={disabled} placeholder={values.length?"Add a location":placeholder} aria-expanded={open} aria-controls={id+"-list"} autoComplete="off" onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setOpen(true)}} onKeyDown={e=>{if(e.key==="Escape")setOpen(false);if(e.key==="Enter")e.preventDefault()}}/>
  {open&&!disabled&&<div className="location-results location-tree" id={id+"-list"}>
   <div className="location-result-heading"><small role="status">{status||"Select English regions"}</small><button type="button" onClick={()=>setOpen(false)} aria-label="Close location list">×</button></div>
   {visible.map(row=><div key={row.id} className="location-tree-group"><label className="location-check"><input type="checkbox" checked={values.some(v=>v.id===row.id)} onChange={e=>toggle(row,e.target.checked)}/><span>{row.name}</span></label></div>)}
   {rows.length>0&&!visible.length&&<p className="location-empty">No matching locations</p>}
  </div>}
 </div>
}
