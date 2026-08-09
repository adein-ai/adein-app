# Marketing Site

The public site at **cleraeoai.com**. Product name in copy: **ClerAEO AI**.

⚠️ **Status: work in progress, uncommitted.** The glossary / compare / pricing pages exist in
the working tree and currently break `next build` (missing `app/components/site/glossary`
module). This must be finished and committed before any release. See [[Current Status]].

## What exists

- **Homepage** with dark/light toggle (toggle sits at the extreme right of the brand section),
  particle stage, preloader, site chrome — under `app/(marketing)/`.
- **`/ai-readiness`** — the public lead magnet and, since 2026-08-09, the **nav entry point**
  ("Free check"). **Static checks only, zero LLM cost**: homepage + up to 4 internal pages,
  llms.txt, robots AI-bot matrix, schema, structure, freshness.
  Lives at `app/(marketing)/ai-readiness/` — inside the route group, so it inherits the site
  layout and theme toggle while the URL stays `/ai-readiness`.
  **Email gate:** score and verdict show immediately; the findings blur behind name + email,
  which posts to `/api/demo-request` as source `ai_readiness` with the score in `goal`. The
  upsell now points at `/first-scan` (the deep scan), not straight to signup, and says the
  honest thing — readiness is not visibility.
  Live-tested repeatedly: notion.com scores **33** with 16 AI crawlers blocked despite having
  an `llms.txt`; stripe.com scores **73**. The Notion result is a strong conversion hook.
  Rate limit is **durable** since 2026-08-09: `rateLimitShared()` backs the counters with the
  `consume_rate_limit()` Postgres function (migration `20260809120000_shared_rate_limits`,
  applied), so 5/hour/IP and 300/hour global hold across instances, deploys and cold starts —
  verified by restarting the server mid-window and still getting 429. Falls back to the
  in-memory limiter if the RPC fails. The function is executable by **service_role only**.
- Demo-request route, sitemap, robots, `llms.txt`.

## Content and SEO strategy

Goal: rank for "AEO tools" style queries **and** be citable by the LLMs themselves — we should
show up in the answers we sell visibility into. The approach is structured content
(clear schema, clean headings, llms.txt, direct answers) rather than volume.

Plans live in `docs/Feature Plans/WEBSITE_CONTENT_AND_SEO_PLAN.md` and
`docs/Feature Plans/LAUNCH_OUTREACH_AND_SEO_OPS.md`.

## Founder decisions recorded

- Pricing shown as **"on request"** rather than a public price table.
- "See, fix and improve" wording rejected as not catchy — needs replacement.
- Small explanatory descriptions above the three-step section removed: don't over-explain
  the product.
- The 15-second claim on first scan removed; the small dashboard visual removed.
- Resources section: articles must be properly arranged.
- Dark mode is the default look, and the site must offer both.

## Still open (founder's own list)

- ~~Deploy the scan tool on the website~~ — **done 2026-08-09**: `/ai-readiness` is wired into
  the nav, footer and sitemap with an email gate. The deep scan at `/first-scan` stays
  deliberately manual (see below).
- Calendly link
- Blog content targeting AEO-tool queries
- **Nothing notifies anyone when a `/first-scan` request lands.** The page promises a scorecard
  "within 24 hours" and rows land in `waitlist_emails` unannounced — the promise breaks silently
  unless someone checks the table daily. Either wire an alert or soften the copy.
- ~~Apply the shared rate-limit migration~~ — **applied 2026-08-09**, wired into both public
  endpoints, stress-tested.

## Deep scan stays manual — deliberate

`/first-scan` collects domain, category and email; the scan is then run and the report written
by hand. That is the choice, not a gap: sampling costs ~$0.30–0.50 per run, the first ten
reports double as the [[Launch Plan]] dry run, and there is no transactional email in the repo
at all (no Resend, no nodemailer — every mention in the codebase is a comment saying it doesn't
exist). Competitive research on 2026-08-09 found this is normal: of nine free AI-visibility
checkers independently tested, only three query live models — Ahrefs (474M prompts) and Semrush
(26M) serve pre-computed databases, which is how they afford "free". We can't out-database
them, so the free tier is the genuinely-live readiness check and the honesty of the deep scan.

## Related

[[Launch Plan]] · [[Design System]] · the ClerAEO content agent skill (`/cleraeo-content`)
generates LinkedIn posts, tweets, carousels and video scripts in brand voice.

---
*Sources: session transcripts 2026-07-27 → 08-05, `docs/Feature Plans/*.md`, working tree. Curated 2026-08-05.*
