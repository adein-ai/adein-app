# Marketing Site

> **⚠️ CURRENT STATE (2026-08-20) — read this before anything below.**
> cleraeoai.com is now served by the **React/Vite LP** (`Rusty29-Pipelined/cleraeo-lp-react`,
> local `/Users/tejsuniverse/Cleraeo AI/ClerAEO LP React`) — see [[Marketing LP React Site]].
> The `cleraeo-website` repo is **backend only** (scan API, lead endpoint, robots/sitemap/llms.txt,
> healthcheck workflow); all of its marketing UI was deleted on 2026-08-20. Everything under
> "What exists" below describes the *old* Next.js UI and is kept as history: the behaviours that
> still hold (free-scan mechanics, soft email gate, rate limits, SSRF guard, no competitor pages,
> content rules) live on — the scan tool UI was rebuilt in the new design at `/scan`.
>
> **Founder rule (2026-08-20): nothing is pushed/deployed without showing a screenshot and
> getting an explicit go first.** A push to `main` on either repo IS a production deploy.

The public site at **cleraeoai.com**. Product name in copy: **ClerAEO AI**.

🛑 **Which repo you are in matters.** cleraeoai.com serves from the **separate
`cleraeo-website` repo** (`main`, clean and pushed). The `app/(marketing)/` tree inside
*this* repo is the **pre-split dead copy** — edits there never reach the live site, which is how
the AI readiness check 404'd on the live domain the whole time it existed (see commit
`be13e43`). The dead copy still contains `ai-readiness/`, `first-scan/` and `compare/`
directories that no longer correspond to anything public. Everything below describes the live
`cleraeo-website` repo unless stated otherwise.

## What exists

- **Homepage** with dark/light toggle, particle stage, preloader, site chrome. Dark is the
  default. Reworked substantially on 08-10 and 08-12 — see [[Change History]].
- **`/free-scan`** — the single public tool and the nav entry point. **The two scan tools were
  merged into one on 2026-08-09** (commit `9d26147`); there is no separate `/ai-readiness` page
  and no `/first-scan` page on the live site. The route is `app/(marketing)/free-scan/`, backed
  by `app/api/public/ai-readiness/route.ts` (the API kept the old name).
  A full single-page GEO audit in the ClayHog mould, scored across the **seven engines** in the
  shared `ENGINES` config — ChatGPT, Claude, Perplexity, Gemini, Google AI Overviews, Google AI
  Mode, Copilot, all marked `live`.
  **Soft email gate:** the score and the per-engine numbers show immediately; the *fixes* sit
  behind name + email, which posts to `/api/demo-request`. Showing a bad score first is the
  conversion mechanic — the person looking at "Claude: 41" is the one willing to leave an email.
  **Rate limits:** `PER_IP_LIMIT = 10` audits/hour and `GLOBAL_LIMIT = 300`/hour. Raised from 5
  on 2026-08-12 — the scan is static analysis of the target's own files, so there is no LLM cost
  and five turned away an agency checking a handful of client domains in one sitting. Limits are
  consumed **only after the URL validates**, so a typo never costs a visitor an attempt. URL
  handling is SSRF-safe (`normalizeAndValidateWebsite` rejects private ranges and validates DNS).
  Live-tested repeatedly: notion.com scores **33** with 16 AI crawlers blocked despite having an
  `llms.txt`; stripe.com scores **73**. The Notion result is a strong conversion hook.
- **Learn hub / resources**, the glossary, evidence pills, and a 50-chip hero pool that
  reshuffles on every page load.
- **No competitor comparison pages.** `/compare` and its four `[slug]` pages, the
  `compare-data.ts` source, both footer links and the sitemap entries were deleted on
  2026-08-11 at the founder's instruction — "we want to preach and educate, not take the
  competition head on; we will end up inviting our customers to them". `/compare` 404s in
  production and no page on the site names a competitor.
- Demo-request route, sitemap, robots, `llms.txt`. Health check runs automatically every 12h.

### Where the rate-limit state actually lives 🛑

