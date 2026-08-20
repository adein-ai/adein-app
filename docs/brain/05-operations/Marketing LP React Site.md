# Marketing LP (React) — cleraeo-lp-react

**Status: LIVE on cleraeoai.com** (domain moved from cleraeo-website 2026-08-20)

## What it is
A standalone React/Vite implementation of the ClerAEO marketing site, built from the
Claude Design handoff bundle (`design_handoff_cleraeo_marketing_site`). Four pages:

| Route | Content |
|---|---|
| `/` | Homepage — hero + orbit mark, product surface, 4 feature sections, dashboard showcase (3 blocks with real product captures), stats, testimonials, FAQ, CTA banner, demo form |
| `/pricing` | Standard/Pro plan cards, engine coverage, why-we-quote, pricing FAQ, CTA |
| `/resources` | Featured post, 4 primers, free-scan cross-sell, 16 posts with category filters, glossary banner |
| `/free-scan` | Scan hero with URL form (redirects to the live scan at cleraeoai.com/free-scan), full sample report, 3-step explainer, scope section |

## Where
- **Local repo:** `/Users/tejsuniverse/Cleraeo AI/ClerAEO LP React`
- **GitHub:** `Rusty29-Pipelined/cleraeo-lp-react` (private) — pushes to `main` auto-deploy
- **Vercel:** project `cleraeo-lp-react` under Rusty29's projects (Hobby), Vite preset
- **Live URL:** https://cleraeoai.com (apex; www 308-redirects to apex). Also cleraeo-lp-react.vercel.app
- **Functional paths proxied to the old Next.js app** (cleraeo-website.vercel.app) via vercel.json rewrites:
  /free-scan (the real GEO audit tool + its /api), /glossary, /privacy, /terms, /preview,
  /resources/<article>, /_next, robots.txt, llms.txt, sitemap.xml. The SPA router does a full
  page load on those paths so the server rewrites apply.
- **Vercel gotcha:** Hobby blocks git deploys when the commit author email isn't the account's
  GitHub identity — commit as 285291664+Rusty29-Pipelined@users.noreply.github.com (repo-local git config set).
- **Monitoring:** cleraeo-website's healthcheck workflow (2×/day) still targets cleraeoai.com and
  passes end-to-end after the move (46 sitemap pages, scan tool, SSRF guard, CSP/XFO/nosniff/HSTS).
  Curl retries added 2026-08-20 after two transient 000 failures.

## Key implementation facts
- Dark + light themes via CSS custom properties; toggle in nav; persisted under `cleraeo:theme` (same key the product uses). Dashboard captures swap per theme.
- Light dashboard images are **native captures** from the running product (seeded Acme workspace), not luminance-flipped derivatives. Re-shoot pattern: puppeteer scripts against `theaeo-dev` with the seeded test login.
- Tiny homegrown SPA router (no dependency). SPA rewrites: `vercel.json` + `public/_redirects`.
- Security headers shipped via `vercel.json`: nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, HSTS. `npm audit`: 0 vulnerabilities at deploy time.
- Compliance kept: SAMPLE VIEW pills on mock data (the "seeded demo workspace" captions were removed by founder request), Gartner stat carries source + "NOT A GUARANTEE", scan vs product never blurred.
- The original orbit-launchpad demo still lives in the repo at `/?orbit`.

## Open items
- Next.js `cleraeo-website` no longer owns the domain but must stay deployed — it serves the scan tool, articles, glossary, legal pages and crawler files through the proxy.
- Resource post cards are sample content (no article pages); featured post + glossary link out to cleraeoai.com.
- Demo form (`/#s15`) is front-end only — no backend/email wiring yet.
