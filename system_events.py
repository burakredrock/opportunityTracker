"""Local structured operational events. Never record raw provider responses or credentials."""
import json
import os
from pathlib import Path
from datetime import datetime, timezone, timedelta
from collections import deque
import re

EVENT_PATH = Path(__file__).resolve().parent / "data" / "system-events.jsonl"
CATEGORIES = {"openai","tender","mongodb","stripe","resend","admin","website"}


def record(category, action, level="error", code=None):
    if category not in CATEGORIES or level not in ("error","warning","info"):
        return
    event = dict(at=datetime.now(timezone.utc).isoformat(),source="admin",category=category,
                 action=action if re.fullmatch(r"[a-z0-9_-]{1,64}",action) else "operation_failed",
                 level=level)
    if isinstance(code,int) and 100<=code<=599:
        event["code"]=code
    try:
        fd=os.open(EVENT_PATH,os.O_CREAT|os.O_APPEND|os.O_WRONLY,0o600)
        with os.fdopen(fd,"a") as f:
            f.write(json.dumps(event)+"\n")
    except OSError:
        print("[system-event]",json.dumps(event),flush=True)


def read_events(category="all", level="all", days=7):
    if category not in CATEGORIES|{"all"} or level not in ("all","error","warning","info") or days not in (1,7,30):
        raise ValueError("Invalid event filter.")
    cutoff=datetime.now(timezone.utc)-timedelta(days=days)
    recent=deque(maxlen=250)
    total=0
    if EVENT_PATH.exists():
        with EVENT_PATH.open() as f:
            for line in f:
                try:
                    event=json.loads(line)
                    date=datetime.fromisoformat(event["at"].replace("Z","+00:00"))
                    if date<cutoff or (category!="all" and event["category"]!=category) or (level!="all" and event["level"]!=level):
                        continue
                    recent.append(event);total+=1
                except (ValueError,KeyError,TypeError,AttributeError):
                    continue
    return {"rows":sorted(recent,key=lambda r:r["at"],reverse=True),"total":total}
