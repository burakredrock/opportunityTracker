"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ANALYTICS_CHOICE, ANALYTICS_VISITOR, ANALYTICS_SESSION, ANALYTICS_YEAR_MS, isTrafficId, nextTrafficSession, trafficPage } from "@/lib/traffic";

type Choice = "allow"|"deny"|null;
function read(key:string) {
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
}
function readChoice():Choice {
  const choice = read(ANALYTICS_CHOICE);
  return choice && choice.expires > Date.now() && (choice.value === "allow" || choice.value === "deny") ? choice.value : null;
}
function clearIds() {
  localStorage.removeItem(ANALYTICS_VISITOR);
  localStorage.removeItem(ANALYTICS_SESSION);
}
export function AnalyticsSettingsButton() {
  return <button type="button" className="analytics-settings-link" onClick={()=>window.dispatchEvent(new Event("cp-analytics-settings"))}>Cookie settings</button>;
}
export function TrafficAnalytics() {
  const pathname = usePathname();
  const [choice,setChoice] = useState<Choice>(null);
  const [open,setOpen] = useState(false);
  const lastPath = useRef<string|null>(null);
  useEffect(()=>{
    const sync = ()=>{
      const value = readChoice();
      setChoice(value);
      if (value !== "allow") {
        lastPath.current = null;
        try { clearIds(); } catch {}
      }
      if (value === null) setOpen(true);
    };
    const settings = ()=>setOpen(true);
    const storage = (event:StorageEvent)=>{if(event.key === ANALYTICS_CHOICE || event.key === null) sync();};
    sync();
    window.addEventListener("storage",storage);
    window.addEventListener("cp-analytics-settings",settings);
    return ()=>{
      window.removeEventListener("storage",storage);
      window.removeEventListener("cp-analytics-settings",settings);
    };
  },[]);
  const decide = (value:Exclude<Choice,null>)=>{
    try {
      localStorage.setItem(ANALYTICS_CHOICE,JSON.stringify({value,expires:Date.now()+ANALYTICS_YEAR_MS}));
      if (value === "deny") { clearIds(); lastPath.current = null; }
      setChoice(value);
    } catch { setChoice(null); }
    setOpen(false);
  };
  useEffect(()=>{
    if (choice !== "allow" || readChoice() !== "allow" || lastPath.current === pathname) return;
    try {
      const now = Date.now();
      const visitor = read(ANALYTICS_VISITOR);
      const visitorValid = visitor && isTrafficId(visitor.id) && visitor.expires > now;
      const visitorId = visitorValid ? visitor.id : crypto.randomUUID();
      if (!visitorValid) localStorage.setItem(ANALYTICS_VISITOR,JSON.stringify({id:visitorId,expires:now+ANALYTICS_YEAR_MS}));
      const session = nextTrafficSession(visitorValid ? read(ANALYTICS_SESSION) : null,now,()=>crypto.randomUUID());
      localStorage.setItem(ANALYTICS_SESSION,JSON.stringify(session));
      lastPath.current = pathname;
      void fetch("/api/analytics",{method:"POST",headers:{"Content-Type":"application/json"},keepalive:true,body:JSON.stringify({eventId:crypto.randomUUID(),visitorId,sessionId:session.id,page:trafficPage(pathname),consent:true})}).catch(()=>{});
    } catch { /* Analytics must never interrupt browsing. */ }
  },[choice,pathname]);
  if (!open) return null;
  return <aside className="traffic-consent" aria-label="Analytics cookie choices">
    <strong>Optional website analytics</strong>
    <p>Allow us to measure visits and improve the website? We use first-party browser storage and do not record your account or contact details. <a href="/cookie-policy">Cookie policy</a>.</p>
    <div className="traffic-consent-actions">
      <button className="button secondary" type="button" onClick={()=>decide("deny")}>Reject analytics</button>
      <button className="button secondary" type="button" onClick={()=>decide("allow")}>Accept analytics</button>
    </div>
  </aside>;
}
