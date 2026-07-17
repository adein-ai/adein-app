# AI Search Health Audit V1 — Complete Package

5-dimension site scan + Entity Check (Haiku) + llms.txt generator + 16-AI-bot robots matrix +
cannibalization detector. Built to `GEOAudit_DeepDive.docx` (locked weights/caps) +
`Health_Audit_PRD_Update.docx` (executive summary, severity≠priority, confidence, rich issues).
**Cost ≈ $0.03/audit** (10 entity checks + embeddings; everything else deterministic).

## Folder map (copy → live path)

| File here | Live path |
|---|---|
| `lib/geo-audit/*` | `lib/geo-audit/*` (types, crawl, sitemap, dimensions, robots, entity-check, llms-txt, cannibalization, runner) |
| `lib/embeddings.ts` | `lib/llm/embeddings.ts` |
| `api/audit-run.route.ts` | `app/api/workspace/audit/run/route.ts` (POST, maxDuration 300) |
| `api/audit-get.route.ts` | `app/api/workspace/audit/route.ts` |
| `api/audit-llms-txt.route.ts` | `app/api/workspace/audit/llms-txt/route.ts` (download) |
| `api/audit-dismiss-pair.route.ts` | `app/api/workspace/audit/dismiss-pair/route.ts` |
| `ui/SiteHealthPanel.tsx`, `ui/IssuesPanel.tsx`, `ui/audit-shared.ts` | `app/components/dashboard/…` |
| `migration/20260719120000_geo_audits.sql` | `supabase/migrations/…` + **paste into Supabase (apply-at-the-end pile — 3rd of 3)** |

Other live files touched: `app/app/DashboardPageInner.tsx` (site-health/issues stubs → panels),
`app/api/onboarding/complete/route.ts` (fire-and-forget first audit), `app/dashboard.css`.

## Key design facts
- **Crawler seam**: everything fetches through `crawlPage(url)` in `lib/geo-audit/crawl.ts` —
  V1 = plain fetch ("static HTML analysis"); V1.5 replaces that one function with Playwright.
- Dimensions & weights locked: Crawlability .20 / Schema .20 / Structure .20 / Authority .15 /
  Freshness .10 / Entity .15; `bulk = Σ/0.85`. Rule registry in `dimensions.ts` holds ALL copy
  (issue, severity, effort, impact, recommendation, whyThisMatters) — edit copy without touching logic.
- Priority formula: Critical = high severity + (Very High/High impact OR cited page).
- Confidence = 50×page-coverage + 25×entity-coverage + 25×robots-evaluated.
- URL selection: owned cited URLs first, then sitemap (1 index level, 500-entry parse cap), cap 30.
- Entity Check: Haiku, cap 10/audit, cited-first then lowest bulk score, skip <50 words.
- Cannibalization: citation overlap (2+ own URLs on one prompt) OR embedding similarity ≥0.85
  (≥300 words); Consolidate/Differentiate/Dismiss; dismissals persisted.
- Health score: page scores weighted, cited pages ×2.
- Graceful degrade: tables missing → audit still runs, `warning` shown, results held in
  sessionStorage so the Issues page works pre-migration.

## Status / failures log (2026-07-19)

| Item | Status |
|---|---|
| Dimension scorers (perfect page 100/100/100/100; no-schema page 0/25/0) + robots parser (blank→allowed, Disallow-GPTBot→blocked, wildcard→partial, key-bots aggregation) | ✅ Fixture-verified |
| **Live run on beminimalist.co** | ✅ Real finding: they **block GPTBot/ClaudeBot/OAI-SearchBot in robots.txt** (Critical) while publishing an llms.txt; sitemap discovered 30 URLs; product pages bulk 75 with full Product schema; llms.txt generated cleanly |
| TypeScript + API smoke (all 4 routes 401 unauth, no server errors) | ✅ Clean |
| Entity Check + cannibalization embeddings live test | ⏸ Needs API spend + workspace data — verify in the end-of-chunks pass |
| Persistence + panels on real data | ⏸ Blocked on the 3-migration apply-at-the-end pass (workspace_plan, citation_page_checks, geo_audits) |
| Onboarding first-audit hook | Built; best-effort (serverless may cut it) — Run Audit button always available |
