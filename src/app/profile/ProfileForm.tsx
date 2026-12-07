"use client";

import { useState, useTransition } from "react";
import { extractAction, saveProfileAction } from "../actions";
import type { Profile } from "@/lib/types";

const EMPTY: Profile = { name: "", email: "", headline: "", hometown: "", goal: "", education: [], companies: [], skills: [], interests: [], projects: [] };

const LISTS: { key: keyof Profile; label: string; hint: string }[] = [
  { key: "education", label: "Education", hint: "IIT Bombay, Panjab University…" },
  { key: "companies", label: "Companies / internships", hint: "Platinum Software…" },
  { key: "skills", label: "Skills", hint: "java, node.js, sql…" },
  { key: "projects", label: "Projects", hint: "payment risk engine…" },
  { key: "interests", label: "Interests", hint: "fintech, AI agents, open source…" },
];

export function ProfileForm({ initial }: { initial: Profile | null }) {
  const [p, setP] = useState<Profile>(initial ?? EMPTY);
  const [msg, setMsg] = useState<string | null>(null);
  const [extracting, startExtract] = useTransition();
  const [saving, startSave] = useTransition();
  const [showForm, setShowForm] = useState(!!initial);

  function onExtract(form: FormData) {
    setMsg(null);
    startExtract(async () => {
      const r = await extractAction(form);
      if ("error" in r) return setMsg(r.error ?? "Something went wrong");
      setP((old) => ({ ...old, ...r.profile, goal: old.goal }));
      setShowForm(true);
      setMsg(r.usedLlm ? "Extracted with the local model. Please review." : "Extracted with rules (no local model running). Please review.");
    });
  }

  const set = (k: keyof Profile, v: string | string[]) => setP((old) => ({ ...old, [k]: v }));

  return (
    <div className="space-y-6">
      <form action={onExtract} className="card space-y-4 p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="label">Upload CV (PDF or .txt)</label>
            <input name="cv" type="file" accept=".pdf,.txt,.md" className="input file:mr-3 file:rounded file:border-0 file:bg-stone-100 file:px-2 file:py-1 file:text-sm" />
          </div>
          <div>
            <label className="label">…or paste it</label>
            <textarea name="text" rows={3} className="input" placeholder="Paste your resume text" defaultValue={initial?.raw_text ?? ""} />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button className="btn-primary" disabled={extracting}>{extracting ? "Reading your CV…" : "Extract facts"}</button>
          {!showForm && <button type="button" className="text-sm text-muted underline" onClick={() => setShowForm(true)}>Fill in manually</button>}
          {msg && <span className="text-sm text-muted">{msg}</span>}
        </div>
      </form>

      {showForm && (
        <div className="card space-y-5 p-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Name" value={p.name} onChange={(v) => set("name", v)} />
            <Field label="Your email (test sends go here)" value={p.email} onChange={(v) => set("email", v)} />
            <Field label="One-line headline" value={p.headline} onChange={(v) => set("headline", v)} placeholder="Final-year CSE student, backend developer" />
            <Field label="Hometown" value={p.hometown} onChange={(v) => set("hometown", v)} placeholder="Jaipur" />
          </div>
          <Field
            label="What are you looking for?"
            value={p.goal}
            onChange={(v) => set("goal", v)}
            placeholder="Backend / AI engineering internship at an early-stage fintech or AI startup"
          />
          <div className="grid gap-4 md:grid-cols-2">
            {LISTS.map((l) => (
              <TagInput key={l.key} label={l.label} hint={l.hint} value={p[l.key] as string[]} onChange={(v) => set(l.key, v)} />
            ))}
          </div>
          <div className="flex justify-end border-t border-line pt-4">
            <button className="btn-primary" disabled={saving || !p.name} onClick={() => startSave(() => saveProfileAction(p))}>
              {saving ? "Saving…" : "Save and find people →"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input className="input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function TagInput({ label, hint, value, onChange }: { label: string; hint: string; value: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const items = draft.split(",").map((s) => s.trim()).filter(Boolean);
    if (items.length) onChange([...new Set([...value, ...items])]);
    setDraft("");
  };
  return (
    <div>
      <label className="label">{label}</label>
      <div className="input flex min-h-10 flex-wrap items-center gap-1.5">
        {value.map((v) => (
          <span key={v} className="chip gap-1">
            {v}
            <button type="button" className="text-stone-400 hover:text-ink" onClick={() => onChange(value.filter((x) => x !== v))}>×</button>
          </span>
        ))}
        <input
          className="min-w-24 flex-1 bg-transparent outline-none"
          value={draft}
          placeholder={value.length ? "" : hint}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }}
          onBlur={add}
        />
      </div>
    </div>
  );
}
