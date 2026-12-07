import Link from "next/link";
import { StatusSelect } from "./StatusSelect";
import { tracker } from "@/lib/repo";
import { OUTREACH_STATUSES } from "@/lib/types";

const daysAgo = (iso: string | null) => {
  if (!iso) return "";
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d === 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
};

export default function TrackerPage() {
  const rows = tracker();
  const counts = Object.fromEntries(OUTREACH_STATUSES.map((s) => [s, rows.filter((r) => r.status === s).length]));
  // nudge: sent more than 5 days ago and nothing since
  const needsFollowUp = rows.filter((r) => r.status === "sent" && r.sent_at && Date.now() - new Date(r.sent_at).getTime() > 5 * 86_400_000);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Outreach</h1>
        <p className="mt-1 text-muted">Who you wrote to and what happened next. Update the status when someone replies.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {OUTREACH_STATUSES.map((s) => (
          <span key={s} className="chip px-3 py-1">{s.replace("_", " ")} <b className="ml-1.5">{counts[s]}</b></span>
        ))}
      </div>

      {needsFollowUp.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {needsFollowUp.length} sent more than 5 days ago with no reply. A short follow-up usually doubles reply rates.
        </div>
      )}

      {rows.length === 0 ? (
        <div className="card p-8 text-center text-sm text-muted">
          Nothing yet. <Link href="/people" className="text-accent underline">Pick someone to write to</Link>.
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="p-3">Person</th><th className="p-3">Subject</th><th className="p-3">Status</th><th className="p-3">Sent</th><th className="p-3">Last activity</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-stone-50">
                  <td className="p-3">
                    <Link href={`/people/${r.person_id}/email`} className="font-medium hover:underline">{r.person_name}</Link>
                    <div className="text-xs text-muted">{r.startup_name}</div>
                  </td>
                  <td className="max-w-64 truncate p-3 text-stone-700">{r.subject}</td>
                  <td className="p-3"><StatusSelect id={r.id} value={r.status} /></td>
                  <td className="p-3 text-muted">{daysAgo(r.sent_at)}</td>
                  <td className="p-3 text-muted">{daysAgo(r.last_event)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
