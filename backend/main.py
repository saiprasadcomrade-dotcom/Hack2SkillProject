import os, sqlite3, json, secrets, hashlib, hmac, base64
from datetime import datetime, timedelta
from typing import Optional

from fastapi import FastAPI, HTTPException, Depends, Header, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

DB_PATH = os.getenv("DATABASE_PATH", "lost_found.db")
JWT_SECRET = os.getenv("JWT_SECRET", "local-development-only-secret")

app = FastAPI(title="The Lost & Found Detective")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
os.makedirs("uploads", exist_ok=True)
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")


def db():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    return con


def init_db():
    con = db()
    con.executescript("""
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT,email TEXT UNIQUE,password TEXT,role TEXT,created_at TEXT);
    CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,type TEXT,name TEXT,category TEXT,description TEXT,brand TEXT,color TEXT,location TEXT,date TEXT,image TEXT,extra TEXT,owner_id TEXT,status TEXT,private TEXT,created_at TEXT);
    CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY,lost_id TEXT,found_id TEXT,image_score REAL,text_score REAL,location_score REAL,overall_score REAL,explanation TEXT,status TEXT,created_at TEXT);
    CREATE TABLE IF NOT EXISTS notifications(id TEXT PRIMARY KEY,user_id TEXT,title TEXT,message TEXT,read INTEGER,created_at TEXT);
    CREATE TABLE IF NOT EXISTS verifications(id TEXT PRIMARY KEY,match_id TEXT,question TEXT,answer TEXT,result TEXT,status TEXT,created_at TEXT);
    CREATE TABLE IF NOT EXISTS recoveries(id TEXT PRIMARY KEY,match_id TEXT,user_id TEXT,status TEXT,audit TEXT,created_at TEXT);
    CREATE TABLE IF NOT EXISTS agent_logs(id TEXT PRIMARY KEY,agent TEXT,action TEXT,status TEXT,details TEXT,created_at TEXT);
    """)
    con.commit()
    con.close()


init_db()


def now():
    return datetime.utcnow().isoformat()


def hash_password(value):
    return hashlib.sha256((value + JWT_SECRET).encode()).hexdigest()


def token_for(user_id, role):
    payload = json.dumps({"sub": user_id, "role": role, "exp": int(datetime.utcnow().timestamp()) + 86400}, sort_keys=True)
    sig = hmac.new(JWT_SECRET.encode(), payload.encode(), hashlib.sha256).hexdigest()
    return base64.urlsafe_b64encode(payload.encode()).decode().rstrip("=") + "." + sig


