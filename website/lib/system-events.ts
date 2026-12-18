import { appendFileSync } from "node:fs";
import { resolve } from "node:path";

type Category = "mongodb"|"stripe"|"resend"|"website";
export function recordEvent(category: Category, action: string, level:"error"|"warning"|"info"="error", code?:number) {
  // Share a local, append-only log with the loopback admin. Never write raw
  // response bodies, message text, user addresses, payment IDs or secrets.
  const event = {at:new Date().toISOString(),source:"website",category,
    action:/^[a-z0-9_-]{1,64}$/.test(action)?action:"operation_failed",level,
    ...(Number.isInteger(code)&&code!>=100&&code!<=599?{code}:{}),
  };
  try {
    appendFileSync(resolve(process.cwd(),"..","data","system-events.jsonl"), JSON.stringify(event)+"\n",{mode:0o600});
  } catch { console.error("[system-event]",JSON.stringify(event)); }
}
