import dns from "dns/promises";
import net from "net";

/*
 How we guess + check a founder's work email, without any paid API:
 1. Generate the common patterns (first@, first.last@, ...) for the company domain.
 2. DNS: does the domain accept mail at all (MX records)? Which provider (Google / Microsoft / Zoho)?
 3. Optional SMTP check (RCPT TO) - only if ENABLE_SMTP_PROBE=1. Most clouds and many ISPs block
    port 25, so this is meant to run from a small VPS. We also probe a random address first:
    if that is "accepted" too, the domain is catch-all and we can't confirm anything.
*/

export type Candidate = { email: string; pattern: string; prior: number };

// Rough prior per pattern, from what I've seen on Indian startup sites / team pages.
// founders at small startups very often use first@domain.
const PATTERNS: [string, number, (f: string, l: string) => string][] = [
  ["first", 0.38, (f) => f],
  ["first.last", 0.22, (f, l) => `${f}.${l}`],
  ["firstlast", 0.1, (f, l) => `${f}${l}`],
  ["flast", 0.09, (f, l) => `${f[0]}${l}`],
  ["f.last", 0.06, (f, l) => `${f[0]}.${l}`],
  ["first_last", 0.03, (f, l) => `${f}_${l}`],
  ["firstl", 0.03, (f, l) => `${f}${l[0]}`],
  ["last", 0.02, (_f, l) => l],
];

const clean = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z]/g, "");

export function candidates(fullName: string, domain: string): Candidate[] {
  const parts = fullName.split(/\s+/).map(clean).filter(Boolean);
  const f = parts[0];
  const l = parts.length > 1 ? parts[parts.length - 1] : "";
  return PATTERNS.filter(([, , fn]) => l || fn === PATTERNS[0][2]).map(([pattern, prior, fn]) => ({
    email: `${fn(f, l)}@${domain}`,
    pattern,
    prior,
  }));
}

export type DomainInfo = { domain: string; hasMx: boolean; provider: string; mx: string[] };

async function mxViaDoh(domain: string): Promise<string[] | null> {
  // DNS-over-HTTPS fallback for hosts where plain DNS is blocked
  try {
    const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`, {
      headers: { accept: "application/dns-json" },
      signal: AbortSignal.timeout(5000),
    });
    const json = (await res.json()) as { Status: number; Answer?: { type: number; data: string }[] };
    if (json.Status === 3) return []; // NXDOMAIN
    return (json.Answer ?? [])
      .filter((a) => a.type === 15)
      .map((a) => a.data.split(" "))
      .sort((x, y) => Number(x[0]) - Number(y[0]))
      .map((x) => x[1].replace(/\.$/, "").toLowerCase());
  } catch {
    return null;
  }
}

async function lookupMx(domain: string): Promise<string[] | null> {
  try {
    const recs = await dns.resolveMx(domain);
    return recs.sort((a, b) => a.priority - b.priority).map((r) => r.exchange.toLowerCase());
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== "ENOTFOUND" && code !== "ENODATA") return mxViaDoh(domain); // resolver unreachable, try DoH
    // "no records" from a local resolver can be a sandbox/firewall artefact, so double-check over DoH
    return (await mxViaDoh(domain)) ?? [];
  }
}

export async function checkDomain(domain: string): Promise<DomainInfo> {
  const mx = await lookupMx(domain);
  if (mx === null) return { domain, hasMx: false, provider: "DNS lookup failed", mx: [] };
  const joined = mx.join(" ");
  const provider = /google|googlemail/.test(joined) ? "Google Workspace"
    : /outlook|protection\.outlook/.test(joined) ? "Microsoft 365"
    : /zoho/.test(joined) ? "Zoho Mail"
    : /mimecast|pphosted|proofpoint|barracuda/.test(joined) ? "Security gateway"
    : mx.length ? "Other" : "None";
  return { domain, hasMx: mx.length > 0, provider, mx };
}

type Probe = "accepted" | "rejected" | "unknown";

function rcpt(mxHost: string, email: string, timeoutMs = 8000): Promise<Probe> {
  return new Promise((resolve) => {
    const sock = net.createConnection(25, mxHost);
    const steps = [`EHLO ${process.env.PROBE_HELO || "mail.example.org"}`, `MAIL FROM:<${process.env.PROBE_FROM || "probe@example.org"}>`, `RCPT TO:<${email}>`, "QUIT"];
    let i = 0;
    let result: Probe = "unknown";
    const done = (r: Probe) => { result = r; sock.destroy(); };
    sock.setTimeout(timeoutMs, () => done("unknown"));
    sock.on("error", () => done("unknown"));
    sock.on("close", () => resolve(result));
    sock.on("data", (buf) => {
      const msg = buf.toString();
      const code = Number(msg.slice(0, 3));
      if (i === 3) return done(code >= 200 && code < 300 ? "accepted" : code >= 500 ? "rejected" : "unknown");
      if (code >= 400) return done("unknown");
      if (/^\d{3}-/m.test(msg.split("\n").filter(Boolean).pop() ?? "")) return; // multi-line reply, wait
      sock.write(steps[i++] + "\r\n");
    });
  });
}

export type FindResult = {
  domain: DomainInfo;
  best: string | null;
  status: "verified" | "likely" | "catch-all" | "no-mx" | "unverified";
  note: string;
  candidates: (Candidate & { probe?: Probe })[];
};

export async function findEmail(fullName: string, domain: string): Promise<FindResult> {
  const cands = candidates(fullName, domain);
  const info = await checkDomain(domain);

  if (info.provider === "DNS lookup failed") {
    return { domain: info, best: cands[0].email, status: "unverified", note: "Couldn't reach DNS from this server. Showing the most common pattern.", candidates: cands };
  }
  if (!info.hasMx) {
    return { domain: info, best: null, status: "no-mx", note: "Domain has no MX records, it can't receive mail.", candidates: cands };
  }

  if (process.env.ENABLE_SMTP_PROBE !== "1") {
    return {
      domain: info, best: cands[0].email, status: "unverified", candidates: cands,
      note: `Domain receives mail (${info.provider}). SMTP probe is off, so this is the most common pattern, not a confirmed address.`,
    };
  }

  const mxHost = info.mx[0];
  const randomProbe = await rcpt(mxHost, `zz-${Math.random().toString(36).slice(2, 10)}@${domain}`);
  if (randomProbe === "accepted") {
    return {
      domain: info, best: cands[0].email, status: "catch-all", candidates: cands,
      note: "Domain accepts every address (catch-all). Best guess only; confirm from a public source before sending.",
    };
  }
  if (randomProbe === "unknown") {
    return { domain: info, best: cands[0].email, status: "unverified", candidates: cands, note: "Mail server didn't answer the probe (port 25 blocked or greylisting)." };
  }

  const probed: FindResult["candidates"] = [];
  for (const c of cands.slice(0, 5)) {
    const p = await rcpt(mxHost, c.email);
    probed.push({ ...c, probe: p });
    if (p === "accepted") {
      return { domain: info, best: c.email, status: "verified", candidates: [...probed, ...cands.slice(probed.length)], note: `Mail server accepted ${c.email} and rejected a random address.` };
    }
  }
  return { domain: info, best: null, status: "unverified", candidates: probed, note: "No pattern was accepted. The founder may use a different alias." };
}
