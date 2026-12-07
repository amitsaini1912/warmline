import { llmJson } from "./llm";
import type { Match, Profile } from "./types";

export type Draft = { subject: string; body: string; generatedBy: string };

const firstName = (n: string) => n.split(" ")[0];
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/**
 * Build the list of facts the email is allowed to use. The model gets ONLY these,
 * and we check its output against them afterwards.
 */
export function allowedFacts(me: Profile, m: Match) {
  return {
    sender: {
      name: me.name,
      headline: me.headline,
      education: me.education,
      experience: me.companies,
      skills: me.skills.slice(0, 8),
      projects: me.projects.slice(0, 4),
      goal: me.goal,
      // raw CV text so the model can describe projects accurately instead of guessing
      cv_excerpt: (me.raw_text ?? "").slice(0, 1500),
    },
    recipient: {
      name: m.name,
      role: m.role,
      company: m.startup.name,
      company_does: m.startup.about,
    },
    common_ground: m.reasons.filter((r) => r.kind !== "goal").map((r) => r.text),
    why_this_company: m.startup.why,
  };
}

// Words that show up in generic AI-written cold emails. If the draft has them, we redo it.
const BANNED = [/i hope this (email|message) finds you/i, /i am writing to/i, /\bleverage\b/i, /\bsynergy\b/i,
  /\bpassionate\b/i, /\bdelve\b/i, /\bvisionary\b/i, /\bgame.?chang/i, /\bthrilled\b/i, /—/];

/** Catches the model inventing a school/company/number the facts don't contain. */
export function looksGrounded(body: string, facts: ReturnType<typeof allowedFacts>): boolean {
  const allowed = JSON.stringify(facts).toLowerCase();
  const suspicious = body.match(/\b(IIT|NIT|IIIT|IIM|BITS)\s?[A-Z]?\w*|\b\d{2,}\s?(%|x|k|users|crore|lakh)/g) ?? [];
  return suspicious.every((s) => allowed.includes(s.toLowerCase().trim()));
}

export async function composeEmail(me: Profile, m: Match): Promise<Draft> {
  const facts = allowedFacts(me, m);

  for (let attempt = 0; attempt < 2; attempt++) {
    const out = await llmJson<{ subject: string; body: string }>(
      `You write short cold emails from a student to a startup founder in India.
Rules:
- 80 to 130 words. Plain text. No bullet points. No em dashes.
- Open with the most specific common ground, in one sentence. Don't praise the company in general terms.
- Mention one concrete thing the sender built that is relevant to the company.
- End with one small, specific ask (a 15-minute call, or whether they take interns for a specific kind of work).
- Use ONLY the facts given. Never invent numbers, schools, companies or achievements.
- Sign off with the sender's first name only.
Reply as JSON: {"subject": "...", "body": "..."}. Subject under 8 words, lowercase is fine.`,
      JSON.stringify(facts, null, 1)
    );
    if (!out?.body) break;
    const body = out.body.trim();
    const words = body.split(/\s+/).length;
    if (words > 40 && words < 190 && !BANNED.some((b) => b.test(body)) && looksGrounded(body, facts)) {
      return { subject: out.subject.trim(), body, generatedBy: "ollama" };
    }
  }

  return templateEmail(me, m);
}

/** Deterministic fallback. Picks the opener from the strongest real reason. */
export function templateEmail(me: Profile, m: Match): Draft {
  const top = m.reasons.find((r) => r.kind !== "goal");
  const them = firstName(m.name);
  const co = m.startup.name;

  let opener: string;
  switch (top?.kind) {
    case "education":
      opener = top.text.startsWith("Both studied")
        ? `I study at ${top.text.replace("Both studied at ", "")}, where you studied too, so your name stood out when I was reading about ${co}.`
        : `${top.text.replace("Both are", "As a fellow")}, I've followed what you've built at ${co}.`;
      break;
    case "company":
      opener = `I saw that you were at ${top.text.replace("Both worked at ", "")} before ${co}. I interned there as well.`;
      break;
    case "hometown":
      opener = top.text.includes("started in")
        ? `I'm from ${me.hometown} too, and ${co} starting there is one of the reasons I wanted to write to you.`
        : `I'm also from ${top.text.replace("Both from ", "")}, and I've been following ${co} for a while.`;
      break;
    default:
      opener = `I've been following what you're building at ${co}: ${lowerFirst(m.startup.about.replace(/\.$/, ""))}.`;
  }

  // Prefer the project the matcher linked to this company; otherwise the first project.
  const projReason = m.reasons.find((r) => r.text.startsWith("Your ") && r.text.includes(" project "));
  const project = projReason ? projReason.text.slice(5, projReason.text.indexOf(" project ")) : me.projects[0];
  const area = m.startup.tags.slice(0, 2).join(" and ");
  const built = project
    ? projReason
      ? `One of my recent projects is ${project}, which is why ${co}'s work on ${area} caught my attention.`
      : `One of my recent projects is ${project}, and I'd like to work on real problems in ${area}.`
    : `I mostly work with ${me.skills.slice(0, 3).join(", ") || "backend systems"}, and I'd like to work on real problems in ${area}.`;

  let who = me.headline || `a CS student${me.education[0] ? ` at ${me.education[0]}` : ""}`;
  if (!/^(a|an|the)\s/i.test(who)) who = (/^[aeiou]/i.test(who) ? "an " : "a ") + who;
  const ask = `Would you be open to a 15-minute call, or point me to the right person if ${co} takes interns for engineering?`;

  const body = `Hi ${them},

${opener} I'm ${me.name ? firstName(me.name) : "a student"}, ${who.charAt(0).toLowerCase() + who.slice(1)}.

${built}

${ask}

Thanks,
${me.name ? firstName(me.name) : ""}`.trim();

  const subject = top?.kind === "education" || top?.kind === "hometown"
    ? `${top.text.replace(/^Both (studied at|are|from) /, "").replace(/ alumni$/, "")} student, quick question`
    : `engineering intern at ${co}?`;

  return { subject: subject.toLowerCase(), body, generatedBy: "template" };
}
