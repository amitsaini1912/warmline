// Runs the email finder over every founder in the database and writes a domain-level report.
// Usage: npx tsx scripts/email-sample.ts            (DNS + patterns only)
//        ENABLE_SMTP_PROBE=1 npx tsx scripts/email-sample.ts   (from a VPS with port 25 open)
//
// The report deliberately stores domain-level results only (MX provider, catch-all, status counts),
// not guessed personal addresses, since this file goes into a public repo.
import fs from "fs";
import path from "path";
import { findEmail } from "../src/lib/emailfinder";

type Startup = { name: string; domain: string; founders: { name: string }[] };

async function main() {
  const startups: Startup[] = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "startups.json"), "utf8"));
  const rows: { startup: string; domain: string; provider: string; status: string; founders: number }[] = [];
  const statusCount: Record<string, number> = {};

  for (const s of startups) {
    let domainStatus = "";
    let provider = "";
    for (const f of s.founders) {
      const r = await findEmail(f.name, s.domain);
      statusCount[r.status] = (statusCount[r.status] ?? 0) + 1;
      domainStatus = r.status;
      provider = r.domain.provider;
    }
    rows.push({ startup: s.name, domain: s.domain, provider, status: domainStatus, founders: s.founders.length });
    process.stdout.write(".");
  }

  const providers: Record<string, number> = {};
  for (const r of rows) providers[r.provider] = (providers[r.provider] ?? 0) + 1;

  const report = {
    generated_at: new Date().toISOString(),
    smtp_probe: process.env.ENABLE_SMTP_PROBE === "1",
    startups: rows.length,
    founders: rows.reduce((a, r) => a + r.founders, 0),
    founder_status_counts: statusCount,
    mail_providers: providers,
    domains: rows,
  };
  fs.writeFileSync(path.join(__dirname, "..", "data", "email-sample-report.json"), JSON.stringify(report, null, 2));
  console.log("\n", JSON.stringify({ ...report, domains: undefined }, null, 2));
}

main();
