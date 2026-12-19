import json, tempfile, threading, http.client, urllib.parse
from pathlib import Path
from datetime import datetime, timezone
import mongomock
import app, admin_members, system_events
from admin_security import AdminAuth

with tempfile.TemporaryDirectory() as tmp:
    system_events.EVENT_PATH=Path(tmp)/"events.jsonl"
    app.DB=tmp+"/test.db"; app.init()
    app.admin_auth=AdminAuth("operator","test-password-long-enough")
    server=app.ThreadingHTTPServer(("127.0.0.1",8741),app.Handler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    def request(method,path="/",headers=None,body=None):
        connection=http.client.HTTPConnection("127.0.0.1",8741)
        connection.request(method,path,body,headers or {})
        response=connection.getresponse()
        result=(response.status,dict(response.getheaders()),response.read().decode())
        connection.close()
        return result
    try:
        status,login_headers,html=request("GET")
        assert login_headers["Referrer-Policy"]=="same-origin"
        assert status==200 and "Operator sign in" in html and app.token not in html
        assert "Operator sign in" in request("GET","/?run=1")[2]
        assert request("POST", headers={"X-Local":app.token}, body='{"op":"history_detail","n":1}')[0]==401
        assert request("POST",headers={"X-Local":app.token},body='{"op":"settings"}')[0]==401
        payload=urllib.parse.urlencode(dict(username="operator",password=app.admin_auth.password))
        assert request("POST","/login",headers={"Origin":"null","Sec-Fetch-Site":"cross-site"},body=payload)[0]==403
        assert request("POST","/login",headers={"Origin":"null"},body=payload)[0]==403
        assert request("POST","/login",headers={"Origin":"http://bad.example","Sec-Fetch-Site":"same-origin"},body=payload)[0]==403
        # Regression: restrictive referrer policy can set Origin: null on
        # a genuine same-origin navigation. Real browsers provide Fetch Metadata.
        status,headers,_=request("POST","/login",headers={"Origin":"null","Sec-Fetch-Site":"same-origin"},body=payload)
        assert status==303 and "HttpOnly" in headers["Set-Cookie"] and "SameSite=Strict" in headers["Set-Cookie"]
        cookie=headers["Set-Cookie"].split(";")[0]
        assert "Admin workspace" in request("GET",headers={"Cookie":cookie})[2]
        assert "Admin workspace" in request("GET","/?run=1",headers={"Cookie":cookie})[2]
        assert request("POST",headers={"Cookie":cookie},body='{"op":"settings"}')[0]==403
        auth={"Cookie":cookie,"X-Local":app.token}
        assert request("POST",headers=auth|{"Origin":"http://bad.example"},body='{"op":"settings"}')[0]==403
        d=json.loads(request("POST",headers=auth|{"Origin":"http://127.0.0.1:8741","Sec-Fetch-Site":"same-origin"},body='{"op":"settings"}')[2]);assert "models" in d
        assert request("POST",headers=auth|{"Origin":"null","Sec-Fetch-Site":"same-origin"},body='{"op":"settings"}')[0]==200
        assert request("POST",headers=auth|{"Origin":"null","Sec-Fetch-Site":"cross-site"},body='{"op":"settings"}')[0]==403
        assert request("POST","/logout",headers=auth)[0]==200
        assert request("POST",headers=auth,body='{"op":"settings"}')[0]==401
        for _ in range(5): assert request("POST","/login",body="username=operator&password=bad")[0]==401
        assert request("POST","/login",body=payload)[0]==429
    finally: server.shutdown();server.server_close()
    db=mongomock.MongoClient().test
    now=datetime.now(timezone.utc)
    db.companies.insert_one(dict(_id="company-1",name="Example",status="test_active",revision=0,createdAt=now,plan="starter",members=[dict(email="test@example.invalid",role="admin",userId="user1",inviteHash="secret")]))
    db.users.insert_one(dict(_id="test@example.invalid",companyId="company-1",firstName="Test",emailVerifiedAt=now,lastLoginAt=now,passwordHash="secret"))
    db.sessions.insert_one(dict(_id="session",email="test@example.invalid"))
    db.billing.insert_one(dict(_id="test:company-1",status="active",plan="starter",paid=True,customerId="secret"))
    data=admin_members.list_members("example",db=db)
    assert data["total"]==1 and data["rows"][0]["members"][0]["verified"] and data["rows"][0]["billing"]["paid"]
    assert "secret" not in json.dumps(data)
    admin_members.set_member_status("company-1","suspended",db)
    assert db.sessions.count_documents({})==0 and db.companies.find_one({"_id":"company-1"})["status"]=="suspended"
    assert db.billing.find_one({})["status"]=="active"
    assert admin_members.list_members(state="suspended",db=db)["total"]==1
    admin_members.set_member_status("company-1","test_active",db)
    system_events.record("mongodb","publication_failed")
    events=system_events.read_events("mongodb","error",7)
    assert events["total"]==1 and events["rows"][0]["action"]=="publication_failed"
    assert system_events.read_events("admin","warning",7)["total"]==6
    print("Admin authentication, CSRF, rate limit, member suspension, billing isolation and system events OK")
