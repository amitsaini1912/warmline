import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

// On Vercel the project dir is read-only, so the db lives in /tmp there.
// That means data resets on cold starts in the hosted demo. Locally it persists in ./data.
const DB_PATH =
  process.env.DB_PATH ||
  (process.env.VERCEL ? "/tmp/warmline.db" : path.join(process.cwd(), "data", "warmline.db"));

let db: Database.Database | null = null;

export function getDb() {
  if (db) return db;
  db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  seedIfEmpty(db);
  return db;
}

function migrate(d: Database.Database) {
  d.exec(`
    CREATE TABLE IF NOT EXISTS profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT, email TEXT, headline TEXT, hometown TEXT, goal TEXT,
      education TEXT DEFAULT '[]',
      companies TEXT DEFAULT '[]',
      skills TEXT DEFAULT '[]',
      interests TEXT DEFAULT '[]',
      projects TEXT DEFAULT '[]',
      raw_text TEXT,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS startups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, domain TEXT UNIQUE, city TEXT, sector TEXT, stage TEXT,
      about TEXT, tags TEXT DEFAULT '[]', why TEXT
    );

    CREATE TABLE IF NOT EXISTS people (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      startup_id INTEGER NOT NULL REFERENCES startups(id) ON DELETE CASCADE,
      name TEXT NOT NULL, role TEXT,
      education TEXT DEFAULT '[]', companies TEXT DEFAULT '[]', hometown TEXT,
      email TEXT, email_status TEXT DEFAULT 'unknown', email_note TEXT
    );

    CREATE TABLE IF NOT EXISTS outreach (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL UNIQUE REFERENCES people(id) ON DELETE CASCADE,
      subject TEXT, body TEXT,
      status TEXT DEFAULT 'draft',
      generated_by TEXT,
      sent_at TEXT, updated_at TEXT, notes TEXT
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      outreach_id INTEGER NOT NULL REFERENCES outreach(id) ON DELETE CASCADE,
      type TEXT NOT NULL, note TEXT, at TEXT NOT NULL
    );
  `);
}

type SeedFounder = {
  name: string; role: string; education: string[]; companies: string[]; hometown?: string;
};
type SeedStartup = {
  name: string; domain: string; city: string; sector: string; stage: string;
  about: string; tags: string[]; why: string; founders: SeedFounder[];
};

function seedIfEmpty(d: Database.Database) {
  const { n } = d.prepare("SELECT COUNT(*) AS n FROM startups").get() as { n: number };
  if (n > 0) return;

  const file = path.join(process.cwd(), "data", "startups.json");
  const rows: SeedStartup[] = JSON.parse(fs.readFileSync(file, "utf8"));

  const insStartup = d.prepare(
    `INSERT INTO startups (name, domain, city, sector, stage, about, tags, why)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insPerson = d.prepare(
    `INSERT INTO people (startup_id, name, role, education, companies, hometown)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  d.transaction(() => {
    for (const s of rows) {
      const r = insStartup.run(s.name, s.domain, s.city, s.sector, s.stage, s.about, JSON.stringify(s.tags), s.why);
      for (const f of s.founders) {
        insPerson.run(r.lastInsertRowid, f.name, f.role, JSON.stringify(f.education),
          JSON.stringify(f.companies), f.hometown ?? null);
      }
    }
  })();
}

export const now = () => new Date().toISOString();
export const parse = <T = string[]>(s: string | null | undefined, fallback: T = [] as T): T => {
  if (!s) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
};
