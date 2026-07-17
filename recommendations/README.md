# Recommendation Engine + Scorecards V1 — Complete Package (the keystone)

5 deterministic gap detectors → Opportunity Store (dedup, impact, rank) → scorecard grid with
tier weekly caps + quota meter → 8 V1 rec types. Built to `RecEngineCore_DeepDive.docx` +
`RecTypes_DeepDive.docx` + `Recommendation_Engine_PRD_Update.docx`. **$0 running cost — no LLM.**

**⚠️ Brief Generator deferred by design (user decision):** every opened scorecard shows full
deterministic detail (evidence, impact breakdown, fix steps) plus a visible "Brief coming soon"
slot. The Cluster-6 Brief Generator chunk fills that slot later with zero rework here.

## Folder map (copy → live path)

| File here | Live path |
|---|---|
| `lib/opportunities/*` | `lib/opportunities/*` (rec-types, detectors, store, refresh) |
| `lib/workspace-data.ts` | `lib/workspace-data.ts` (shared loader — also now used by competitors-analysis + sources routes) |
| `api/opportunities.route.ts` | `app/api/workspace/opportunities/route.ts` |
| `api/opportunities-refresh.route.ts` | `app/api/workspace/opportunities/refresh/route.ts` |
| `api/opportunities-status.route.ts` | `app/api/workspace/opportunities/status/route.ts` |
| `ui/OpportunitiesPanel.tsx` | `app/components/dashboard/OpportunitiesPanel.tsx` |
| `migration/20260720120000_opportunities.sql` | `supabase/migrations/…` + **paste into Supabase (apply-at-the-end pile — 4th of 4)** |

Other live files touched: `lib/plan.ts` (SCORECARD_WEEKLY_OPENS 3/10), `app/app/DashboardPageInner.tsx`
(opportunities stub → panel), `app/api/cron/collect-samples/route.ts` (best-effort detection after
sampling), `app/dashboard.css`, refactored `competitors-analysis`/`sources` routes onto the shared loader.

## Locked mechanics implemented
- **Impact = affected_queries(count) × competitor_dominance × visibility_gap × 100, clamp 100**
  (deep-dive 4.2, worked-example-verified). Breakdown stored per row — every score explainable.
- **Ranking** = impact × confidence multiplier (1.0/0.7/0.4), no rec-type hierarchy.
- **Dedup** per gap type; re-detect refreshes in place (previous_impact kept); 30-day auto-archive.
- **Weekly opens**: Standard 3 / Pro 10, Monday-UTC reset, counted via viewed_counted (no extra
  table); **critical override** impact ≥ 80 opens free; server-side redaction of over-quota cards.
- **PRD layer**: Executive summary + Opportunity Score (avg of top-10 rank scores, hidden <5 active)
  · Quick Wins (≤5) · filters/search/sort/counters · displayPriority / ROI stars / gain / difficulty /
  owner / confidenceSources / whyThisExists / expectedOutcome · "In Progress" status ·
  **Blocked-By shown, not hidden** (conflict rule) · per-type Fixed labels.
- Detector→rec-type mapping: citation→content_gap · competitor prompts→competitor_prompt_mining ·
  untracked brands→prompt_recommendation · matrix weak cell (<50 and <0.7×best)→per_llm ·
  weak topic→content_gap(topic) · W/W ≥30% drop→freshness_decay · geo schema→schema_fix ·
  geo structure/authority/entity(cited)→onpage_rewrite · cannibal pairs→cannibalization_fix.

## Status / failures log (2026-07-20)

| Item | Status |
|---|---|
| All 5 detectors on synthetic fixtures (impact numbers match hand-computed spec values; compwin expected=100 got=100; schema 75 = High 65 + cited 10; freshness 40) | ✅ Fixture-verified |
| Display metadata (Quick Win/Strategic mapping, ROI stars, gain), Monday-UTC week start | ✅ Fixture-verified |
| TypeScript + smoke (3 routes 401 unauth) | ✅ Clean |
| Panel screenshot (`docs/Feature Plans/screenshots/chunk_opportunities.png`) | ✅ Captured with demo data |
| Refactored competitors/sources routes onto shared loader | ✅ Compile-clean (payload parity by construction — same loader logic) |
| Dedup idempotence + quota edges + statuses on real DB | ⏸ Needs the opportunities migration — end-of-chunks pass (4 migrations now: workspace_plan, citation_page_checks, geo_audits, opportunities) |
| Pre-migration degrade | Built: refresh returns in-memory candidates, panel renders them, status actions disabled with banner |
