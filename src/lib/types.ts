export type Profile = {
  name: string;
  email: string;
  headline: string;
  hometown: string;
  goal: string;
  education: string[];
  companies: string[];
  skills: string[];
  interests: string[];
  projects: string[];
  raw_text?: string;
};

export type Person = {
  id: number;
  name: string;
  role: string;
  education: string[];
  companies: string[];
  hometown: string | null;
  email: string | null;
  email_status: string;
  email_note: string | null;
  startup: {
    id: number; name: string; domain: string; city: string; sector: string;
    stage: string; about: string; tags: string[]; why: string;
  };
};

export type Reason = { kind: "education" | "company" | "hometown" | "skills" | "interest" | "goal"; text: string; weight: number };

export type Match = Person & { score: number; reasons: Reason[] };

export const OUTREACH_STATUSES = ["draft", "sent", "opened", "replied", "follow_up", "meeting", "no_response"] as const;
export type OutreachStatus = (typeof OUTREACH_STATUSES)[number];
