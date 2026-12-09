import hashlib, os, sqlite3, secrets
from datetime import datetime

con=sqlite3.connect("lost_found.db")
con.execute("PRAGMA foreign_keys=ON")
con.executescript("""
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT,email TEXT UNIQUE,password TEXT,role TEXT,created_at TEXT);
CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,type TEXT,name TEXT,category TEXT,description TEXT,brand TEXT,color TEXT,location TEXT,date TEXT,image TEXT,extra TEXT,owner_id TEXT,status TEXT,private TEXT,created_at TEXT);
CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY,lost_id TEXT,found_id TEXT,image_score REAL,text_score REAL,location_score REAL,overall_score REAL,explanation TEXT,status TEXT,created_at TEXT);
CREATE TABLE IF NOT EXISTS notifications(id TEXT PRIMARY KEY,user_id TEXT,title TEXT,message TEXT,read INTEGER,created_at TEXT);
CREATE TABLE IF NOT EXISTS verifications(id TEXT PRIMARY KEY,match_id TEXT,question TEXT,answer TEXT,result TEXT,status TEXT,created_at TEXT);
CREATE TABLE IF NOT EXISTS recoveries(id TEXT PRIMARY KEY,match_id TEXT,user_id TEXT,status TEXT,audit TEXT,created_at TEXT);
CREATE TABLE IF NOT EXISTS agent_logs(id TEXT PRIMARY KEY,agent TEXT,action TEXT,status TEXT,details TEXT,created_at TEXT);
""")
now=datetime.utcnow().isoformat()
secret=os.getenv("JWT_SECRET","local-development-only-secret")
demo_password=hashlib.sha256(("campus123"+secret).encode()).hexdigest()
admin=("admin1","Campus Admin","admin@campus.edu","admin")
student=("student1","Alex Student","alex@campus.edu","student")
for uid,name,email,role in (admin,student):
    con.execute("""INSERT INTO users(id,name,email,password,role,created_at) VALUES(?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name,email=excluded.email,
        password=excluded.password,role=excluded.role""",
        (uid,name,email,demo_password,role,now))
lost=[
("Silver Laptop","Electronics","Silver laptop with blue sticker","Library"),
("Black Backpack","Bags","Black backpack with red keychain","Cafeteria"),
("Student ID Card","Identification cards","Blue campus ID card","Library"),
("Engineering Textbook","Books","Blue engineering mechanics textbook","Classroom"),
("Brown Wallet","Wallets","Brown wallet with campus card","Auditorium"),
("Wireless Earbuds","Accessories","White earbuds in small case","Sports Ground"),
("Key Ring","Keys","Three keys with orange tag","Parking Area"),
("Blue Notebook","Stationery","Notebook with handwritten notes","Computer Laboratory"),
("Tablet","Electronics","Black tablet in green cover","Library"),
("Sports Bottle","Accessories","Green stainless steel bottle","Sports Ground"),
]
found=[
("Silver Laptop","Electronics","Silver laptop with blue sticker","Library"),
("Black Backpack","Bags","Black backpack with red keychain","Cafeteria"),
("Campus ID","Identification cards","Blue campus ID card","Library"),
("Mechanics Book","Books","Blue engineering mechanics textbook","Classroom"),
("Leather Wallet","Wallets","Brown wallet with campus card","Auditorium"),
("White Earbuds","Accessories","White earbuds in small charging case","Sports Ground"),
("Keys","Keys","Three keys with orange tag","Parking Area"),
("Blue Notebook","Stationery","Notebook with handwritten notes","Computer Laboratory"),
("Black Tablet","Electronics","Tablet in green protective cover","Library"),
("Green Bottle","Accessories","Green stainless steel bottle","Sports Ground"),
]
for item in lost:
    name,category,description,location=item
    con.execute("INSERT OR IGNORE INTO items VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (secrets.token_hex(8),"lost",name,category,description,"","",location,"","","","demo-user","active",'{}',now))
for item in found:
    name,category,description,location=item
    con.execute("INSERT OR IGNORE INTO items VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (secrets.token_hex(8),"found",name,category,description,"","",location,"","","","student1","active",'{}',now))
con.commit()
con.close()
print("Demo data ready")
