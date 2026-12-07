# Warmline

A cold-email tool for reaching founders of Indian startups. You add your background, it ranks founders by what you actually have in common (college, past company, hometown, the kind of work you've done), shows why, and writes a short email that only uses those facts. You review it, send a test to yourself, and track what happens.

Built for the Proofr full-stack internship assignment, using [Mapped](https://mpped.com) as the reference.

No API keys. No paid services. The AI parts run on a local open-source model through Ollama, and everything has a fallback, so the app works even without a model.

## Flow

1. **Your background** (`/profile`): upload a PDF/text CV or paste it. Rules pull out education, companies, skills, projects, hometown. If Ollama is running, a local model fills the gaps. You can edit everything.
2. **Find people** (`/people`): 69 founders from 41 startups, ranked with a score and the reasons behind it.
3. **Profile view** (`/people/[id]`): founder background, company info, "what you have in common", email lookup.
4. **Review and send** (`/people/[id]/email`): editable draft, rewrite, test send to your own inbox.
5. **Outreach** (`/tracker`): status per person (draft, sent, opened, replied, follow up, meeting, no response) with a history log.

There is also `/database` with the full startup list and why each one is on it.

## Setup

Needs Node 20+.

```bash
git clone https://github.com/amitsaini1912/warmline.git
cd warmline
npm install
npm run dev
```

Open http://localhost:3000. The database (SQLite) is created and seeded from `data/startups.json` on first run.

### Optional: local model

```bash
# install from https://ollama.com, then
ollama pull qwen2.5:3b
ollama serve
```

The sidebar shows "Local AI on" when the app can reach it. I went with `qwen2.5:3b` because it runs fine on a laptop and follows the JSON format reliably. Any Ollama model works, set `OLLAMA_MODEL`.

### Optional: real test sends

Without SMTP settings, test sends go to a throwaway [Ethereal](https://ethereal.email) inbox and you get a preview link. To get them in your own Gmail, create an app password and fill the `SMTP_*` values in `.env.local` (see `.env.example`). Sends always go to **your** address, never to the founder.

## Email finding

```bash
npx tsx scripts/email-sample.ts
```

Runs the finder over every founder in the database and writes `data/email-sample-report.json` (domain-level only: mail provider and status, no guessed personal addresses in the repo). On the current sample all 41 domains have MX records and 37 of them are on Google Workspace. Details in the methodology doc.

## Project structure

```
data/startups.json        the startup + founder database (hand-built)
scripts/email-sample.ts   batch run of the email finder
src/lib/db.ts             SQLite setup, schema, seeding
src/lib/extract.ts        CV -> facts (rules + optional LLM)
src/lib/match.ts          scoring and reasons
src/lib/compose.ts        email writing (LLM with grounding check, template fallback)
src/lib/emailfinder.ts    pattern guess + MX lookup + optional SMTP check
src/lib/mailer.ts         test sends (SMTP or Ethereal)
src/app/                  pages and server actions (Next.js App Router)
```

## Stack

Next.js 15 (App Router, server actions), TypeScript, Tailwind, SQLite via better-sqlite3, Ollama for the local model, nodemailer for sends.

## Known limitations

- On Vercel the SQLite file lives in `/tmp`, so the hosted demo resets on cold starts. Locally it persists.
- The hosted demo has no Ollama, so it runs in template mode.
- Founder backgrounds are only as complete as public sources. Empty fields stay empty instead of guessing.
- SMTP verification needs port 25, which most home connections and clouds block.
