import { llmJson } from "./llm";
import { canonSchool, KNOWN_CITIES, uniq } from "./normalize";
import type { Profile } from "./types";

// Skills we look for in a CV. Not exhaustive, just what shows up in most Indian CS resumes.
const SKILLS = [
  "java", "spring boot", "spring", "python", "javascript", "typescript", "node.js", "express", "react", "next.js",
  "sql", "mysql", "postgresql", "mongodb", "redis", "kafka", "docker", "kubernetes", "aws", "gcp", "azure",
  "rest api", "graphql", "microservices", "git", "linux", "html", "css", "tailwind", "go", "rust",
  "machine learning", "deep learning", "nlp", "pytorch", "tensorflow", "scikit-learn", "pandas",
  "llm", "rag", "langchain", "claude", "openai", "mcp", "ai agents", "tool use", "fastapi", "flask", "django",
  "selenium", "testng", "junit", "rest assured", "dsa", "system design",
];

const SECTION = /^(education|experience|work experience|internships?|projects?|skills|technical skills|certifications?|achievements|interests|hobbies)\b/i;

function sections(text: string) {
  const out: Record<string, string[]> = { top: [] };
  let cur = "top";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(SECTION);
    if (m && line.length < 40) {
      cur = m[1].toLowerCase().replace(/s$/, "").replace("work experience", "experience").replace("internship", "experience")
        .replace("technical skill", "skill").replace("hobbie", "interest");
      out[cur] ??= [];
      continue;
    }
    (out[cur] ??= []).push(line);
  }
  return out;
}

/** Rule-based extraction. Good enough for a clean one-page CV, and the user can edit everything after. */
export function extractRules(text: string): Partial<Profile> {
  const sec = sections(text);
  const lower = text.toLowerCase();

  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? "";
  const firstLine = sec.top[0] ?? "";
  const name = /^[A-Za-z][A-Za-z .]{2,40}$/.test(firstLine) && firstLine.split(" ").length <= 4 ? firstLine : "";

  const eduLines = (sec.education ?? []).concat(sec.top);
  const education = uniq(
    eduLines
      .filter((l) => /(iit|nit|iiit|bits|university|institute|college|school of)/i.test(l))
      .map((l) => l.split(/[|,–—]| - /).find((part) => /(iit|nit|iiit|bits|university|institute|college|school of)/i.test(part)) ?? l)
      .map((l) => canonSchool(l))
      .filter((l) => l.length < 70)
  );

  // Experience lines usually look like "Backend Intern | Platinum Software | Jun 2025 – Aug 2025"
  const companies = uniq(
    (sec.experience ?? [])
      .filter((l) => /(intern|engineer|developer|analyst|associate|sde|trainee)/i.test(l) && !/^[•\-*]/.test(l))
      .flatMap((l) => l.split(/\s*[|,–—@]\s*|\s+-\s+|\s+at\s+/i))
      .map((p) => p.trim())
      .filter((p) => p && !/(intern|engineer|developer|analyst|associate|sde|trainee|\d{4}|present|remote|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(p))
      .filter((p) => p.length > 1 && p.length < 40)
  );

  const skills = SKILLS.filter((s) => new RegExp(`(^|[^a-z])${s.replace(/[.+]/g, "\\$&")}([^a-z]|$)`, "i").test(lower));

  const projects = uniq(
    (sec.project ?? [])
      .filter((l) => !/^[•\-*]/.test(l) && l.length < 90)
      .map((l) => l.split(/[|–—]/)[0].trim())
  ).slice(0, 6);

  const topText = sec.top.slice(0, 8).join(" ").toLowerCase();
  const city = KNOWN_CITIES.find((c) => topText.includes(c));
  const hometown = city ? city[0].toUpperCase() + city.slice(1) : "";

  const interests = uniq((sec.interest ?? []).join(", ").split(/[,;•]/).map((s) => s.trim()).filter((s) => s && s.length < 30));

  return { name, email, education, companies, skills, projects, hometown, interests };
}

type LlmProfile = Partial<Pick<Profile, "name" | "headline" | "education" | "companies" | "skills" | "projects" | "interests" | "hometown">>;

/** Rules first, then let the local model fill gaps. We only union lists, never overwrite what rules found. */
export async function extractProfile(text: string): Promise<{ profile: Partial<Profile>; usedLlm: boolean }> {
  const rules = extractRules(text);

  const llm = await llmJson<LlmProfile>(
    `You extract facts from a resume. Reply with JSON only:
{"name": string, "headline": string, "education": string[], "companies": string[], "skills": string[], "projects": string[], "interests": string[], "hometown": string}
- education: institution names only
- companies: employers / internship companies only, not the candidate's college or projects
- headline: one line like "Final-year CSE student, backend developer"
- Only include facts that are written in the resume. Use "" or [] if missing.`,
    text.slice(0, 6000)
  );

  if (!llm) return { profile: rules, usedLlm: false };

  const merge = (a: string[] = [], b: unknown = []) => uniq([...a, ...(Array.isArray(b) ? b.map(String) : [])]);
  return {
    usedLlm: true,
    profile: {
      ...rules,
      name: rules.name || String(llm.name ?? ""),
      headline: String(llm.headline ?? ""),
      hometown: rules.hometown || String(llm.hometown ?? ""),
      education: merge(rules.education, (llm.education ?? []).map((e) => canonSchool(String(e)))),
      companies: merge(rules.companies, (llm.companies ?? []).map((c) => String(c).trim())),
      skills: merge(rules.skills, (llm.skills ?? []).map((s) => String(s).toLowerCase())),
      projects: merge(rules.projects, llm.projects).slice(0, 8),
      interests: merge(rules.interests, llm.interests),
    },
  };
}
