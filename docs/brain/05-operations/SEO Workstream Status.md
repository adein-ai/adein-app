# SEO Workstream Status

> Single status page for the website SEO work. Last updated 2026-10-06 by Claude.
> Read with: [[SEO Handoff for Codex]] (rules + Phase 1 findings), [[Founder Roadmap 2026-10]], [[Marketing Site]].
> Content drafts: `docs/seo/content-package-2026-10/` (start at `00-README.md`).

## Roles (founder decision 2026-10-05)

| Owner | Scope |
|---|---|
| **Codex** | Technical SEO, Phase 1 fixes, GitHub automation, analytics/reporting, structured data, redirects, performance, internal links, mini-tools, deploy branches + screenshots |
| **Claude** | Keyword research, briefs, page copy, articles, data-report narrative, case studies, listings, Product Hunt, outreach and community drafts |
| **Founder** | One weekly approval batch, account sign-ins, truth/permission checks, final go before any deploy or outreach |

Claude never edits live site files; copy goes in the content package, Codex wires it. Nothing deploys without the
founder's go after screenshots.

## Goal and baseline

Non-branded top-10 Google positions for 18 priority searches, India first, US second. AI visibility reported separately.
**Baseline (Search Console, 2026-07-05 to 2026-10-02):** 3 clicks, 1,030 impressions, CTR 0.3%, average position
92.5, 72 queries. Best: "entity consistency" at position 10.9. Zero impressions for commercial/India/D2C queries.

## DONE

### Website and tracking (Claude, 2026-10-01 to 2026-10-04, live)
- Google Search Console verified (DNS TXT, domain property); now owned by contact@cleraeoai.com AND personal Gmail (two TXT records, keep both).
- Bing Webmaster Tools verified; sitemap submitted (46 URLs, last crawl 2026-09-28, success).
- IndexNow live: key file `/a0f4612f3a3da7b6751453fa1a0ffd23.txt`, `node scripts/indexnow.mjs` (first run 202, 46 URLs). Commit `08c322b`.
- GA4 live: `G-0KLD8WYVQE`, SPA page views, events `scan_complete` and `generate_lead` (lead_source `free_scan` | `demo_request`); privacy policy updated (effective 2026-10-02). Commits `a77920a`, `28637ff`.
- Calendly: demo form success links to `https://calendly.com/cleraeoai/30min`; demo copy says 30 minutes. Commit `5e34ac3`.
- Email: Google Workspace on cleraeoai.com, main mailbox contact@, aliases hello@ team@ support@; MX, SPF, DKIM (authenticating), DMARC live.

### Research and planning (Claude, 2026-10-05)
- Live technical audit (12 findings, in [[SEO Handoff for Codex]]), keyword/SERP research, free-tool survey.
- Final SEO plan agreed; Codex handoff written.
- Brand truth updated: **engine count = 7** ("up to seven", plan-dependent) in `content/brand/product-truth.md`.

### Content package (Claude, 2026-10-05 to 2026-10-06), awaiting founder approval
All in `docs/seo/content-package-2026-10/`:
- `01-keyword-map.md`: baseline, keyword universe, 18 priority searches, overlap list.
- Full first drafts: India D2C pillar, skincare page, Methodology (short principles version, founder choice),
  About page (version A named / B company-only), ChatGPT, Gemini, Perplexity pages, Article 8 (upgrade of existing
  why-your-brand article, same URL), Articles 9 and 10.
- Neutral comparison brief, data-study plan, case-study template, glossary plan (expand 6, link 16), listing copy
  (10 platforms), Product Hunt kit, outreach package, Oct to Nov editorial calendar.
- `11-consolidation-decision.md` (delegated by founder): comparison pages 4 to 2; no duplicate ChatGPT page.

### Founder decisions recorded
- Logos/testimonials stay. Competitor article: neutral rewrite, low priority. Methodology page short.
- "Nobody scored an A" (50-brand audit) is NOT publishable: the scorer is capped at 80 by design.
- Grok not needed. Third-party Claude SEO skills (claude-seo, geo-seo-claude) are optional and compete with our
  free audit; finding logged in Sales Knowledge Bank.

