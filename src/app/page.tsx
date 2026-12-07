import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { Score } from "@/components/Score";
import { rank } from "@/lib/match";
import { allPeople, getProfile, startupsWithCounts, tracker } from "@/lib/repo";

export default function Home() {
  const me = getProfile();
  if (!me) redirect("/profile");

  const matches = rank(me, allPeople());
  const rows = tracker();
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const stats = [
    { label: "Startups in database", value: startupsWithCounts().length },
    { label: "Strong matches (40+)", value: matches.filter((m) => m.score >= 40).length },
    { label: "Drafts", value: count("draft") },
    { label: "Sent", value: rows.length - count("draft") },
    { label: "Replies", value: count("replied") + count("meeting") },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Hi {me.name.split(" ")[0] || "there"}</h1>
        <p className="mt-1 text-muted">Here's where your outreach stands.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="card p-4">
            <div className="text-2xl font-semibold tabular-nums">{s.value}</div>
            <div className="mt-1 text-xs text-muted">{s.label}</div>
          </div>
        ))}
      </div>

      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="font-semibold">Best people to write to</h2>
          <Link href="/people" className="text-sm text-accent">See all →</Link>
        </div>
        <div className="card divide-y divide-line">
          {matches.slice(0, 5).map((m) => (
            <Link key={m.id} href={`/people/${m.id}`} className="flex items-center gap-4 p-4 hover:bg-stone-50">
              <Avatar name={m.name} />
              <div className="min-w-0 flex-1">
                <div className="font-medium">{m.name} <span className="font-normal text-muted">· {m.role}, {m.startup.name}</span></div>
                <div className="truncate text-sm text-muted">{m.reasons[0]?.text ?? "No overlap found yet"}</div>
              </div>
              <Score value={m.score} />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
