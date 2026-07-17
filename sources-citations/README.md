# Sources & Citations V1 — Complete Package

Source-type classification + "Brand Found on Page" checks + citation gaps + Citation Summary
with deterministic executive insight. **$0 LLM** — classification and insight are rule-based;
page checks are capped, cached HTTP fetches. Built to the updated PRD ("Citation and SOurces.docx").

## Folder map (copy → live path)

| File here | Live path |
|---|---|
| `lib/source-types.ts` | `lib/source-types.ts` |
| `lib/citation-analysis.ts` | `lib/citation-analysis.ts` |
| `lib/page-check.ts` | `lib/page-check.ts` |
| `api/sources.route.ts` | `app/api/workspace/sources/route.ts` |
| `ui/SourcesPanel.tsx` | `app/components/dashboard/SourcesPanel.tsx` |
| `ui/CitationsCard.tsx` | `app/components/dashboard/CitationsCard.tsx` |
| `migration/20260718120000_citation_page_checks.sql` | `supabase/migrations/…` + **paste into Supabase SQL editor (apply-at-the-end pile)** |

Other live files touched: `lib/competitor-analysis.ts` (exported `eligibleInWindow`),
`lib/types.ts`, `app/app/DashboardPageInner.tsx` (sources branch, stub removed, View-all wiring),
`app/dashboard.css` (mix bar, tags, check badges, insight styles).

## What it does (PRD-aligned)

- **Citation Summary**: Total Citations · Unique Domains · Brand Found % · Largest Missing
  Category · freshness timestamp · deterministic executive insight (template, no LLM;
  suppressed under 20 citation occurrences — cold-start guard).
- **Source Mix**: occurrences ÷ total occurrences; stacked bar + legend; retains
  uniqueDomains/uniqueUrls/uniquePromptCount per type.
- **Source Health Score** per type = brand occurrences ÷ (brand + competitor occurrences) × 100.
- **All Sources table**: domain (+OWNED), type chip with "Why?" tooltip (classification rule),
  platforms, citations, unique prompts, Brand-on-page Yes/No/N-A.
- **Citation Gaps**: Missing Sources (competitor cited, brand absent, owned excluded), ranked by
  uniquePromptCount → competitorCitations → competitorCount → platformCount; every candidate
  retains {brandCitations, competitorCitations, difference, …} even when not displayed (V1.5-ready);
  per-gap action label (Editorial→"Pitch journalists", Marketplace→"Optimize listings", …).
- **Page checks**: max 8 fetches/request, concurrency 4, 7-day cache in `citation_page_checks`
  with persisted `page_check_reason` (mentioned/not_mentioned/blocked/timeout/fetch_error/
  unsupported/not_checked) + `matched_alias`. Short aliases (<4 chars) word-boundary; long
  aliases normalized contains. Own-site auto-Yes. **Graceful degrade**: table missing → all N/A,
  never a 500.
- Dashboard CitationsCard: source-type chips + "View all →" to the Sources page.

## Status / failures log (2026-07-18)

| Item | Status |
|---|---|
| Classifier (12/12 spot-checks incl. amazon.in, youtu.be, subdomains, keywords) | ✅ Fixture-verified |
| Alias matching (WOW word-boundary yes/no, "Be Minimalist"↔"be-minimalist") | ✅ Fixture-verified |
| Mix sums 100 · gap retention (displayed=false for brand-also-cited) · owned excluded · PRD ranking · health scores · insight cold-start suppression | ✅ Fixture-verified |
| TypeScript + smoke (sources API 401 unauth, no server errors) | ✅ Clean |
| Browser E2E on real data | ⏸ Deferred to the end-of-chunks migration pass (user decision). Needs: BOTH pending migrations applied (workspace_plan + citation_page_checks), one onboarding, one scan. |
| Deviation from plan | `lib/onboarding-suggestions.ts` kept its own homepage fetcher (different output shape); not refactored to page-check — lower risk, no behavior change. |