## PENDING

### Codex (from [[SEO Handoff for Codex]])
- [ ] Phase 1 technical: wire new titles/meta/H1s (copy in content package); OG/Twitter tags + share image; real 404;
      301 `/scan` and `/first-scan` to `/free-scan`; trailing-slash 308; JSON-LD (Organization, WebSite,
      SoftwareApplication, Breadcrumb, FAQ where visible); WebP + LCP preload; browser title on SPA navigation;
      internal links; font/favicon (low).
- [ ] Backend repo `cleraeo-website`: llms.txt `/first-scan` link to `/free-scan`; real sitemap lastmod; remove merged page from sitemap.
- [ ] Consolidation: 301 `/resources/best-geo-tools-generative-engine-optimization` to `/resources/best-aeo-tools-2026`.
- [ ] Build new routes for approved pages (pillar, skincare, methodology, about, 3 engine pages, articles 9 and 10).
- [ ] GitHub Actions: build/prerender check, Lighthouse CI, lychee, sitemap 200 check, redirect + 404 checks, IndexNow after deploy.
- [ ] Mini-tools: llms.txt checker, AI crawler checker (Claude writes their page copy after).
- [ ] Weekly report pipeline (needs founder's service account + Bing key); monthly crawl (SiteOne Crawler or Unlighthouse).
- [ ] Organization `sameAs` once social URLs exist.

### Claude
- [ ] Resolve remaining [CONFIRM] items after founder answers (21 open).
- [x] Neutral rewrites drafted 2026-10-06: `pages/11-neutral-rewrites.md` (vendor facts re-checked; live pages have wrong Peec/Profound/Rankscale/Ahrefs prices and "two engines"). Awaiting founder approval.
- [x] Glossary expansions drafted 2026-10-06: `13-glossary-expansions.md`. Awaiting founder approval.
- [x] Titles/descriptions drafted 2026-10-06: `12-article-titles-descriptions.md` (all titles ≤60, descriptions ≤160, script-checked). Awaiting founder approval.
- [x] Stale-claim fixes for 6 other live articles: `14-stale-claims-fixes.md`. Awaiting founder approval.
- [ ] Data study #1 after the dry run (Oct 12 to 14), plus data blocks in skincare page and Article 10.
- [ ] Mini-tool page copy once Codex builds them.

### Founder
- [ ] Answer open questions in `docs/seo/content-package-2026-10/10-founder-questions.md` (Q2, Q5, Q6, Q7, Q11 to Q15, Q18).
- [ ] Weekly approval batch (pick a day).
- [ ] Verify Ahrefs Webmaster Tools; approve Microsoft Clarity (yes/no).
- [ ] Google Cloud service account (Search Console read + GA4 Viewer) and Bing API key, stored as secrets.
- [ ] GA4: mark `generate_lead` (and optionally `scan_complete`) as key events once they appear.
- [ ] Email test: send to hello@, reply from contact@, check "Show original" passes SPF/DKIM/DMARC.
- [ ] Claim social profiles; submit listings; send outreach (from the package, after approval).
- [ ] Update Calendly event slug from `30min` if possible (cosmetic).

## Change log
- 2026-10-01 to 04: GSC/Bing confirmed, IndexNow, GA4 + events, Calendly, Workspace email.
- 2026-10-05: audit, plan, roles, Codex handoff, content package v1, engine count 7.
- 2026-10-06: methodology shortened, 50-brand claim restriction, consolidation decided, pages 5 to 10 drafted, this status page.
- 2026-10-06: Codex "Add technical SEO foundation" LIVE on cleraeoai.com (commit `0613dec`, cleraeo-lp-react main).
  First push `836bb45` was Blocked by Vercel (author email not on GitHub account); recommitted as
  `285291664+Rusty29-Pipelined@users.noreply.github.com`. Live check by Claude: JSON-LD (Organization, WebSite,
  SoftwareApplication, FAQPage), canonical, real 404, `/first-scan` 301 to `/free-scan`, all 46 sitemap URLs 200,
  GA4 + IndexNow key + /api forms intact, no console errors. Still missing: og:image / share image.
