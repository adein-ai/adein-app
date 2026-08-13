# Marketing Site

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
- **Learn hub / resources**, the glossary, the compare-SEO page, evidence pills, and a 50-chip
  hero pool that reshuffles on every page load.
- Demo-request route, sitemap, robots, `llms.txt`. Health check runs automatically every 12h.

*(The durable `rateLimitShared()` / `consume_rate_limit()` work described for 2026-08-09,
migration `20260809120000_shared_rate_limits`, belongs to **this** repo's public endpoints, not
to the live marketing site, which uses its own in-process limiter.)*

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

- ~~Deploy the scan tool on the website~~ — **done 2026-08-09**, and superseded: the two tools
  became one `/free-scan`, wired into nav, footer and sitemap with a soft email gate.
- Calendly link
- Blog content targeting AEO-tool queries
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
