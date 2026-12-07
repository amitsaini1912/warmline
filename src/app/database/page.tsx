import { startupsWithCounts } from "@/lib/repo";

export default function DatabasePage() {
  const rows = startupsWithCounts();
  const founders = rows.reduce((a, r) => a + r.founders, 0);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Startup database</h1>
        <p className="mt-1 max-w-2xl text-muted">
          {rows.length} Indian startups and {founders} founders I'd actually want to work at, picked by hand.
          Founder backgrounds come from public sources (company sites, YC/WEF profiles, news). Source file: <code className="text-xs">data/startups.json</code>.
        </p>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
            <tr><th className="p-3">Startup</th><th className="p-3">Sector</th><th className="p-3">City</th><th className="p-3">Founders</th><th className="p-3">Why it's here</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="p-3"><div className="font-medium">{r.name}</div><a className="text-xs text-muted hover:underline" href={`https://${r.domain}`} target="_blank" rel="noreferrer">{r.domain}</a></td>
                <td className="p-3 text-stone-700">{r.sector}</td>
                <td className="p-3 text-stone-700">{r.city}</td>
                <td className="p-3 tabular-nums">{r.founders}</td>
                <td className="max-w-md p-3 text-stone-700">{r.why}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
