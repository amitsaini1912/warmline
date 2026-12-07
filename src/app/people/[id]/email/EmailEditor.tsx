"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { regenerateAction, saveDraftAction, testSendAction } from "@/app/actions";

type Props = {
  personId: number; to: string; testTo: string; initialSubject: string; initialBody: string; generatedBy: string; status: string;
};

export function EmailEditor(p: Props) {
  const router = useRouter();
  const [subject, setSubject] = useState(p.initialSubject);
  const [body, setBody] = useState(p.initialBody);
  const [by, setBy] = useState(p.generatedBy);
  const [note, setNote] = useState<{ ok: boolean; text: string; link?: string } | null>(null);
  const [busy, start] = useTransition();

  const words = body.trim().split(/\s+/).filter(Boolean).length;
  const dirty = subject !== p.initialSubject || body !== p.initialBody;

  const run = (fn: () => Promise<void>) => start(async () => { setNote(null); await fn(); router.refresh(); });

  return (
    <div className="card">
      <div className="space-y-2 border-b border-line p-4 text-sm">
        <div className="flex gap-3"><span className="w-14 text-muted">To</span><span>{p.to}</span></div>
        <div className="flex gap-3"><span className="w-14 text-muted">Test to</span><span>{p.testTo || <em className="text-red-600">add your email in your profile</em>}</span></div>
        <div className="flex items-center gap-3">
          <span className="w-14 text-muted">Subject</span>
          <input className="flex-1 bg-transparent font-medium outline-none" value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>
      </div>
      <textarea
        className="block min-h-80 w-full resize-y p-4 text-[15px] leading-relaxed outline-none"
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="flex flex-wrap items-center gap-2 border-t border-line p-4">
        <button className="btn-primary" disabled={busy || !p.testTo} onClick={() => run(async () => {
          const r = await testSendAction(p.personId, subject, body);
          setNote(r.ok ? { ok: true, text: `Sent to ${r.to} (${r.via}).`, link: r.previewUrl } : { ok: false, text: r.error });
        })}>
          {busy ? "Working…" : p.status === "draft" ? "Send test to myself" : "Send test again"}
        </button>
        <button className="btn-ghost" disabled={busy || !dirty} onClick={() => run(async () => { await saveDraftAction(p.personId, subject, body); setNote({ ok: true, text: "Saved." }); })}>
          Save
        </button>
        <button className="btn-ghost" disabled={busy} onClick={() => run(async () => {
          const d = await regenerateAction(p.personId);
          if ("error" in d) return setNote({ ok: false, text: d.error ?? "Failed" });
          setSubject(d.subject); setBody(d.body); setBy(d.generatedBy);
        })}>
          Rewrite
        </button>
        <span className={`ml-auto text-xs ${words > 150 ? "text-red-600" : "text-muted"}`}>{words} words · {by}</span>
      </div>
      {note && (
        <div className={`border-t border-line px-4 py-3 text-sm ${note.ok ? "text-green-700" : "text-red-600"}`}>
          {note.text} {note.link && <a href={note.link} target="_blank" rel="noreferrer" className="underline">Open preview ↗</a>}
        </div>
      )}
    </div>
  );
}
