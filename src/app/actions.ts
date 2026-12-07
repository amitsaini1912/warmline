"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { composeEmail } from "@/lib/compose";
import { findEmail } from "@/lib/emailfinder";
import { extractProfile } from "@/lib/extract";
import { sendTestEmail } from "@/lib/mailer";
import { scorePerson } from "@/lib/match";
import * as repo from "@/lib/repo";
import { OUTREACH_STATUSES, type Profile } from "@/lib/types";

async function pdfToText(buf: Buffer) {
  // importing the inner file avoids pdf-parse's debug code that reads a test pdf on import
  const pdf = (await import("pdf-parse/lib/pdf-parse.js")).default as (b: Buffer) => Promise<{ text: string }>;
  return (await pdf(buf)).text;
}

export async function extractAction(form: FormData) {
  const file = form.get("cv") as File | null;
  let text = String(form.get("text") ?? "");

  if (file && file.size > 0) {
    if (file.size > 5_000_000) return { error: "File is too big (max 5 MB)." };
    const buf = Buffer.from(await file.arrayBuffer());
    text = file.name.toLowerCase().endsWith(".pdf") ? await pdfToText(buf) : buf.toString("utf8");
  }
  if (text.trim().length < 50) return { error: "Couldn't read enough text. Try pasting your CV instead." };

  const { profile, usedLlm } = await extractProfile(text);
  return { profile: { ...profile, raw_text: text }, usedLlm };
}

export async function saveProfileAction(p: Profile) {
  const list = (a: unknown) => (Array.isArray(a) ? a.map((x) => String(x).trim()).filter(Boolean) : []);
  repo.saveProfile({
    name: String(p.name ?? "").trim(), email: String(p.email ?? "").trim(), headline: String(p.headline ?? "").trim(),
    hometown: String(p.hometown ?? "").trim(), goal: String(p.goal ?? "").trim(),
    education: list(p.education), companies: list(p.companies), skills: list(p.skills).map((s) => s.toLowerCase()),
    interests: list(p.interests), projects: list(p.projects), raw_text: p.raw_text,
  });
  revalidatePath("/", "layout");
  redirect("/people");
}

export async function findEmailAction(personId: number) {
  const person = repo.getPerson(personId);
  if (!person) return;
  const r = await findEmail(person.name, person.startup.domain);
  repo.setPersonEmail(personId, r.best, r.status, r.note);
  revalidatePath(`/people/${personId}`);
}

export async function draftAction(personId: number) {
  const me = repo.getProfile();
  const person = repo.getPerson(personId);
  if (!me || !person) redirect("/profile");
  const d = await composeEmail(me, scorePerson(me, person));
  repo.upsertDraft(personId, d.subject, d.body, d.generatedBy);
  revalidatePath("/tracker");
  redirect(`/people/${personId}/email`);
}

export async function regenerateAction(personId: number) {
  const me = repo.getProfile();
  const person = repo.getPerson(personId);
  if (!me || !person) return { error: "Profile missing" };
  const d = await composeEmail(me, scorePerson(me, person));
  repo.upsertDraft(personId, d.subject, d.body, d.generatedBy);
  return d;
}

export async function saveDraftAction(personId: number, subject: string, body: string) {
  const o = repo.getOutreach(personId);
  repo.upsertDraft(personId, subject, body, o?.generated_by === "edited" || !o ? "edited" : `${o.generated_by}+edited`);
  if (o) repo.logEvent(o.id, "edited");
  revalidatePath("/tracker");
  return { ok: true };
}

export async function testSendAction(personId: number, subject: string, body: string) {
  const me = repo.getProfile();
  const person = repo.getPerson(personId);
  if (!me || !person) return { ok: false as const, error: "Profile missing" };

  repo.upsertDraft(personId, subject, body, repo.getOutreach(personId)?.generated_by ?? "edited");
  const r = await sendTestEmail({
    fromName: me.name, profileEmail: me.email, subject, body,
    intendedFor: `${person.name} <${person.email ?? "email not found yet"}>`,
  });
  const o = repo.getOutreach(personId)!;
  if (r.ok) {
    repo.setStatus(o.id, "sent", `test send to ${r.to} via ${r.via}`);
  } else {
    repo.logEvent(o.id, "send_failed", r.error);
  }
  revalidatePath("/tracker");
  return r;
}

export async function setStatusAction(outreachId: number, status: string) {
  if (!(OUTREACH_STATUSES as readonly string[]).includes(status)) return;
  repo.setStatus(outreachId, status);
  revalidatePath("/tracker");
  revalidatePath("/");
}

export async function setNotesAction(outreachId: number, notes: string) {
  repo.setNotes(outreachId, notes.slice(0, 2000));
  revalidatePath("/tracker");
}
