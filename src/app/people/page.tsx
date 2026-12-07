import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { Score } from "@/components/Score";
import { rank } from "@/lib/match";
import { allPeople, getProfile, tracker } from "@/lib/repo";

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ q?: string; sector?: string; strong?: string }> }) {
  const me = getProfile();
  if (!me) redirect("/profile");
  const { q = "", sector = "", strong } = await searchParams;

  const all = rank(me, allPeople());
  const sectors = [...new Set(all.map((m) => m.startup.sector))].sort();
  const contacted = new Map(tracker().map((t) => [t.person_id, t.status]));

  const list = all.filter((m) => {
    if (sector && m.startup.sector !== sector) return false;
    if (strong && m.score < 40) return false;
    if (q) {
      const hay = `${m.name} ${m.startup.name} ${m.startup.tags.join(" ")} ${m.startup.city}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Find the right people</h1>
        <p className="mt-1 text-muted">
          {all.length} founders across {new Set(all.map((m) => m.startup.id)).size} Indian startups, ranked by what you actually have in common.
        </p>
      </div>

      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search name, company, tag, city" className="input max-w-xs" />
        <select name="sector" defaultValue={sector} className="input max-w-52">
          <option value="">All sectors</option>
          {sectors.map((s) => <option key={s}>{s}</option>)}
        </select>
        <label className="flex items-center gap-2 px-2 text-sm text-muted">
          <input type="checkbox" name="strong" value="1" defaultChecked={!!strong} /> Strong matches only
        </label>
        <button className="btn-ghost">Filter</button>
      </form>

      <div className="card divide-y divide-line">
        {list.length === 0 && <p className="p-6 text-sm text-muted">Nobody matches these filters.</p>}
        {list.map((m, i) => (
          <Link key={m.id} href={`/people/${m.id}`} className="flex gap-4 p-4 hover:bg-stone-50">
            <span className="w-6 pt-2 text-right text-xs tabular-nums text-stone-400">{i + 1}</span>
            <Avatar name={m.name} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2">
                <span className="font-medium">{m.name}</span>
                <span className="text-sm text-muted">{m.role} · {m.startup.name}</span>
                {contacted.has(m.id) && <span className="chip border-accent/30 bg-accent-soft text-accent">{contacted.get(m.id)}</span>}
              </div>
              <div className="mt-0.5 text-xs text-muted">{m.startup.sector} · {m.startup.city}</div>
              <ul className="mt-2 space-y-0.5">
                {m.reasons.filter((r) => r.kind !== "goal").slice(0, 3).map((r) => (
                  <li key={r.text} className="text-sm text-stone-700">
                    <span className="mr-1.5 text-accent">●</span>{r.text}
                  </li>
                ))}
                {m.reasons.filter((r) => r.kind !== "goal").length === 0 && <li className="text-sm text-stone-400">No strong overlap. Probably skip.</li>}
              </ul>
            </div>
            <Score value={m.score} />
          </Link>
        ))}
      </div>
    </div>
  );
}