The live marketing site uses the **durable** limiter, not an in-process one. `rateLimitShared()`
calls the `consume_rate_limit()` RPC, and the rows land in the `rate_limits` table in
**`ycgzmcqzgkpupfjjqfbz`** — the same database everything else uses (see [[Database Schema]]).
The in-memory `rateLimit()` is only the fallback for when the RPC is unreachable.

⚠️ **The Supabase project names are misleading.** The project *displayed* as
**"Rusty29-Pipelined's Project"** (`ycgzmcqzgkpupfjjqfbz`, us-west-2) is the real ClerAEO
database. The one displayed as **"ClerAEO"** (`znhtousavyecdkkuooys`, ap-northeast-1) is **not
in use** — it has no `rate_limits` table and no `consume_rate_limit` function. Anyone going by
the name alone will query an empty database and conclude the limiter is broken. Confirmed
2026-08-12 while unblocking the founder's IP.

An earlier version of this page also claimed the marketing site ran its own in-process limiter.
That was wrong.

Keys are `public-audit:<ip>` and `public-audit:global`. To clear a throttled visitor:

```sql
delete from rate_limits where key = 'public-audit:<their-ip>';
```

**Known bug — blocked requests still increment the counter.** A rejected call raises the count
along with an accepted one, so a visitor who hits the limit and retries digs themselves deeper
instead of simply waiting. On 2026-08-12 an IP reached a count of **33** against a limit of 10
this way. The window is also fixed to the top of the hour rather than rolling, so someone
scanning at 15:59 gets a fresh allowance at 16:00. Fix is a change to `consume_rate_limit()`:
only count when the request is allowed. Not yet done — needs a migration on a shared project.

## Content and SEO strategy

Goal: rank for "AEO tools" style queries **and** be citable by the LLMs themselves — we should
show up in the answers we sell visibility into. The approach is structured content
(clear schema, clean headings, llms.txt, direct answers) rather than volume.

Plans live in `docs/Feature Plans/WEBSITE_CONTENT_AND_SEO_PLAN.md` and
`docs/Feature Plans/LAUNCH_OUTREACH_AND_SEO_OPS.md`.

## Founder decisions recorded

**2026-08-20 (new-design site, all shipped):**
- The whole site moved to the Claude-Design new design; dark is the default theme.
- Engine marks are the vendors' real logos (simple-icons, nominative use), not coloured dots.
- "Sample views from a seeded demo workspace" captions removed (SAMPLE VIEW pills stay).
- Gartner stat line reads `SOURCE: GARTNER ↗ · AS OF FEB 2024` — "NOT A GUARANTEE" removed.
- Demo form taken off the homepage → its own `/demo` page; every "Book a demo" CTA points there;
  nav "Book a demo" is the filled signal-teal button.
- Old Next.js UI deleted; that repo is backend only.

- Pricing shown as **"on request"** rather than a public price table.
- "See, fix and improve" wording rejected as not catchy — needs replacement.
- Small explanatory descriptions above the three-step section removed: don't over-explain
  the product.
- The 15-second claim on first scan removed; the small dashboard visual removed.
- Resources section: articles must be properly arranged.
- Dark mode is the default look, and the site must offer both.

## Still open (founder's own list)

**Current SEO status and owners: [[SEO Workstream Status]].**

**SEO plan, founder decisions 2026-10-02:** fake logos/testimonials stay for now (founder call). Founder runs
the content side: a data report every 15 days plus a newsletter, a topic cluster on AI search visibility
(GEO/AEO), directory listings, journalist requests, podcasts, consistent company details everywhere.
Technical items (SPA page titles, IndexNow on deploy, GSC indexing requests, self-scan case study)
come after the dry run. Grok not needed.

