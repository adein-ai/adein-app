# GEO Audit (Site Health)

A 5-dimension site scan plus entity checks, an llms.txt generator, a 16-AI-bot robots matrix
and [[Cannibalization]] detection. **~$0.03 per audit.**

## Scoring (locked)

| Dimension | Weight |
|---|---|
| Crawlability | .20 |
| Schema | .20 |
| Structure | .20 |
| Entity | .15 |
| Authority | .15 |
| Freshness | .10 |

`bulk = Σ / 0.85`. The **rule registry in `dimensions.ts` holds all copy** (issue, severity,
effort, impact, recommendation, whyThisMatters) — copy can be edited without touching logic.

- **Priority:** Critical = high severity **and** (Very High/High impact **or** a cited page).
  Severity ≠ priority — a small issue on a page AI actually cites outranks a big issue nobody sees.
- **Confidence** = 50 × page-coverage + 25 × entity-coverage + 25 × robots-evaluated.
- **Health score:** page scores weighted, **cited pages ×2**.
- URL selection: owned cited URLs first, then sitemap (1 index level, 500-entry parse cap), cap 30.
- Entity Check: Haiku, cap 10 per audit, cited-first then lowest bulk score, skip pages <50 words.

## The crawler seam

Everything fetches through `crawlPage(url)` in `lib/geo-audit/crawl.ts`. V1 is plain fetch
("static HTML analysis"); **V1.5 replaces that one function with Playwright** for JS-rendered
crawling. One function, deliberately.

## What the section shows

- **Verdict strip** — sentence verdict tiered by score, issue counts, top fix with QuickTask,
  weakest dimension folded in ("Freshness is your weakest point (40/100)").
- **Dimensions** — weakest-first, with "−N pts" deduction badges from `scoreDrivers`.
- **Pages card** — per-page results (computed since day one but never shown until 2026-07-28),
  weakest first, **"cited page" flags** — our differentiator over standalone audit tools:
  *we know what AI actually cites.* Top 5 + "show all N".
- **Robots matrix** — "N of M AI crawlers blocked — a blocked crawler can never cite you",
  QuickTask per blocked bot.
- **llms.txt** — generated and downloadable.
- **Issues tab** — findings grouped by **rule**, Searchable-style: 127 findings → 12 fixes.
  Each rule row shows title, affected-page count, cited count, effort·impact, one Task button,
  recommendation + why, and an expandable affected-pages list. Rules spanning priorities render
  once at their highest priority so group counts always sum to the verdict.

## Honesty fixes worth remembering

- **Fabricated zeros on restored audits.** Issues were never persisted and page detail was
  persisted but never restored, so a reloaded audit showed empty "Needs attention" and
  "Open issues". Fixed: migration `20260728010000` adds `geo_audits.issues`
  (**null = not recorded, never a fake zero**); shared `storedToResult` restores issues + pages;
  "Needs attention" derives top-3 weak dimensions (<70) from stored scores so it's never empty.
- A null score was being painted red; silent truncation mismatched its label. Both fixed.
- `domain_not_verified` now maps to plain copy pointing at Workspace → Brand.

## Verification

Dimension scorers fixture-verified (perfect page 100/100/100/100; no-schema page 0/25/0);
robots parser verified (blank → allowed, Disallow-GPTBot → blocked, wildcard → partial,
key-bot aggregation). **Live run on a real brand site** found a genuine critical issue: the
site blocks GPTBot/ClaudeBot/OAI-SearchBot in robots.txt *while publishing an llms.txt*.
127 issues persisted and verified across a cold reload. 3 adversarial rounds; round 2 and 3
ended 4/4 and clean.

## Code paths

`lib/geo-audit/{types,crawl,sitemap,dimensions,robots,entity-check,llms-txt,cannibalization,runner}.ts` ·
`/api/workspace/audit/{run,,llms-txt,dismiss-pair}` · `SiteHealthPanel.tsx` · `IssuesPanel.tsx` ·
`audit-shared.ts`

## Screenshots

![[chunk_site-health.png]]
![[chunk_issues.png]]
![[mocks-site-health.png]]
![[geoaudit_pipeline.png]]

---
*Sources: `geo-audit/README.md`, `GEOAudit_DeepDive.docx`, `Health_Audit_PRD_Update.docx`, `docs/UI_Fixes.md`. Curated 2026-08-05.*

## Dashboard redesign, coded locally (2026-09-21)
Site Health is one page (`SiteHealthPanel.tsx`, `sh-*` CSS): headline band, score by area, and one control for Fixes, Pages, AI access and Duplicates, with right-side drawers. The Audit and Issues sub-tabs are gone; the crawler sentence is the locked wording. Create task uses a local button calling the same quick-create API with the `site-health:*` origin signatures.
- Not covered: the audit running state does not survive leaving the page; restored audits carry no per-area scores.
