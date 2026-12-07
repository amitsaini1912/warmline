// Small helpers so "Indian Institute of Technology, Bombay" and "IIT-B" count as the same school.

const SCHOOL_ALIASES: [RegExp, string][] = [
  [/indian institute of technology[\s,(-]*(\w+)/i, "IIT $1"],
  [/\biit[\s-]*([a-z]+)/i, "IIT $1"],
  [/national institute of technology[\s,(-]*(\w+)/i, "NIT $1"],
  [/\bnit[\s-]+([a-z]+)/i, "NIT $1"],
  [/international institute of information technology[\s,(-]*(\w+)/i, "IIIT $1"],
  [/\biiit[\s-]*([a-z]+)/i, "IIIT $1"],
  [/birla institute of technology|\bbits\b/i, "BITS Pilani"],
  [/motilal nehru|mnnit/i, "MNNIT Allahabad"],
  [/malaviya national|mnit/i, "MNIT Jaipur"],
  [/panjab university|uiet hoshiarpur|pussgrc|sarvanand giri/i, "Panjab University"],
  [/college of engineering,? guindy|\bceg\b/i, "College of Engineering Guindy"],
  [/stanford/i, "Stanford"],
];

const IIT_SHORT: Record<string, string> = { b: "Bombay", d: "Delhi", m: "Madras", k: "Kanpur", kgp: "Kharagpur", r: "Roorkee" };

export function canonSchool(raw: string): string {
  const s = raw.trim();
  for (const [re, out] of SCHOOL_ALIASES) {
    const m = s.match(re);
    if (m) {
      let campus = m[1] ?? "";
      campus = IIT_SHORT[campus.toLowerCase()] ?? campus;
      return out.replace("$1", cap(campus)).trim();
    }
  }
  return s;
}

/** "IIT Bombay" -> "IIT"; used for the weaker "both IIT alumni" signal */
export function schoolFamily(canon: string): string | null {
  const m = canon.match(/^(IIT|NIT|IIIT|IIM)\b/);
  return m ? m[1] : null;
}

export function canonCompany(raw: string): string {
  return raw
    .replace(/\b(pvt\.?|private|ltd\.?|limited|inc\.?|technologies|solutions|software)\b/gi, "")
    .replace(/[^\w\s.&-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s);

const CITY_STATE: Record<string, string> = {
  jaipur: "Rajasthan", jodhpur: "Rajasthan", udaipur: "Rajasthan", kota: "Rajasthan", ajmer: "Rajasthan", kotputli: "Rajasthan",
  hoshiarpur: "Punjab", chandigarh: "Chandigarh", ludhiana: "Punjab", mohali: "Punjab", amritsar: "Punjab",
  delhi: "Delhi", "new delhi": "Delhi", noida: "Uttar Pradesh", gurugram: "Haryana", gurgaon: "Haryana",
  mumbai: "Maharashtra", pune: "Maharashtra", bengaluru: "Karnataka", bangalore: "Karnataka",
  hyderabad: "Telangana", chennai: "Tamil Nadu", trichy: "Tamil Nadu", kolkata: "West Bengal",
  ahmedabad: "Gujarat", lucknow: "Uttar Pradesh", patna: "Bihar", indore: "Madhya Pradesh", bhopal: "Madhya Pradesh",
};
export const KNOWN_CITIES = Object.keys(CITY_STATE);

export function stateOf(place: string | null | undefined): string | null {
  if (!place) return null;
  const p = place.toLowerCase();
  for (const [city, state] of Object.entries(CITY_STATE)) if (p.includes(city)) return state;
  for (const state of new Set(Object.values(CITY_STATE))) if (p.includes(state.toLowerCase())) return state;
  return null;
}

export const uniq = <T,>(arr: T[]) => [...new Set(arr.filter(Boolean))];
