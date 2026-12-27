"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ANALYTICS_CHOICE, ANALYTICS_VISITOR, ANALYTICS_SESSION, ANALYTICS_YEAR_MS, analyticsAllowed, isTrafficId, nextTrafficSession, trafficPage } from "@/lib/traffic";

function read(key:string) {
  return JSON.parse(localStorage.getItem(key) || "null");
}
function enabled() {
  try {
    return analyticsAllowed(read(ANALYTICS_CHOICE),(navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl === true);
  } catch { return false; }
}
function clearIds() {
  localStorage.removeItem(ANALYTICS_VISITOR);
  localStorage.removeItem(ANALYTICS_SESSION);
}
const changeEvent = "cp-analytics-settings";
function subscribe(sync:()=>void) {
  const storage=(e:StorageEvent)=>{if(e.key===ANALYTICS_CHOICE||e.key===null)sync();};
  window.addEventListener("storage",storage);
  window.addEventListener(changeEvent,sync);
  return ()=>{window.removeEventListener("storage",storage);window.removeEventListener(changeEvent,sync);};
}
export function AnalyticsSettingsButton() {
  const [active,setActive]=useState<boolean|null>(null);
  useEffect(()=>{const sync=()=>setActive(enabled());sync();return subscribe(sync);},[]);
  const toggle=()=>{
    try {
      if (enabled()) {
        localStorage.setItem(ANALYTICS_CHOICE,JSON.stringify({value:"deny"}));
        clearIds();
      } else {
        localStorage.removeItem(ANALYTICS_CHOICE);
      }
      window.dispatchEvent(new Event(changeEvent));
    } catch { setActive(false); }
  };
  const gpc = typeof navigator !== "undefined" && (navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl === true;
  return <div className="analytics-settings">
    <p>We use first-party visit statistics to improve the website. <a href="/cookie-policy">Analytics details</a>.</p>
    <button type="button" className="analytics-settings-link" disabled={active===null||gpc} onClick={toggle}>
      {active===null?"Analytics settings":active?"Turn off analytics":gpc?"Analytics off (browser preference)":"Turn on analytics"}
    </button>
  </div>;
}
export function TrafficAnalytics() {
  const pathname=usePathname();
  const [active,setActive]=useState(false);
  const lastPath=useRef<string|null>(null);
  useEffect(()=>{
    const sync=()=>{
      const value=enabled();
      setActive(value);
      if(!value){lastPath.current=null;try{clearIds();}catch{}}
    };
    sync();
    return subscribe(sync);
  },[]);
  useEffect(()=>{
    if(!active||!enabled()||lastPath.current===pathname)return;
    try{
      const now=Date.now();
      const visitor=read(ANALYTICS_VISITOR);
      const visitorValid=visitor&&isTrafficId(visitor.id)&&visitor.expires>now;
      const visitorId=visitorValid?visitor.id:crypto.randomUUID();
      if(!visitorValid)localStorage.setItem(ANALYTICS_VISITOR,JSON.stringify({id:visitorId,expires:now+ANALYTICS_YEAR_MS}));
      const session=nextTrafficSession(visitorValid?read(ANALYTICS_SESSION):null,now,()=>crypto.randomUUID());
      localStorage.setItem(ANALYTICS_SESSION,JSON.stringify(session));
      lastPath.current=pathname;
      void fetch("/api/analytics",{method:"POST",headers:{"Content-Type":"application/json"},keepalive:true,body:JSON.stringify({visitorId,sessionId:session.id,page:trafficPage(pathname)})}).catch(()=>{});
    }catch{/* Analytics must never interrupt browsing. */}
  },[active,pathname]);
  return null;
}
