# SEO Handoff for Codex

> Written 2026-10-05 by Claude for Codex. Read fully before touching anything.
> Plan context: [[Founder Roadmap 2026-10]], [[Marketing Site]].

## Roles (founder decision 2026-10-05)

| Owner | Responsibility |
|---|---|
| **Codex** | Technical audit, Phase 1 fixes, GitHub automation, analytics setup and reporting, dashboards, structured data, redirects, performance, internal links, mini-tools, deployment branches and screenshots |
| **Claude** | Keyword research, page briefs, landing-page copy, articles, data-report narrative, case-study drafts, directory profiles, Product Hunt material, outreach and community drafts |
| **Founder** | One weekly approval batch, account sign-ins, truth/permission checks, final approval before deploy or outreach |

**File ownership (avoid collisions):** Claude edits ONLY content files (`src/homepage/content/*`, new page copy) on
`claude/content*` branches. Codex owns everything else and merges Claude's branches. Never both edit one file.

## Non-negotiable rules

1. **No deploy without the founder's explicit go.** Pushing to `main` IS a production deploy (Vercel auto-deploys).
   Show screenshots of every visible change first. Batch approvals: one review per batch.
2. **Work on branches** `codex/<task>`, in a separate worktree. Open a PR; never push to `main` before approval.
3. **Commit author must be** `285291664+Rusty29-Pipelined@users.noreply.github.com` or Vercel Hobby blocks the deploy.
4. **The founder's main checkout has uncommitted edits** in `src/homepage/Homepage.jsx` and `homepage.css`
   that are not yours. Do not commit, stash, or discard them. Branch from `origin/main` in a fresh worktree.
5. **Do not touch** the six homepage customer logos or the testimonials (founder decision).
6. **No em dashes** anywhere in copy, code comments, commits or docs.
7. **Never POST to production APIs** (`/api/demo-request`, `/api/public/ai-readiness`): they write real lead
   rows and burn rate limits. Test forms locally with a stubbed fetch.
8. **Only change what the task says.** No extra icons, tiles, labels or copy.
9. **Competitor content:** no attacking named competitors. The existing "Profound vs Peec vs Otterly" article
   gets a neutral rewrite (Claude writes the copy).

## Systems map

- **Repo:** GitHub `Rusty29-Pipelined/cleraeo-lp-react` (private), local `~/Cleraeo AI/ClerAEO LP React`.
  Vite + React SPA, prerendered per route by `scripts/prerender.mjs` (title/meta/JSON-LD per route).
  Build: `npm run build`. 47 prerendered routes.
- **Hosting:** Vercel project `cleraeo-lp-react` serves `cleraeoai.com` (www 308 to apex).
  `vercel.json` holds security headers (strict CSP) and rewrites.
- **Proxied to backend project `cleraeo-website`:** `/api/*`, `/robots.txt`, `/llms.txt`, `/sitemap.xml`, `/icon.svg`.
  So robots, sitemap and llms.txt are edited in the `cleraeo-website` repo, not here.
- **The app** (`app.cleraeoai.com`, project `cleraeo-final`) is separate. Do not touch it.
- **Analytics:** GA4 `G-0KLD8WYVQE` via `public/ga.js`; SPA page_view in `src/App.jsx`; events `scan_complete`,
  `generate_lead` (lead_source `free_scan` | `demo_request`). CSP already allows googletagmanager / google-analytics.
- **IndexNow:** key file `public/a0f4612f3a3da7b6751453fa1a0ffd23.txt`; `node scripts/indexnow.mjs` submits the
  sitemap. The catch-all rewrite excludes `google*.html`, `ga.js` and the 32-hex `.txt`; keep new static files excluded.
- **Search Console** (domain property, DNS-verified) and **Bing Webmaster Tools** are live.
- **Calendly:** demo form success links to `https://calendly.com/cleraeoai/30min`.

## Phase 1 findings to fix (live audit 2026-10-05)

1. Money-page titles/h1s target no searched phrase (home "ClerAEO, AI search visibility"; pricing "Pricing";
   free-scan "Free AI Readiness Scan"). Claude supplies the new copy; Codex wires it.
2. No Open Graph / Twitter tags on any page. Add per-route og:title, og:description, og:url, og:image (1200x630),
   twitter:card in `prerender.mjs`.
3. Soft 404: unknown paths return 200 with the homepage. Serve a real 404.
4. `/scan` (200, self-canonical, not in sitemap) and `/first-scan` (200) duplicate `/free-scan`: 301 to `/free-scan`.
   Fix the `/first-scan` link in llms.txt (in `cleraeo-website`).
5. `/pricing/` returns 200: enforce no trailing slash (308).
6. No JSON-LD on home, pricing, free-scan, resources, glossary index: add Organization, WebSite,
   SoftwareApplication (price on request), Breadcrumb, FAQPage only where an FAQ is visible. Truthful claims only.
7. 15 of 17 article titles exceed 60 chars; 8 meta descriptions exceed 160. (Claude supplies shortened copy.)
8. Sitemap lastmod: 29 URLs share one build timestamp; use real content dates (in `cleraeo-website`).
9. Homepage preloads ~990 KB of PNGs: WebP/AVIF, preload only the LCP image, lazy-load the rest.
10. Browser title does not update on client-side navigation: per-route `document.title`.
11. Internal links: articles to glossary terms and `/free-scan`; homepage to top articles; weakly linked glossary terms.
12. Low: self-host or subset the 3 Google font families; add a 32px PNG favicon and apple-touch-icon.

## Automation to add (GitHub Actions)

Build + prerender check, Lighthouse CI, lychee broken links, sitemap URLs return 200, redirect + real-404 checks,
IndexNow after production deploy. Monthly crawl with SiteOne Crawler or Unlighthouse.

## Weekly reporting (later)

Needs a Google Cloud service account (Search Console read + GA4 Viewer) and a Bing API key; the founder creates
them and stores them as secrets. Never put keys in chat or commits.