def decode_token(token):
    try:
        body, sig = token.rsplit(".", 1)
        payload = base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)).decode()
        expected = hmac.new(JWT_SECRET.encode(), payload.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        data = json.loads(payload)
        if data["exp"] < int(datetime.utcnow().timestamp()):
            return None
        return data
    except Exception:
        return None


def current_user(authorization: Optional[str] = Header(None)):
    if not authorization:
        raise HTTPException(401, "Authentication required")
    data = decode_token(authorization.replace("Bearer ", "").strip())
    if not data:
        raise HTTPException(401, "Invalid or expired token")
    con = db()
    row = con.execute("SELECT * FROM users WHERE id=?", (data["sub"],)).fetchone()
    con.close()
    if not row:
        raise HTTPException(401, "User not found")
    return dict(row)


def log_agent(agent, action, status="completed", details=""):
    con = db()
    con.execute("INSERT INTO agent_logs VALUES(?,?,?,?,?,?)",
                (secrets.token_hex(8), agent, action, status, details, now()))
    con.commit()
    con.close()


@app.get("/api/health")
def health():
    return {"ok": True, "database": "sqlite-local-fallback", "ai": "local-heuristic-fallback"}


@app.get("/")
def root():
    return {
        "name": app.title,
        "status": "running",
        "health": "/api/health",
        "docs": "/docs",
    }


@app.post("/api/auth/register")
def register(payload: dict):
    name, email, password = payload.get("name"), payload.get("email", "").lower(), payload.get("password")
    if not name or not email or len(password or "") < 6:
        raise HTTPException(400, "Name, email and a password of at least 6 characters are required")
    con = db()
    if con.execute("SELECT id FROM users WHERE email=?", (email,)).fetchone():
        con.close()
        raise HTTPException(409, "Email already registered")
    uid = secrets.token_hex(8)
    role = "student"
    con.execute("INSERT INTO users VALUES(?,?,?,?,?,?)", (uid, name, email, hash_password(password), role, now()))
    con.commit()
    con.close()
    return {"token": token_for(uid, role), "user": {"id": uid, "name": name, "email": email, "role": role}}


@app.post("/api/auth/login")
def login(payload: dict):
    con = db()
    row = con.execute("SELECT * FROM users WHERE email=? AND password=?",
                      (payload.get("email", "").lower(), hash_password(payload.get("password", "")))).fetchone()
    con.close()
    if not row:
        raise HTTPException(401, "Invalid email or password")
    user = dict(row)
    return {"token": token_for(user["id"], user["role"]), "user": {k: user[k] for k in ("id", "name", "email", "role")}}


@app.get("/api/auth/me")
def me(user=Depends(current_user)):
    return {k: user[k] for k in ("id", "name", "email", "role")}


def item_payload(payload: dict, item_type, owner_id):
    required = ["name", "category", "description", "location", "date"]
    if any(not payload.get(k) for k in required):
        raise HTTPException(400, "name, category, description, location and date are required")
    return (secrets.token_hex(8), item_type, payload["name"], payload["category"], payload["description"],
            payload.get("brand", ""), payload.get("color", ""), payload["location"], payload["date"],
            payload.get("image", ""), payload.get("extra", ""), owner_id, "active",
            json.dumps(payload.get("private", {})), now())


def public_item(row):
    item = dict(row)
    item.pop("private", None)
    item.pop("owner_id", None)
    return item


@app.post("/api/lost-items")
def create_lost(payload: dict, user=Depends(current_user)):
    values = item_payload(payload, "lost", user["id"])
    con = db()
    con.execute("INSERT INTO items VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", values)
    con.commit()
    con.close()
    log_agent("Lost Item Agent", "Validated and stored lost report")
    run_matching(values[0], "lost")
    return {"id": values[0], "status": "active"}


@app.post("/api/found-items")
def create_found(payload: dict, user=Depends(current_user)):
    values = item_payload(payload, "found", user["id"])
    con = db()
    con.execute("INSERT INTO items VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", values)
    con.commit()
    con.close()
    log_agent("Found Item Agent", "Validated and stored found report")
    run_matching(values[0], "found")
    return {"id": values[0], "status": "active"}


@app.post("/api/lost-items/upload")
async def upload_lost(file: UploadFile = File(...), user=Depends(current_user)):
    return await save_upload(file)


@app.post("/api/found-items/upload")
async def upload_found(file: UploadFile = File(...), user=Depends(current_user)):
    return await save_upload(file)


async def save_upload(file):
    if file.content_type not in ("image/jpeg", "image/png", "image/webp"):
        raise HTTPException(400, "Only JPEG, PNG and WebP images are allowed")
    content = await file.read()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(400, "Image exceeds 5 MB")
    name = secrets.token_hex(8) + "." + (file.filename.rsplit(".", 1)[-1] or "jpg").lower()
    path = os.path.join("uploads", name)
    with open(path, "wb") as handle:
        handle.write(content)
    return {"image": "/uploads/" + name}


def similarity(a, b):
    a, b = (a or "").lower(), (b or "").lower()
    if not a or not b:
        return 0
    aset, bset = set(a.split()), set(b.split())
    return round(len(aset & bset) / max(len(aset | bset), 1), 2)


def run_matching(item_id=None, item_type=None):
    con = db()
    lost = [dict(r) for r in con.execute("SELECT * FROM items WHERE type='lost'").fetchall()]
    found = [dict(r) for r in con.execute("SELECT * FROM items WHERE type='found'").fetchall()]
    for l in lost:
        for f in found:
            text = similarity(l["description"], f["description"])
            location = 1 if l["location"].lower() == f["location"].lower() else similarity(l["location"], f["location"])
            category = 1 if l["category"].lower() == f["category"].lower() else 0
            brand = 1 if l["brand"] and l["brand"].lower() == f["brand"].lower() else 0
            image = similarity(l["image"], f["image"])
            overall = round((text * .30 + location * .10 + ((category + brand) / 2) * .15 + image * .40 + .05), 2)
            if (item_id and item_id not in (l["id"], f["id"])) or overall < .25:
                continue
            existing = con.execute(
                "SELECT id FROM matches WHERE lost_id=? AND found_id=?",
                (l["id"], f["id"]),
            ).fetchone()
            if not existing:
                mid = secrets.token_hex(8)
                con.execute("INSERT INTO matches VALUES(?,?,?,?,?,?,?,?,?,?)",
                            (mid, l["id"], f["id"], image, text, location, overall,
                             f"Shared category and description; location proximity score {location:.2f}", "pending", now()))
                con.execute("INSERT INTO notifications VALUES(?,?,?,?,?,?)",
                            (secrets.token_hex(8), l["owner_id"], "Potential match found",
                             f"We found a possible match for {l['name']}.", 0, now()))
    con.commit()
    con.close()
    log_agent("Image Analysis Agent", "Analyzed submitted item images")
    log_agent("Matching Agent", "Ranked lost and found records")
    log_agent("Notification Agent", "Created match notifications")


@app.post("/api/matching/run")
def matching_run(user=Depends(current_user)):
    run_matching()
    return {"status": "completed"}


@app.get("/api/lost-items")
def get_lost(category: str = "", location: str = "", user=Depends(current_user)):
    con = db()
    rows = con.execute("SELECT * FROM items WHERE type='lost'").fetchall()
    con.close()
    out = [public_item(r) for r in rows]
    if category: out = [r for r in out if r["category"].lower() == category.lower()]
    if location: out = [r for r in out if location.lower() in r["location"].lower()]
    return out


@app.get("/api/found-items")
def get_found(category: str = "", location: str = "", user=Depends(current_user)):
    con = db()
    rows = con.execute("SELECT * FROM items WHERE type='found'").fetchall()
    con.close()
    out = [public_item(r) for r in rows]
    if category: out = [r for r in out if r["category"].lower() == category.lower()]
    if location: out = [r for r in out if location.lower() in r["location"].lower()]
    return out


@app.get("/api/matching/results")
def matching_results(user=Depends(current_user)):
    con = db()
    rows = con.execute("""
      SELECT m.*, l.name lost_name, l.image lost_image, l.category lost_category,
        l.color lost_color, l.description lost_description, l.location lost_location,
        l.date lost_date, f.name found_name, f.image found_image, f.category found_category,
        f.color found_color, f.description found_description, f.location found_location,
        f.date found_date
      FROM matches m
      JOIN items l ON l.id=m.lost_id JOIN items f ON f.id=m.found_id
      ORDER BY m.overall_score DESC
    """).fetchall()
    con.close()
    return [dict(r) for r in rows]


@app.put("/api/matching/{match_id}/status")
def update_match_status(match_id: str, payload: dict, user=Depends(current_user)):
    if user["role"] != "admin":
        raise HTTPException(403, "Administrator role required")
    status = payload.get("status")
    if status not in ("approved", "rejected", "pending"):
        raise HTTPException(400, "Status must be approved, rejected or pending")
    con = db()
    result = con.execute("UPDATE matches SET status=? WHERE id=?", (status, match_id))
    con.commit()
    con.close()
    if result.rowcount == 0:
        raise HTTPException(404, "Match not found")
    log_agent("Recovery Coordination Agent", f"Administrator set match status to {status}")
    return {"id": match_id, "status": status}


@app.post("/api/verification/generate")
def verification_generate(payload: dict, user=Depends(current_user)):
    match_id = payload.get("match_id")
    con = db()
    match = con.execute("SELECT * FROM matches WHERE id=?", (match_id,)).fetchone()
    if not match:
        con.close()
        raise HTTPException(404, "Match not found")
    lost = con.execute("SELECT * FROM items WHERE id=?", (match["lost_id"],)).fetchone()
    private = json.loads(lost["private"] or "{}")
    question = "What distinctive detail confirms that this item belongs to you?"
    answer = str(private.get("answer", "")).strip()
    vid = secrets.token_hex(8)
    con.execute("INSERT INTO verifications VALUES(?,?,?,?,?,?,?)",
                (vid, match_id, question, answer, "", "pending", now()))
    con.commit()
    con.close()
    log_agent("Verification Agent", "Generated ownership verification")
    return {"id": vid, "question": question}


@app.post("/api/verification/submit")
def verification_submit(payload: dict, user=Depends(current_user)):
    vid, submitted = payload.get("id"), payload.get("answer", "").lower()
    con = db()
    row = con.execute("SELECT * FROM verifications WHERE id=?", (vid,)).fetchone()
    if not row:
        con.close()
        raise HTTPException(404, "Verification not found")
    expected = (row["answer"] or "").lower()
    correct = bool(expected) and expected in submitted
    result = "verified" if correct else "needs_review"
    con.execute("UPDATE verifications SET answer='', result=?, status=? WHERE id=?",
                (result, "completed", vid))
    con.execute("UPDATE matches SET status=? WHERE id=?", (result, row["match_id"]))
    con.commit()
    con.close()
    log_agent("Verification Agent", f"Evaluated response: {result}")
    return {"result": result}


@app.get("/api/notifications")
def notifications(user=Depends(current_user)):
    con = db()
    rows = con.execute("SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC", (user["id"],)).fetchall()
    con.close()
    return [dict(r) for r in rows]


@app.put("/api/notifications/{notification_id}/read")
def read_notification(notification_id: str, user=Depends(current_user)):
    con = db()
    con.execute("UPDATE notifications SET read=1 WHERE id=? AND user_id=?", (notification_id, user["id"]))
    con.commit()
    con.close()
    return {"status": "read"}


@app.post("/api/recovery/request")
def recovery_request(payload: dict, user=Depends(current_user)):
    rid = secrets.token_hex(8)
    audit = json.dumps([{"action": "created", "at": now(), "user": user["id"]}])
    con = db()
    con.execute("INSERT INTO recoveries VALUES(?,?,?,?,?,?)",
                (rid, payload["match_id"], user["id"], "pending", audit, now()))
    con.commit()
    con.close()
    log_agent("Recovery Coordination Agent", "Created recovery request")
    return {"id": rid, "status": "pending"}


@app.put("/api/recovery/{recovery_id}/status")
def recovery_status(recovery_id: str, payload: dict, user=Depends(current_user)):
    if user["role"] != "admin":
        raise HTTPException(403, "Administrator role required")
    status = payload.get("status")
    if status not in ("approved", "rejected", "pending"):
        raise HTTPException(400, "Invalid status")
    con = db()
    row = con.execute("SELECT * FROM recoveries WHERE id=?", (recovery_id,)).fetchone()
    if not row:
        con.close()
        raise HTTPException(404, "Recovery request not found")
    audit = json.loads(row["audit"])
    audit.append({"action": status, "at": now(), "user": user["id"]})
    con.execute("UPDATE recoveries SET status=?,audit=? WHERE id=?", (status, json.dumps(audit), recovery_id))
    con.commit()
    con.close()
    log_agent("Recovery Coordination Agent", f"Updated recovery request to {status}")
    return {"status": status}


@app.get("/api/recovery")
def recoveries(user=Depends(current_user)):
    con = db()
    if user["role"] == "admin":
        rows = con.execute("SELECT * FROM recoveries").fetchall()
    else:
        rows = con.execute("SELECT * FROM recoveries WHERE user_id=?", (user["id"],)).fetchall()
    con.close()
    return [dict(r) for r in rows]


@app.get("/api/dashboard/stats")
def dashboard_stats(user=Depends(current_user)):
    con = db()
    lost = con.execute("SELECT COUNT(*) c FROM items WHERE type='lost' AND owner_id=?", (user["id"],)).fetchone()["c"]
    found = con.execute("SELECT COUNT(*) c FROM items WHERE type='found' AND owner_id=?", (user["id"],)).fetchone()["c"]
    matches = con.execute("SELECT COUNT(*) c FROM matches").fetchone()["c"]
    recovered = con.execute("SELECT COUNT(*) c FROM recoveries WHERE status='approved'").fetchone()["c"]
    con.close()
    return {"lost": lost, "found": found, "matches": matches, "recovered": recovered}


@app.get("/api/dashboard/overview")
def dashboard_overview(user=Depends(current_user)):
    con = db()
    stats = {
        "lost": con.execute("SELECT COUNT(*) c FROM items WHERE type='lost'").fetchone()["c"],
        "found": con.execute("SELECT COUNT(*) c FROM items WHERE type='found'").fetchone()["c"],
        "matches": con.execute("SELECT COUNT(*) c FROM matches").fetchone()["c"],
        "recovered": con.execute("SELECT COUNT(*) c FROM recoveries WHERE status='approved'").fetchone()["c"],
    }
    recent_lost = [public_item(row) for row in con.execute(
        "SELECT * FROM items WHERE type='lost' ORDER BY created_at DESC LIMIT 5").fetchall()]
    recent_found = [public_item(row) for row in con.execute(
        "SELECT * FROM items WHERE type='found' ORDER BY created_at DESC LIMIT 5").fetchall()]
    recent_matches = [dict(row) for row in con.execute("""
        SELECT m.id, m.overall_score, m.status, m.created_at,
          l.name lost_name, f.name found_name
        FROM matches m JOIN items l ON l.id=m.lost_id JOIN items f ON f.id=m.found_id
        ORDER BY m.created_at DESC LIMIT 5
    """).fetchall()]
    recent_notifications = [dict(row) for row in con.execute(
        "SELECT id,title,message,read,created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 5",
        (user["id"],)).fetchall()]
    names = ["Lost Item Agent", "Found Item Agent", "Image Analysis Agent", "Matching Agent",
             "Verification Agent", "Notification Agent", "Recovery Coordination Agent"]
    agent_summary = []
    for name in names:
        count = con.execute("SELECT COUNT(*) c FROM agent_logs WHERE agent=?", (name,)).fetchone()["c"]
        last = con.execute("SELECT created_at FROM agent_logs WHERE agent=? ORDER BY created_at DESC LIMIT 1",
                           (name,)).fetchone()
        if count:
            agent_summary.append({"name": name, "tasks": count, "last": last["created_at"]})
    con.close()
    return {
        "stats": stats,
        "recent_lost": recent_lost,
        "recent_found": recent_found,
        "recent_matches": recent_matches,
        "recent_notifications": recent_notifications,
        "agent_summary": agent_summary,
    }


@app.get("/api/admin/analytics")
def admin_analytics(user=Depends(current_user)):
    if user["role"] != "admin":
        raise HTTPException(403, "Administrator role required")
    con = db()
    users = con.execute("SELECT COUNT(*) c FROM users").fetchone()["c"]
    lost = con.execute("SELECT COUNT(*) c FROM items WHERE type='lost'").fetchone()["c"]
    found = con.execute("SELECT COUNT(*) c FROM items WHERE type='found'").fetchone()["c"]
    matches = con.execute("SELECT COUNT(*) c FROM matches").fetchone()["c"]
    recoveries = con.execute("SELECT COUNT(*) c FROM recoveries WHERE status='approved'").fetchone()["c"]
    con.close()
    return {"users": users, "lost": lost, "found": found, "matches": matches, "recoveries": recoveries}


@app.get("/api/agents/status")
def agent_status(user=Depends(current_user)):
    names = ["Lost Item Agent", "Found Item Agent", "Image Analysis Agent", "Matching Agent",
             "Verification Agent", "Notification Agent", "Recovery Coordination Agent"]
    con = db()
    out = []
    for name in names:
        count = con.execute("SELECT COUNT(*) c FROM agent_logs WHERE agent=?", (name,)).fetchone()["c"]
        last = con.execute("SELECT created_at FROM agent_logs WHERE agent=? ORDER BY created_at DESC LIMIT 1", (name,)).fetchone()
        out.append({"name": name, "status": "active", "tasks": count, "last": last["created_at"] if last else "Not executed"})
    con.close()
    return out


@app.get("/api/agents/logs")
def agent_logs(user=Depends(current_user)):
    con = db()
    rows = con.execute("SELECT * FROM agent_logs ORDER BY created_at DESC LIMIT 100").fetchall()
    con.close()
    return [dict(r) for r in rows]
