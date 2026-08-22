# Marketing LP (React) — cleraeo-lp-react

**Status: LIVE on cleraeoai.com** (domain moved from cleraeo-website 2026-08-20)

## What it is
A standalone React/Vite implementation of the ClerAEO marketing site, built from the
Claude Design handoff bundle (`design_handoff_cleraeo_marketing_site`). Routes (48 prerendered):

| Route | Content |
|---|---|
| `/` | Homepage — hero + orbit mark, product surface, 4 feature sections, dashboard showcase (3 blocks with real product captures), stats, testimonials, FAQ, CTA banner, demo form |
| `/pricing` | Standard/Pro plan cards, engine coverage, why-we-quote, pricing FAQ, CTA |
| `/resources` | Featured post, 4 primers, free-scan cross-sell, all 17 posts with category filters, glossary banner |
| `/free-scan` | Scan landing page — sample report, 3-step explainer, scope section; form feeds `/scan` |
| `/scan` | The REAL GEO audit, rebuilt in the new design against `/api/public/ai-readiness` (proxied); soft email gate posts to `/api/demo-request` |
| `/resources/:slug` | 17 full articles (ported data), Article + FAQPage JSON-LD |
| `/glossary`, `/glossary/:slug` | 22 terms, DefinedTerm JSON-LD |
| `/privacy`, `/terms` | Legal pages ported 1:1 |
| `/demo` | Demo-request form (moved off the homepage 2026-08-20); posts to `/api/demo-request`. Every "Book a demo" CTA → here |

## Where
- **Local repo:** `/Users/tejsuniverse/Cleraeo AI/ClerAEO LP React`
- **GitHub:** `Rusty29-Pipelined/cleraeo-lp-react` (private) — pushes to `main` auto-deploy
- **Vercel:** project `cleraeo-lp-react` under Rusty29's projects (Hobby), Vite preset
- **Live URL:** https://cleraeoai.com (apex; www 308-redirects to apex). Also cleraeo-lp-react.vercel.app
- **Only APIs + crawler files proxied to the Next.js app** (cleraeo-website.vercel.app):
  /api/*, robots.txt, llms.txt, sitemap.xml, icon.svg. Every PAGE is now the LP.
  cleraeo-website must stay deployed — it backs the scan API, lead endpoint and crawler files.
- **SSG:** all 47 routes prerendered at build (`scripts/prerender.mjs` after vite build) with
  per-page title/meta/canonical + Article/FAQPage/DefinedTerm JSON-LD — crawlers get full HTML
  without JS. Client replaces the static HTML with the SPA on load.
- **Forms are live:** homepage demo form and the scan email gate both post to /api/demo-request.
- **Vercel gotcha:** Hobby blocks git deploys when the commit author email isn't the account's
  GitHub identity — commit as 285291664+Rusty29-Pipelined@users.noreply.github.com (repo-local git config set).
- **Monitoring:** cleraeo-website's healthcheck workflow (2×/day) still targets cleraeoai.com and
  passes end-to-end after the move (46 sitemap pages, scan tool, SSRF guard, CSP/XFO/nosniff/HSTS).
  Curl retries added 2026-08-20 after two transient 000 failures.

## Founder rule — how changes ship
**Never `git push` without first showing the founder a screenshot of the change (local preview
`cleraeo-lp`, port 5173) and getting an explicit go.** Push = deploy on both repos.

## Key implementation facts
- **Engine marks:** `src/homepage/EngineLogo.jsx` — real vendor logos (simple-icons CC0 paths,
  inlined; ChatGPT hand-traced) used in the hero pill, product-surface rows, answer card, pricing
  pills and both scan pages. Google AI Overviews / AI Mode share the Google "G".
- **Dark is the default theme** (stored toggle choice still respected; key `cleraeo:theme`).
- Homepage has **no demo form** — it ends at the free-scan banner; `/demo` holds the form.
- Light + dark themes via CSS custom properties; toggle in nav. Dashboard captures swap per theme.
- Light dashboard images are **native captures** from the running product (seeded Acme workspace), not luminance-flipped derivatives. Re-shoot pattern: puppeteer scripts against `theaeo-dev` with the seeded test login.
- Tiny homegrown SPA router (no dependency). SPA rewrites: `vercel.json` + `public/_redirects`.
- Security headers shipped via `vercel.json`: nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, HSTS. `npm audit`: 0 vulnerabilities at deploy time.
- Compliance kept: SAMPLE VIEW pills on mock data (the "seeded demo workspace" captions were removed by founder request), Gartner stat carries source + as-of date, scan vs product never blurred.
- The original orbit-launchpad demo still lives in the repo at `/?orbit`.

## Two repos, cleanly split (2026-08-20)
- **cleraeo-lp-react** = ALL UI (React/Vite, 47 prerendered routes, design handoff in `design-handoff/`). Legacy orbit demo removed.
- **cleraeo-website** = BACKEND ONLY: `/api/public/ai-readiness`, `/api/demo-request`, `/api/public/ai-visibility`, robots/sitemap/llms.txt/icon.svg, the healthcheck workflow. All marketing UI deleted; content data for the sitemap lives in `lib/content/` (slugs must match the LP's `src/homepage/content`). Every other path on it 308s to cleraeoai.com. Must stay deployed.

## Open items
- Article/glossary slugs are duplicated in both repos (LP renders them, backend sitemap lists them) — keep in sync when adding posts.
- Legal pages still carry the launch placeholders (entity "ClerAEO AI", jurisdiction India).
