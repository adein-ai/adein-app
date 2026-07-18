# AI Insights Tab + GA4 V1 — Complete Package

Free executive dashboard: **AI Presence Score** (the third KPI — Health = site quality,
Opportunity = upside, Presence = performance today), What-Changed strip, three insight rollups
(all $0, aggregator-only), and **GA4 "AI search drove X visits"** via service-account auth.
Built to `FreeFeatures_DeepDive.docx` + `AI_Insights_PRD_Update.docx`.

## Folder map (copy → live path)

| File here | Live path |
|---|---|
| `lib/insights.ts` | `lib/insights.ts` (presence, LLM ranking, weakness radar, prompt ranking, what-changed) |
| `lib/ga4.ts` | `lib/ga4.ts` (AI source registry, JWT service-account auth, runReport, error states) |
| `api/insights.route.ts` | `app/api/workspace/insights/route.ts` |
| `api/ga4.route.ts` | `app/api/workspace/ga4/route.ts` (GET cached traffic · PUT connect+validate) |
| `ui/InsightsPanel.tsx` | `app/components/dashboard/InsightsPanel.tsx` |
| `migration/20260722120000_ga4_property.sql` | `supabase/migrations/…` (**6th of 6 in the apply-at-the-end pile**) |

Other live files touched: `lib/dashboard-ui.ts` + `lib/launchpad.ts` (nav id `insights`),
`app/app/DashboardPageInner.tsx` (panel branch, Take Action → Opportunities), `app/dashboard.css`.

## Locked mechanics (deep-dive + PRD)
- 3 insights: weakness radar (gap ≥15, trust copy verbatim) · prompt ranking (≥5 prompts ≥14 days,
  warm-up excluded, top/bottom 3 + fastest improving/declining) · LLM ranking (balanced "IF this
  LLM matters" copy). All via the visibility aggregator — never row-averaged (deep-dive 13.1).
- **AI Presence Score = 0.5×visibility + 0.3×SoV + 0.2×platform coverage** (proposed formula,
  approved) with monthly trend; three-KPI story per PRD.
- Executive summary + What Changed strip + Opportunity Highlight with Take Action → Recommendations.
- **GA4**: service account (no OAuth) — user adds our service-account email as Viewer + pastes
  numeric property ID ("2-minute setup"); JWT RS256 via Node crypto, zero new deps; sessions/users
  by sessionSource, 10-source AI registry (+ unknown-AI-like source capture for registry upkeep);
  MoM %, AI traffic share, Connected ✓ + Last Synced; 30-min cache in brand_profiles.metadata
  (stale-served on transient failure). Env needed: `GA4_SERVICE_ACCOUNT_JSON`.
- Progressive disclosure everywhere: unlock cards with current progress ("3/5 prompts"), never blank.
- Date filter 7/30/90 (30d active, others future-proof stubs) · Export stub · calculation tooltips.

## Status / failures log (2026-07-22)

| Item | Status |
|---|---|
| Insight fixtures: LLM ranking order, weakness ≥15 + trust copy, warm-up exclusion, 3/5 progress lock, presence math (60 = .5×71+.3×55+.2×40 exact) | ✅ Verified |
| GA4 source matching (chatgpt.com ✓, subdomains ✓, google.com correctly excluded) | ✅ Verified |
| TypeScript + smoke (insights/ga4 routes 401 unauth) | ✅ Clean |
| Panel screenshot (`docs/Feature Plans/screenshots/chunk_insights_ga4.png`) | ✅ Full PRD layout |
| **Live GA4 E2E** | ⏸ Needs: (1) a Google Cloud service account with Analytics Data API enabled, its JSON in env `GA4_SERVICE_ACCOUNT_JSON`; (2) a GA4 property with that email as Viewer. 2-minute setup — joins the end-of-chunks pass |
| Migration pile | **6 files now**: workspace_plan, citation_page_checks, geo_audits, opportunities, briefs_brand_kit, ga4_property |
