# Marketing LP (React) — cleraeo-lp-react

**Status: LIVE** (deployed 2026-08-20)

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
- **Live URL:** https://cleraeo-lp-react.vercel.app (no custom domain yet)

## Key implementation facts
- Dark + light themes via CSS custom properties; toggle in nav; persisted under `cleraeo:theme` (same key the product uses). Dashboard captures swap per theme.
- Light dashboard images are **native captures** from the running product (seeded Acme workspace), not luminance-flipped derivatives. Re-shoot pattern: puppeteer scripts against `theaeo-dev` with the seeded test login.
- Tiny homegrown SPA router (no dependency). SPA rewrites: `vercel.json` + `public/_redirects`.
- Security headers shipped via `vercel.json`: nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, HSTS. `npm audit`: 0 vulnerabilities at deploy time.
- Compliance kept: SAMPLE VIEW pills on mock data (the "seeded demo workspace" captions were removed by founder request), Gartner stat carries source + "NOT A GUARANTEE", scan vs product never blurred.
- The original orbit-launchpad demo still lives in the repo at `/?orbit`.

## Open items
- No custom domain — decide whether this replaces cleraeoai.com (Next.js `cleraeo-website`) or stays a standalone LP.
- Resource post cards are sample content (no article pages); featured post + glossary link out to cleraeoai.com.
- Demo form (`/#s15`) is front-end only — no backend/email wiring yet.
