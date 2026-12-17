-- Ferrada Group: catalog, leads and media. Each object is one row; its fields live in `data` (JSON).
CREATE TABLE IF NOT EXISTS objects (
 id TEXT PRIMARY KEY,
 slug TEXT NOT NULL UNIQUE,
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','hidden')),
 sort INTEGER NOT NULL DEFAULT 0,
 data TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 updated_by TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS objects_public ON objects(status, sort);

-- Contact forms (home, business sale, object page).
CREATE TABLE IF NOT EXISTS enquiries (
 id TEXT PRIMARY KEY,
 created_at TEXT NOT NULL,
 kind TEXT NOT NULL,
 name TEXT NOT NULL,
 phone TEXT NOT NULL,
 email TEXT NOT NULL DEFAULT '',
 object TEXT NOT NULL DEFAULT '',
 data TEXT NOT NULL DEFAULT '{}',
 ip_hash TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','active','closed')),
 notes TEXT NOT NULL DEFAULT '',
 revision INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS enquiries_list ON enquiries(created_at DESC);
CREATE INDEX IF NOT EXISTS enquiries_ip ON enquiries(ip_hash, created_at);

-- "Анкета партнера".
CREATE TABLE IF NOT EXISTS partners (
 id TEXT PRIMARY KEY,
 created_at TEXT NOT NULL,
 name TEXT NOT NULL,
 phone TEXT NOT NULL,
 email TEXT NOT NULL,
 data TEXT NOT NULL DEFAULT '{}',
 ip_hash TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','active','closed')),
 notes TEXT NOT NULL DEFAULT '',
 revision INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS partners_list ON partners(created_at DESC);
CREATE INDEX IF NOT EXISTS partners_ip ON partners(ip_hash, created_at);

-- Files uploaded through the admin (stored in R2).
CREATE TABLE IF NOT EXISTS media (
 id TEXT PRIMARY KEY,
 object_key TEXT NOT NULL UNIQUE,
 filename TEXT NOT NULL,
 mime TEXT NOT NULL,
 bytes INTEGER NOT NULL,
 created_at TEXT NOT NULL,
 created_by TEXT NOT NULL
);

-- Who changed what in the admin.
CREATE TABLE IF NOT EXISTS audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 at TEXT NOT NULL,
 user TEXT NOT NULL,
 action TEXT NOT NULL,
 target TEXT NOT NULL DEFAULT ''
);
