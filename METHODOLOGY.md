# Warmline: Methodology

Amit Kumar Saini · Proofr Full-Stack Tech Internship assignment · December 2026

Repo: https://github.com/amitsaini1912/warmline

## Approach

The way I read the brief: Mapped works because a cold email from a stranger gets ignored, but a cold email that opens with something real you share ("I'm also from Jaipur", "we both interned at X") gets read. So the product is not really "an email writer". It's a pipeline that finds the overlap between two people and then gets out of the way.

That gave me three rules I tried to stick to:

1. **Every claim in an email has to come from data.** If the tool doesn't know where a founder studied, it says "not in our data" instead of guessing. The model is never allowed to add facts.
2. **Show the reasoning.** Each match shows the reasons and the points behind its score, so the user can disagree with the ranking.
3. **Work without AI.** The local model makes things better, but extraction, matching and emails all have a rule-based path. The hosted demo runs entirely on that path.

What I built, screen by screen, following Mapped's flow:

| Mapped screen | Warmline |
|---|---|
| Add your background | Upload a PDF/text CV or paste it. Facts are extracted and shown as editable tags (education, companies, skills, projects, interests, hometown) plus a "what are you looking for" line. |
| Find the right people | Ranked list of 69 founders with a score and the top reasons, filters by sector, search, and "strong matches only". |
| Profile view | Founder background, company info, why the startup is on my list, other founders at the same company, email lookup. |
| Review and send | Editable subject/body, "Rewrite", word count, the list of facts the email is allowed to use, and test send to my own inbox. |
| Track outreach | Table with status per person, a history log, and a nudge for anything sent 5+ days ago with no reply. |

From brief to product: I started from the data model (profile, startups, people, outreach, events), because once that was right the screens were mostly forms and lists. Then matching, since that's the core. Email writing came last, and I spent most of that time on what the model is *not* allowed to do.

## Data sourcing

**41 startups, 69 founders**, all in India, picked by hand. The file is `data/startups.json`.

How I chose them: I asked "would I actually want to work there as a backend / AI engineer?" and wrote the reason down for each one (it shows up in the app as "Why it's on my list"). That ended up in a few clusters:

- **Payments / fintech** (Razorpay, Juspay, PhonePe, Zerodha, CRED, Groww...) because my main project is a payment risk engine.
- **AI and developer tools** (Composio, Emergent, Sarvam, Postman, Hasura, BrowserStack...) because that's where I want to grow, and I did the Claude developer certification.
- **Products for Bharat** (Meesho, Khatabook, Apna, Rapido, Physics Wallah...) because these are the users I understand, and my own side ideas (a barber-shop queue app, a kirana-wholesaler app) are for the same people.
- **Jaipur / Rajasthan links** (CarDekho started in Jaipur; Unacademy co-founder Roman Saini is from Rajasthan) because hometown is a strong opener.

Where the founder data comes from: company websites and about pages, YC company pages, World Economic Forum profiles, and news coverage (YourStory, Inc42, Entrepreneur India). For each founder I stored name, role, education, past companies, and hometown when it's public. When I couldn't confirm something from a public source, I left it empty. A smaller database that's right is more useful here than a big one that makes the emails lie.

What I did not do: scrape LinkedIn or any site against its terms. The profile page links out to a LinkedIn search so the user can check things themselves.

How I'd grow it: the Startup India / DPIIT recognised startups list and the YC directory (filtered to India) for the company list, then company "about" / "team" pages for founders. A small script can pull those pages, and a local model can turn the text into the same JSON schema, with a human check before anything goes in.

## Email-finding method

Code: `src/lib/emailfinder.ts`. Batch run: `scripts/email-sample.ts`.

**Step 1: generate candidates.** For each founder, build the usual patterns on the company domain, ordered by how common they are: `first@`, `first.last@`, `firstlast@`, `flast@`, `f.last@`, `first_last@`, `firstl@`, `last@`. At small and mid-sized Indian startups, founders very often use `first@domain`, so that goes first.

