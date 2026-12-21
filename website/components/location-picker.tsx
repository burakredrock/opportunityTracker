"use client";
import {useEffect,useId,useState} from "react";
import {MAX_SERVICE_AREAS,type LocationOption} from "@/lib/location-matching";
export function LocationPicker({label,name,initial=[],selected,onChange,emptyValue="",disabled=false,placeholder="Search UK locations"}:{label:string;name:string;initial?:LocationOption[];selected?:LocationOption[];onChange?:(v:LocationOption[])=>void;emptyValue?:string;disabled?:boolean;placeholder?:string}){
 const id=useId(),[local,setLocal]=useState(initial),[query,setQuery]=useState(""),[open,setOpen]=useState(false),[results,setResults]=useState<LocationOption[]>([]),[status,setStatus]=useState("");
 const values=selected??local;
 const update=(next:LocationOption[])=>{setLocal(next);onChange?.(next)};
 useEffect(()=>{
  if(!open||disabled)return;
  const controller=new AbortController();
  setResults([]);setStatus("Loading locations…");
  const timer=setTimeout(async()=>{
   try{
    const response=await fetch("/api/locations?q="+encodeURIComponent(query),{signal:controller.signal});
    if(!response.ok)throw new Error();
    const data=await response.json();
    if(!controller.signal.aborted){setResults(data.locations);setStatus(data.locations.length?"":"No matching locations");}
   }catch{if(!controller.signal.aborted)setStatus("Location list unavailable. Try again.");}
  },180);
  return ()=>{clearTimeout(timer);controller.abort()};
 },[open,query,disabled]);
 return <div className="location-picker">
  <label htmlFor={id}>{label}</label>
  {!disabled&&<input type="hidden" name={name} value={values.map(x=>x.id).join(",")||emptyValue}/>}
  {values.length>0&&<div className="location-chips">{values.map(x=><span key={x.id} title={x.context}>{x.name}{!disabled&&<button type="button" aria-label={"Remove "+x.name} onClick={()=>update(values.filter(v=>v.id!==x.id))}>×</button>}</span>)}</div>}
  <input id={id} value={query} disabled={disabled} placeholder={values.length?"Add a location":placeholder} aria-expanded={open} aria-controls={id+"-list"} autoComplete="off" onFocus={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setOpen(true)}} onKeyDown={e=>{if(e.key==="Escape")setOpen(false);if(e.key==="Enter")e.preventDefault()}}/>
  {open&&!disabled&&<div className="location-results" id={id+"-list"}><div className="location-result-heading"><small>{status||"Select locations"}</small><button type="button" onClick={()=>setOpen(false)} aria-label="Close location list">×</button></div>{results.map(x=><button key={x.id} type="button" disabled={values.some(v=>v.id===x.id)||values.length>=MAX_SERVICE_AREAS} onClick={()=>{update([...values,x]);setQuery("");setOpen(false)}}><strong>{x.name}</strong><small>{x.context}</small></button>)}</div>}
  {values.length>=MAX_SERVICE_AREAS&&<small>Maximum {MAX_SERVICE_AREAS} locations.</small>}
 </div>
}
