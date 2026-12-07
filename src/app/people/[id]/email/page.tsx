import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EmailEditor } from "./EmailEditor";
import { scorePerson } from "@/lib/match";
import { eventsFor, getOutreach, getPerson, getProfile } from "@/lib/repo";

export default async function EmailPage({ params }: { params: Promise<{ id: string }> }) {
  const me = getProfile();
  if (!me) redirect("/profile");
  const id = Number((await params).id);
  const person = getPerson(id);
  if (!person) notFound();
  const o = getOutreach(id);
  if (!o) redirect(`/people/${id}`);

  const m = scorePerson(me, person);

  return (
    <div className="space-y-6">
      <Link href={`/people/${id}`} className="text-sm text-muted hover:text-ink">← {person.name}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Review and send</h1>
        <p className="mt-1 text-muted">Edit anything that doesn't sound like you. Sends go to your own inbox during testing.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2">
          <EmailEditor
            personId={id}
            to={person.email ? `${person.name} <${person.email}>` : `${person.name} (email not found yet)`}
            testTo={process.env.TEST_RECIPIENT || me.email}
            initialSubject={o.subject}
            initialBody={o.body}
            generatedBy={o.generated_by}
            status={o.status}
          />
        </div>
        <aside className="space-y-4">
          <div className="card p-4">
            <h3 className="mb-2 text-sm font-semibold">Facts the email may use</h3>
            <ul className="space-y-1 text-sm text-stone-700">
              {m.reasons.filter((r) => r.kind !== "goal").map((r) => <li key={r.text}>• {r.text}</li>)}
              {me.projects.slice(0, 2).map((p) => <li key={p}>• You built: {p}</li>)}
            </ul>
            <p className="mt-3 text-xs text-muted">If the email claims anything not on this list, fix it before sending.</p>
          </div>
          <div className="card p-4">
            <h3 className="mb-2 text-sm font-semibold">History</h3>
            <ul className="space-y-1 text-xs text-muted">
              {eventsFor(o.id).map((e) => (
                <li key={e.id}>{new Date(e.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}: <span className="text-ink">{e.type}</span>{e.note ? ` (${e.note})` : ""}</li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
