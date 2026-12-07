import { getDb, now, parse } from "./db";
import type { Person, Profile } from "./types";

type PersonRow = {
  id: number; name: string; role: string; education: string; companies: string; hometown: string | null;
  email: string | null; email_status: string; email_note: string | null;
  s_id: number; s_name: string; domain: string; city: string; sector: string; stage: string; about: string; tags: string; why: string;
};

const PERSON_SQL = `
  SELECT p.*, s.id AS s_id, s.name AS s_name, s.domain, s.city, s.sector, s.stage, s.about, s.tags, s.why
  FROM people p JOIN startups s ON s.id = p.startup_id`;

function toPerson(r: PersonRow): Person {
  return {
    id: r.id, name: r.name, role: r.role, hometown: r.hometown,
    education: parse(r.education), companies: parse(r.companies),
    email: r.email, email_status: r.email_status, email_note: r.email_note,
    startup: { id: r.s_id, name: r.s_name, domain: r.domain, city: r.city, sector: r.sector, stage: r.stage, about: r.about, tags: parse(r.tags), why: r.why },
  };
}

export function allPeople(): Person[] {
  return (getDb().prepare(PERSON_SQL).all() as PersonRow[]).map(toPerson);
}

export function getPerson(id: number): Person | null {
  const r = getDb().prepare(`${PERSON_SQL} WHERE p.id = ?`).get(id) as PersonRow | undefined;
  return r ? toPerson(r) : null;
}

export function colleagues(startupId: number, exceptId: number) {
  return getDb().prepare("SELECT id, name, role FROM people WHERE startup_id = ? AND id != ?").all(startupId, exceptId) as { id: number; name: string; role: string }[];
}

export function setPersonEmail(id: number, email: string | null, status: string, note: string) {
  getDb().prepare("UPDATE people SET email = ?, email_status = ?, email_note = ? WHERE id = ?").run(email, status, note, id);
}

const EMPTY: Profile = { name: "", email: "", headline: "", hometown: "", goal: "", education: [], companies: [], skills: [], interests: [], projects: [] };

export function getProfile(): Profile | null {
  const r = getDb().prepare("SELECT * FROM profile WHERE id = 1").get() as Record<string, string> | undefined;
  if (!r) return null;
  return {
    ...EMPTY,
    name: r.name ?? "", email: r.email ?? "", headline: r.headline ?? "", hometown: r.hometown ?? "", goal: r.goal ?? "",
    education: parse(r.education), companies: parse(r.companies), skills: parse(r.skills),
    interests: parse(r.interests), projects: parse(r.projects), raw_text: r.raw_text,
  };
}

export function saveProfile(p: Profile) {
  getDb().prepare(`
    INSERT INTO profile (id, name, email, headline, hometown, goal, education, companies, skills, interests, projects, raw_text, updated_at)
    VALUES (1, @name, @email, @headline, @hometown, @goal, @education, @companies, @skills, @interests, @projects, @raw_text, @at)
    ON CONFLICT(id) DO UPDATE SET name=@name, email=@email, headline=@headline, hometown=@hometown, goal=@goal,
      education=@education, companies=@companies, skills=@skills, interests=@interests, projects=@projects,
      raw_text=COALESCE(@raw_text, raw_text), updated_at=@at
  `).run({
    ...p,
    education: JSON.stringify(p.education), companies: JSON.stringify(p.companies), skills: JSON.stringify(p.skills),
    interests: JSON.stringify(p.interests), projects: JSON.stringify(p.projects), raw_text: p.raw_text ?? null, at: now(),
  });
}

export type OutreachRow = {
  id: number; person_id: number; subject: string; body: string; status: string; generated_by: string;
  sent_at: string | null; updated_at: string; notes: string | null;
};

export function getOutreach(personId: number): OutreachRow | null {
  return (getDb().prepare("SELECT * FROM outreach WHERE person_id = ?").get(personId) as OutreachRow) ?? null;
}

export function upsertDraft(personId: number, subject: string, body: string, generatedBy: string) {
  const db = getDb();
  const existing = getOutreach(personId);
  if (existing) {
    db.prepare("UPDATE outreach SET subject = ?, body = ?, generated_by = ?, updated_at = ? WHERE id = ?").run(subject, body, generatedBy, now(), existing.id);
    return existing.id;
  }
  const r = db.prepare("INSERT INTO outreach (person_id, subject, body, generated_by, status, updated_at) VALUES (?, ?, ?, ?, 'draft', ?)").run(personId, subject, body, generatedBy, now());
  logEvent(Number(r.lastInsertRowid), "drafted", generatedBy);
  return Number(r.lastInsertRowid);
}

export function setStatus(outreachId: number, status: string, note?: string) {
  const db = getDb();
  db.prepare(`UPDATE outreach SET status = ?, updated_at = ?, sent_at = CASE WHEN ? = 'sent' AND sent_at IS NULL THEN ? ELSE sent_at END WHERE id = ?`)
    .run(status, now(), status, now(), outreachId);
  logEvent(outreachId, status, note);
}

export function setNotes(outreachId: number, notes: string) {
  getDb().prepare("UPDATE outreach SET notes = ?, updated_at = ? WHERE id = ?").run(notes, now(), outreachId);
}

export function logEvent(outreachId: number, type: string, note?: string) {
  getDb().prepare("INSERT INTO events (outreach_id, type, note, at) VALUES (?, ?, ?, ?)").run(outreachId, type, note ?? null, now());
}

export function tracker() {
  return getDb().prepare(`
    SELECT o.*, p.name AS person_name, p.role, s.name AS startup_name,
      (SELECT MAX(at) FROM events e WHERE e.outreach_id = o.id) AS last_event
    FROM outreach o JOIN people p ON p.id = o.person_id JOIN startups s ON s.id = p.startup_id
    ORDER BY o.updated_at DESC`).all() as (OutreachRow & { person_name: string; role: string; startup_name: string; last_event: string })[];
}

export function eventsFor(outreachId: number) {
  return getDb().prepare("SELECT * FROM events WHERE outreach_id = ? ORDER BY at DESC").all(outreachId) as { id: number; type: string; note: string | null; at: string }[];
}

export function startupsWithCounts() {
  return getDb().prepare(`SELECT s.*, COUNT(p.id) AS founders FROM startups s LEFT JOIN people p ON p.startup_id = s.id GROUP BY s.id ORDER BY s.name`).all() as
    { id: number; name: string; domain: string; city: string; sector: string; stage: string; about: string; why: string; founders: number }[];
}
