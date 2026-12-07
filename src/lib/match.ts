import { canonCompany, canonSchool, key, schoolFamily, stateOf } from "./normalize";
import type { Match, Person, Profile, Reason } from "./types";

// Maps what a candidate writes on a CV to the tags we put on startups.
const SKILL_TO_TAGS: Record<string, string[]> = {
  java: ["backend"], "spring boot": ["backend"], spring: ["backend"], "node.js": ["backend"], express: ["backend"],
  go: ["backend"], rust: ["backend", "rust"], sql: ["backend", "data"], postgresql: ["backend", "data"], mysql: ["backend"],
  kafka: ["backend", "scale"], redis: ["backend", "scale"], microservices: ["backend", "scale"], "system design": ["scale"],
  "rest api": ["apis", "backend"], graphql: ["graphql", "apis"], python: ["backend", "data", "ai"],
  react: ["consumer", "design"], "next.js": ["consumer"], typescript: ["devtools"],
  "machine learning": ["ml", "ai", "recommendations"], "deep learning": ["ai", "ml"], nlp: ["ai", "llm", "indic"],
  llm: ["ai", "llm"], rag: ["ai", "llm"], claude: ["ai", "llm", "agents"], mcp: ["mcp", "agents", "ai"],
  "ai agents": ["agents", "ai"], "tool use": ["agents"], selenium: ["testing"], testng: ["testing"],
  docker: ["devtools", "cloud"], kubernetes: ["cloud", "scale"], aws: ["cloud"],
};

const INTEREST_TO_TAGS: [RegExp, string[]][] = [
  [/payment|fintech|upi|fraud|risk/i, ["payments", "fintech"]],
  [/\bai\b|llm|agent|genai|gen ai/i, ["ai", "agents", "llm"]],
  [/gate|exam|edtech|teaching/i, ["edtech", "gate"]],
  [/marketplace|barber|kirana|local/i, ["marketplace", "smb", "bharat"]],
  [/hiring|career|job/i, ["hiring", "careers"]],
  [/open.?source/i, ["open source"]],
  [/devtool|developer tool|api/i, ["devtools", "apis"]],
];

type TagSource = { from: "skill" | "project" | "interest"; text: string };

/** tag -> where it came from in the user's profile, so reasons can quote the user's own words */
export function profileTags(p: Profile): Map<string, TagSource[]> {
  const tags = new Map<string, TagSource[]>();
  const add = (t: string, src: TagSource) => {
    const list = tags.get(t) ?? [];
    if (!list.some((x) => x.text === src.text)) list.push(src);
    tags.set(t, list);
  };
  for (const s of p.skills) for (const t of SKILL_TO_TAGS[s.toLowerCase()] ?? []) add(t, { from: "skill", text: s });
  for (const proj of p.projects) for (const [re, ts] of INTEREST_TO_TAGS) if (re.test(proj)) ts.forEach((t) => add(t, { from: "project", text: proj }));
  for (const text of [...p.interests, p.goal ?? "", p.headline ?? ""])
    for (const [re, ts] of INTEREST_TO_TAGS) if (re.test(text)) ts.forEach((t) => add(t, { from: "interest", text }));
  return tags;
}

export function scorePerson(p: Profile, person: Person, tags = profileTags(p)): Match {
  const reasons: Reason[] = [];

  // 1. Same college: the strongest warm signal in Indian startup circles
  const mySchools = p.education.map(canonSchool);
  const theirSchools = person.education.map(canonSchool);
  const sameSchool = theirSchools.find((s) => mySchools.some((m) => key(m) === key(s)));
  if (sameSchool) {
    reasons.push({ kind: "education", text: `Both studied at ${sameSchool}`, weight: 35 });
  } else {
    const fam = theirSchools.map(schoolFamily).find((f) => f && mySchools.map(schoolFamily).includes(f));
    if (fam) reasons.push({ kind: "education", text: `Both are ${fam} alumni`, weight: 10 });
  }

  // 2. Worked at the same company
  const myCos = p.companies.map((c) => key(canonCompany(c)));
  const sharedCo = person.companies.find((c) => myCos.includes(key(canonCompany(c))));
  if (sharedCo) reasons.push({ kind: "company", text: `Both worked at ${sharedCo}`, weight: 30 });

  // 3. Same city or same state
  const myState = stateOf(p.hometown);
  const theirPlace = person.hometown || null;
  if (p.hometown && theirPlace && theirPlace.toLowerCase().includes(p.hometown.toLowerCase())) {
    reasons.push({ kind: "hometown", text: `Both from ${p.hometown}`, weight: 20 });
  } else if (myState && stateOf(theirPlace) === myState) {
    reasons.push({ kind: "hometown", text: `Both from ${myState}`, weight: 12 });
  } else if (p.hometown && person.startup.city.toLowerCase().includes(p.hometown.toLowerCase())) {
    reasons.push({ kind: "hometown", text: `${person.startup.name} started in ${p.hometown}, your hometown`, weight: 10 });
  }

  // 4. What the startup does vs what the user has built (strong) and what they know (weaker)
  const srcs = person.startup.tags.flatMap((t) => (tags.get(t) ?? []).map((src) => ({ tag: t, ...src })));
  const projectHit = srcs.find((x) => x.from === "project");
  if (projectHit) {
    const projTags = [...new Set(srcs.filter((x) => x.text === projectHit.text).map((x) => x.tag))];
    reasons.push({
      kind: "skills",
      text: `Your ${projectHit.text} project is close to ${person.startup.name}'s work on ${projTags.slice(0, 2).join(" and ")}`,
      weight: 12 + 6 * Math.min(projTags.length, 3),
    });
  }
  const interestTags = [...new Set(srcs.filter((x) => x.from === "interest").map((x) => x.tag))].filter((t) => !projectHit || !srcs.some((x) => x.tag === t && x.from === "project"));
  if (interestTags.length) {
    reasons.push({ kind: "interest", text: `${person.startup.name} is in ${interestTags.slice(0, 2).join(" / ")}, which you said you're interested in`, weight: Math.min(6 * interestTags.length, 14) });
  }
  const skillHits = srcs.filter((x) => x.from === "skill");
  if (skillHits.length) {
    const tagList = [...new Set(skillHits.map((x) => x.tag))];
    const skillList = [...new Set(skillHits.map((x) => x.text))];
    reasons.push({ kind: "skills", text: `Uses ${tagList.slice(0, 2).join(" / ")} skills you have (${skillList.slice(0, 3).join(", ")})`, weight: Math.min(3 * tagList.length, 10) });
  }

  // 5. Small boost for founders/CEOs: they're the ones who reply to cold emails at startups
  if (/founder|ceo|cto/i.test(person.role)) reasons.push({ kind: "goal", text: `${person.role}, can make the hiring call`, weight: 4 });

  const score = Math.min(100, reasons.reduce((a, r) => a + r.weight, 0));
  reasons.sort((a, b) => b.weight - a.weight);
  return { ...person, score, reasons };
}

export function rank(p: Profile, people: Person[]): Match[] {
  const tags = profileTags(p);
  return people
    .map((x) => scorePerson(p, x, tags))
    .sort((a, b) => b.score - a.score || a.startup.name.localeCompare(b.startup.name));
}