**Status 2026-10-01:** Google Search Console DONE (verified via DNS TXT `google-site-verification`
at GoDaddy, domain property). Bing Webmaster Tools DONE (confirmed in the dashboard, account
shuklatejanshu@gmail.com; sitemap.xml submitted 2026-09-14, last crawl 2026-09-28, Success,
46 URLs). Still open: six invented logos on the homepage (`Homepage.jsx`), Calendly DONE 2026-10-04 (demo form success links to calendly.com/cleraeoai/30min, account on contact@cleraeoai.com, Free plan after the trial ends 2026-10-18; demo copy now says 30 minutes),  GA4 LIVE 2026-10-02 (`G-0KLD8WYVQE`, property on shuklatejanshu@gmail.com; `public/ga.js` + SPA page_view in App.jsx; events `scan_complete`, `generate_lead` with lead_source free_scan|demo_request; privacy policy updated, effective 2026-10-02; scan-to-paid tracked manually by matching lead email). IndexNow LIVE 2026-10-02 (key file `/a0f4612f3a3da7b6751453fa1a0ffd23.txt`, run `node scripts/indexnow.mjs` in cleraeo-lp-react after publishing; first run 202 Accepted for 46 URLs). Preview host item closed:
`cleraeo-website.vercel.app` non-API paths 308 to cleraeoai.com.

- ~~Deploy the scan tool on the website~~ — **done 2026-08-09**, and superseded: the two tools
  became one `/free-scan`, wired into nav, footer and sitemap with a soft email gate.
- ~~Calendly link~~ DONE 2026-10-04
- Blog content targeting AEO-tool queries
- ~~Google Search Console~~ DONE (DNS verified), see status above. Old note: Checked the live HTML on 2026-08-12: no
  `google-site-verification` tag. No index coverage or query data until it is done.
- ~~Bing Webmaster Tools~~ DONE 2026-10-01, see status above. Old note: not verified (no `msvalidate.01` tag). Matters more than usual
  here: Bing's index feeds Copilot and ChatGPT search, two of the seven engines we sell
  visibility into. It can import straight from Search Console once that exists.
- **Placeholder social proof is live.** The trusted-by strip (Averis, Nyxel, Truvane, Corvyn,
  Sondar, Veylin) and the three testimonials are invented, and are on the public site presented
  as real customers. Flagged to the founder 2026-08-11; decision pending. The first-party
  research we do have — 50 skincare brands audited, average GEO score 63, nobody scored an A —
  would be stronger and is true.
- **Does anyone get told when a `/free-scan` email lands?** Rows go to `waitlist_emails`. The
  Resend alerting exists but needs its env vars set to actually fire — until then, leads arrive
  unannounced and nobody knows unless they check the table. Verify this before launch.
- ~~Apply the shared rate-limit migration~~ — **applied 2026-08-09**, wired into both public
  endpoints in *this* repo, stress-tested.
- **"See, fix and improve" still has no replacement** — [[Open Questions]] #8. Note the live
  hero has since moved to naming the three jobs directly (track, fix, measure), which may make
  the question moot; confirm and close it.

## Why the free tool is static analysis — deliberate

⚠️ *Superseded in part: this section described a separate manual deep scan at `/first-scan`.
That tool no longer exists as a public page — it merged into `/free-scan` on 2026-08-09. The
reasoning below is why the surviving free tool audits the target's own files rather than
querying live models, and it still holds.*

Live sampling costs ~$0.30–0.50 per run, which does not survive contact with an anonymous public
endpoint. Competitive research on 2026-08-09 found this is the norm: of nine free AI-visibility
checkers independently tested, only three query live models — Ahrefs (474M prompts) and Semrush
(26M) serve pre-computed databases, which is how they afford "free". We can't out-database them,
so the free tool competes on being genuinely live *about the site itself* and on the honesty of
the verdict, and the paid product is where live engine sampling lives.

The first ten hand-written reports still double as the [[Launch Plan]] dry run.

## Related

[[Launch Plan]] · [[Design System]] · the ClerAEO content agent skill (`/cleraeo-content`)
generates LinkedIn posts, tweets, carousels and video scripts in brand voice.

---
*Sources: session transcripts 2026-07-27 → 08-05, `docs/Feature Plans/*.md`, working tree. Curated 2026-08-05.*
*Updated 2026-08-14 from `cleraeo-website` git history (08-09 → 08-12) and the 08-11 founder
review session: repo split clarified, the two-tool → `/free-scan` merge recorded, rate limit
corrected to 10/IP/hour, seven engines confirmed against `site-config.ts`.*