**Step 2: check the domain.** DNS MX lookup (with a DNS-over-HTTPS fallback when the server can't reach a resolver). No MX means nobody there can receive mail. The MX hosts also tell us the provider. On my sample of 41 domains, all have MX records: **37 Google Workspace, 2 Microsoft 365, 2 behind a security gateway.**

**Step 3: SMTP check (optional, `ENABLE_SMTP_PROBE=1`).** Connect to the MX on port 25 and go up to `RCPT TO` without sending anything. First probe a random address like `zz-8f3k2@domain`:
- if that's accepted, the domain is **catch-all** and the check can't tell us anything, so we mark it "catch-all, best guess only";
- if it's rejected, try the patterns in order; the first one the server accepts is **verified**.

Google Workspace (90% of my sample) normally rejects unknown users at `RCPT TO`, so this works for most of the list. It needs outbound port 25, which home ISPs and most clouds block, so it would run from a small VPS. I didn't run the SMTP step against the real founders during the assignment; the batch report uses steps 1 and 2.

**Step 4: for what's left** (catch-all, gateway domains, no pattern accepted), look for the address in public places the founder put it themselves: personal site, YC page, X/Twitter bio, blog, conference speaker pages. If it's not public, the tool keeps it as "unverified" and the user decides.

**What it costs per 1,000 founders:**

| Approach | Cost per 1,000 | Notes |
|---|---|---|
| This method (patterns + DNS + SMTP from a VPS) | about $5 (₹400–450) | One small VPS for a month (~€4–5). Roughly 5 SMTP checks per founder, about 5,000 checks, well within one machine. Plus manual lookup for the 10–20% that end up catch-all or unknown, roughly 1–2 hours. |
| Same, verified by a paid verifier instead of own SMTP | about $8–20 | Bouncer lists $8 per 1,000 verifications; ZeroBounce's smallest pack is $39 for 2,000 (~$19.50 per 1,000). Still uses our pattern guesses. |
| Paid finder (Hunter) | ~$100 | Hunter Starter is $49/month for 500 searches, so ~$98 per 1,000 finds, before any verification. |

(Prices from the vendors' pricing pages in December 2026.) The free method gets most of the way because the expensive part of finding an email, knowing the pattern, is mostly predictable at startups.

Rules I'd follow in production: only work emails, never personal ones; cache results so the same domain isn't probed again; keep probe volume low and from a properly configured host; and respect opt-outs.

## Matching and personalisation

Code: `src/lib/match.ts`, `src/lib/compose.ts`.

**Matching** is a transparent score, not a black box. Each signal adds points and a reason:

| Signal | Points | Example reason |
|---|---|---|
| Same college | 35 | Both studied at IIT Bombay |
| Same company | 30 | Both worked at Flipkart |
| Same college "family" | 10 | Both are IIT alumni |
| Same city / same state | 20 / 12 | Both from Jaipur |
| Startup is in your hometown | 10 | CarDekho started in Jaipur |
| Your project matches their work | 12 + 6 per tag | Your Payment Risk Engine project is close to Juspay's work on payments and fintech |
| Their area matches your stated interests | up to 14 | Juspay is in open source, which you said you're interested in |
| Your skills match their stack | up to 10 | Uses backend skills you have (java, spring boot) |
| Founder / CEO / CTO | 4 | Can make the hiring call |

Names are normalised before comparing ("Indian Institute of Technology, Bombay", "IIT-B" and "IIT Bombay" are the same), and skills are mapped to the tags on each startup. The reason text uses the user's own words (their project name), so it can go straight into an email.

Shared background is weighted higher than skill overlap on purpose: "we're from the same place" gets a reply, "I also know Java" doesn't.

**Keeping emails true and personal:**

- The model gets a JSON object with only allowed facts: the user's profile, the CV text, the founder's role and company, and the common-ground reasons. Nothing else.
- Prompt rules: 80–130 words, open with the most specific common ground, mention one relevant project, one small ask, no em dashes, no invented numbers/schools/companies.
- After generation, a check scans for college names and numbers ("IIT X", "40%", "10k users") that aren't in the allowed facts, plus a list of words that make emails sound generated ("I hope this finds you well", "leverage", "passionate"...). If it fails, it retries once, then falls back to the template.
- The template is built from the strongest reason, so even without a model the first line is specific.
- On the review screen, the facts the email may use are listed next to the editor, so the user can spot anything that doesn't belong.
- Founders with no real overlap are shown as "probably skip". Sending a generic email to them is worse than not sending one.

## Tools and AI used

- **Claude (Anthropic)** as a coding assistant: I used it to scaffold parts of the app, write and review code, and talk through design decisions (matching weights, the grounding check, the email-finding cost maths). I made the product decisions and reviewed and tested what went in.
- **Ollama + Qwen 2.5 (3B)**, open-source and local, for CV extraction and email writing inside the app. Picked because it runs on a laptop and is good at returning valid JSON.
- **Ethereal** (free fake SMTP inbox) for test sends when no SMTP is configured.
- **Cloudflare DNS-over-HTTPS** (free) as a fallback for MX lookups.
- Public sources for the database: company sites, YC, WEF, YourStory, Inc42, Entrepreneur India.

## Tech stack and architecture

```
Browser ──> Next.js (App Router, server components + server actions)
              ├── src/lib/extract.ts      CV text -> facts  (rules, + Ollama if available)
              ├── src/lib/match.ts        profile x founders -> score + reasons
              ├── src/lib/compose.ts      reasons -> email  (Ollama + grounding check, or template)
              ├── src/lib/emailfinder.ts  patterns -> MX -> optional SMTP check
              ├── src/lib/mailer.ts       test send (SMTP or Ethereal), always to the user
              └── src/lib/db.ts           SQLite (profile, startups, people, outreach, events)
                                          seeded from data/startups.json
Ollama (local) <── HTTP, optional
```

Why these choices:

- **Next.js with server actions**: one codebase, one deploy, no separate API to maintain for a tool this size. Pages read from SQLite directly on the server.
- **SQLite**: zero setup, the whole database is one file, and the data is small. The schema maps 1:1 to Postgres if it ever needs to.
- **Ollama**: the brief says open-source models and no API keys. Running locally also means the user's CV never leaves their machine.
- **Everything has a fallback**, so the hosted version works without a GPU or a model server.

## Costs

**Running it today:** ₹0. Vercel hobby tier for hosting, SQLite file, local model on my own laptop, Ethereal or Gmail for test sends.

**At scale** (say 10,000 users, each writing ~30 emails a month = 300k emails/month):

- **LLM:** a small model on one rented GPU (an L4-class card is roughly $0.7–1 per hour). A 3B model writes a 120-word email in a second or two, so 300k emails is under ~150 GPU-hours a month, about $100–150. Or keep it on the user's device.
- **Database:** move to managed Postgres, about $20–50/month at this size.
- **Email finding:** shared across users because founders repeat. With ~20k unique founders, the method above is around $100 total, then mostly cache hits.
- **Sending:** through the user's own Gmail/Outlook (OAuth), so no sending cost and better deliverability than a shared domain.

Roughly **$300–400 a month**, or about 3–4 cents per user.

## Limitations and trade-offs

- **Small database.** 41 startups / 69 founders, hand-built. I chose correct over big. Some founders have empty education or company fields because I couldn't confirm them.
- **Hosted demo resets.** On Vercel the SQLite file lives in `/tmp`. Fine for a demo, not for real use; Postgres fixes it.
- **No model on the hosted demo.** It runs in template mode. The emails are decent but less varied.
- **SMTP verification not run on real founders.** Port 25 is blocked where I built this, and I didn't want to probe real people's inboxes during an assignment. The batch report covers patterns + MX.
- **CV parsing is rule-based first.** Works for normal one-page CVs. Unusual layouts need the model or manual edits, which is why every field is editable.
- **Opens and replies are tracked by hand.** Real tracking needs Gmail/Outlook integration (reading replies) and I cut it.
- **Cut on purpose:** sequences/follow-up automation, open tracking pixels (they hurt deliverability and feel creepy for 1:1 emails), and multi-user auth.

## Beyond the product

What I'd add next, in order:

1. **Send from the user's own inbox (Gmail/Outlook OAuth) and read replies.** Then the tracker updates itself, and "follow up in 5 days" becomes a one-click draft.
2. **Warm paths, not just cold emails.** Proofr is a community. If someone in the community already knows the founder or worked at the startup, "ask X for an intro" beats any cold email. The match score should include "people in the community who can introduce you".
3. **Signals that make an email timely:** the startup just raised, posted a job, launched something. "Saw you're hiring backend engineers after the Series B" is a better opener than anything about the past.
4. **Learn from replies.** Every reply/no-reply is a label. After a few hundred, the weights in the scoring table can be learned instead of hand-set (which openers and which reasons actually get replies).
5. **The other side of the marketplace.** Founders could opt in to receiving outreach, with filters ("only people from Tier-2 colleges who've shipped a payments project"). That turns cold email into a two-sided hiring channel, which fits what Proofr does.

How I'd engineer it to scale: Postgres instead of SQLite; a queue (BullMQ/Redis) for extraction, email finding and generation so the UI never waits on a model; one shared, cached company/founder table with per-user overlays; a small model served behind one internal endpoint so it can be swapped; and rate limits per user so nobody uses it to spam.

If I were the product owner, I'd keep it narrow: early-career people in India reaching startups. Mapped is for finance; the India startup version has a different problem. Most students don't have the IIT/ex-Flipkart network, so the product's job is to find the overlap they *do* have (same state, same kind of project, same community) and make it count. I'd measure one thing: reply rate per email sent, not emails sent.
