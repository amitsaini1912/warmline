import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { draftAction, findEmailAction } from "@/app/actions";
import { Avatar } from "@/components/Avatar";
import { Score } from "@/components/Score";
import { SubmitButton } from "@/components/SubmitButton";
import { scorePerson } from "@/lib/match";
import { colleagues, getOutreach, getPerson, getProfile } from "@/lib/repo";

const EMAIL_BADGE: Record<string, string> = {
  verified: "bg-green-50 text-green-700",
  unverified: "bg-amber-50 text-amber-700",
  "catch-all": "bg-amber-50 text-amber-700",
  "no-mx": "bg-red-50 text-red-700",
  unknown: "bg-stone-100 text-stone-500",
};

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const me = getProfile();
  if (!me) redirect("/profile");
  const id = Number((await params).id);
  const person = getPerson(id);
  if (!person) notFound();

  const m = scorePerson(me, person);
  const others = colleagues(person.startup.id, id);
  const outreach = getOutreach(id);
  const s = person.startup;

  return (
    <div className="space-y-6">
      <Link href="/people" className="text-sm text-muted hover:text-ink">← All people</Link>

      <div className="card flex flex-wrap items-start gap-5 p-6">
        <Avatar name={person.name} size={64} />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">{person.name}</h1>
          <p className="text-muted">{person.role} at <span className="text-ink">{s.name}</span></p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {s.tags.map((t) => <span key={t} className="chip">{t}</span>)}
          </div>
        </div>
        <div className="text-right">
          <Score value={m.score} />
          <div className="mt-1 text-xs text-muted">match score</div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="space-y-6 md:col-span-2">
          <section className="card p-5">
            <h2 className="mb-3 font-semibold">What you have in common</h2>
            {m.reasons.length === 0 ? (
              <p className="text-sm text-muted">Nothing specific. An email here would be generic, so it's probably not worth sending.</p>
            ) : (
              <ul className="space-y-2">
                {m.reasons.map((r) => (
                  <li key={r.text} className="flex items-start justify-between gap-4 text-sm">
                    <span><span className="mr-2 text-accent">●</span>{r.text}</span>
                    <span className="text-xs tabular-nums text-stone-400">+{r.weight}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-5">
            <h2 className="mb-3 font-semibold">Background</h2>
            <dl className="grid grid-cols-[120px_1fr] gap-y-2 text-sm">
              <dt className="text-muted">Education</dt>
              <dd>{person.education.length ? person.education.join(", ") : <span className="text-stone-400">Not in our data</span>}</dd>
              <dt className="text-muted">Worked at</dt>
              <dd>{person.companies.length ? person.companies.join(", ") : <span className="text-stone-400">Not in our data</span>}</dd>
              {person.hometown && (<><dt className="text-muted">From</dt><dd>{person.hometown}</dd></>)}
            </dl>
            <a
              href={`https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${person.name} ${s.name}`)}`}
              target="_blank" className="mt-4 inline-block text-sm text-accent" rel="noreferrer"
            >
              Check on LinkedIn ↗
            </a>
          </section>

          <section className="card p-5">
            <h2 className="mb-1 font-semibold">{s.name}</h2>
            <p className="text-sm text-muted">{s.sector} · {s.city} · {s.stage}</p>
            <p className="mt-3 text-sm">{s.about}</p>
            <p className="mt-3 rounded-lg bg-accent-soft p-3 text-sm"><span className="font-medium">Why it's on my list: </span>{s.why}</p>
            <a href={`https://${s.domain}`} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-accent">{s.domain} ↗</a>
            {others.length > 0 && (
              <div className="mt-4 border-t border-line pt-3 text-sm">
                <span className="text-muted">Also at {s.name}: </span>
                {others.map((o, i) => (
                  <span key={o.id}>{i > 0 && ", "}<Link href={`/people/${o.id}`} className="underline">{o.name}</Link></span>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-3 font-semibold">Email address</h2>
            {person.email ? (
              <p className="break-all font-mono text-sm">{person.email}</p>
            ) : (
              <p className="text-sm text-muted">Not looked up yet.</p>
            )}
            <span className={`mt-2 inline-block rounded px-2 py-0.5 text-xs ${EMAIL_BADGE[person.email_status] ?? EMAIL_BADGE.unknown}`}>{person.email_status}</span>
            {person.email_note && <p className="mt-2 text-xs text-muted">{person.email_note}</p>}
            <form action={findEmailAction.bind(null, id)} className="mt-3">
              <SubmitButton className="btn-ghost w-full justify-center" pending="Checking DNS…">
                {person.email ? "Check again" : "Find email"}
              </SubmitButton>
            </form>
          </section>

          <section className="card p-5">
            <h2 className="mb-2 font-semibold">Outreach</h2>
            {outreach ? (
              <>
                <p className="text-sm text-muted">Status: <span className="text-ink">{outreach.status}</span></p>
                <Link href={`/people/${id}/email`} className="btn-primary mt-3 w-full justify-center">Open email</Link>
              </>
            ) : (
              <form action={draftAction.bind(null, id)}>
                <p className="mb-3 text-sm text-muted">Writes a short email using only the facts above.</p>
                <SubmitButton className="btn-primary w-full justify-center" pending="Writing…">Write email</SubmitButton>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
