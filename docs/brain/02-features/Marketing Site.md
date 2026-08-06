# Marketing Site

The public site at **cleraeoai.com**. Product name in copy: **ClerAEO AI**.

⚠️ **Status: work in progress, uncommitted.** The glossary / compare / pricing pages exist in
the working tree and currently break `next build` (missing `app/components/site/glossary`
module). This must be finished and committed before any release. See [[Current Status]].

## What exists

- **Homepage** with dark/light toggle (toggle sits at the extreme right of the brand section),
  particle stage, preloader, site chrome — under `app/(marketing)/`.
- **`/ai-readiness`** — the public lead magnet. No auth, nothing stored, **static checks only,
  zero LLM cost**: homepage + up to 4 internal pages, llms.txt, robots AI-bot matrix, schema,
  structure, freshness. Rate-limited 5/hour/IP and 300/hour globally. Upsell card →
  `/auth?next=/onboarding`.
  Live-tested: a real brand scored 46 with 16 AI crawlers blocked — a strong conversion hook.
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

- Deploy the scan tool on the website
- Calendly link
- Blog content targeting AEO-tool queries

## Related

[[Launch Plan]] · [[Design System]] · the ClerAEO content agent skill (`/cleraeo-content`)
generates LinkedIn posts, tweets, carousels and video scripts in brand voice.

---
*Sources: session transcripts 2026-07-27 → 08-05, `docs/Feature Plans/*.md`, working tree. Curated 2026-08-05.*
