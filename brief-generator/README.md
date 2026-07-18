# Brief Generator + Brand Kit V1 — Complete Package

Fills the "Brief coming soon" slot: open a scorecard → lazy Sonnet-written brief in the brand's
voice via the structured Brand Kit. Prompt-cached, token-capped, truncation-guarded, cost-capped,
regenerate 1/week, refund-on-failure. Built to `BriefGenerator_DeepDive.docx` +
`Brief_Generator_PRD_Update.docx`. **~$0.009–0.02/brief · ~$0.35–0.50/brand/month.**

## Folder map (copy → live path)

| File here | Live path |
|---|---|
| `lib/generate-text.ts` | `lib/llm/generate-text.ts` (prose + cache_control + stop_reason) |
| `lib/boilerplate.ts` | `lib/briefs/boilerplate.ts` (BOILERPLATE_V1, Brand Kit fields/validation, buildSystemPrompt) |
| `lib/generator.ts` | `lib/briefs/generator.ts` (cost cap, framing templates, truncation retry, refund, spend log) |
| `api/brief.route.ts` | `app/api/workspace/opportunities/brief/route.ts` |
| `api/brand-kit.route.ts` | `app/api/workspace/brand-kit/route.ts` |
| `ui/OpportunitiesPanel.tsx` | `app/components/dashboard/OpportunitiesPanel.tsx` (brief slot filled + Brand Kit card) |
| `migration/20260721120000_briefs_brand_kit.sql` | `supabase/migrations/…` + **paste into Supabase (apply-at-the-end pile — 5th of 5)** |

Other live files touched: `lib/opportunities/store.ts` (brief fields + getOpportunity),
`lib/onboarding.ts` (seeds Brand Kit products from onboarding description), `app/dashboard.css`.

## Locked mechanics implemented (deep-dive + PRD)
- Sonnet only · lazy (first open generates; cached thereafter) · 500-token cap (800 schema_fix)
  · truncation guard (max_tokens → one uncapped retry) · regenerate 1/brief/week (Monday UTC),
  doesn't consume opens · double-failure → **weekly open refunded** + manual retry.
- **Prompt caching verified LIVE**: system = `<boilerplate_v1>` (~2,090-token stable boilerplate)
  + `<brand_kit>` (structured 8 fields, 5,000-char cap) with `cache_control: ephemeral`;
  rec-type framing in USER prompt. Test run: call 1 cache_creation=2,179 → call 2 cache_read=2,179 ✅.
- **Cost cap**: monthly spend from `llm_spend_events` checked before every call
  (env `BRIEF_MONTHLY_COST_CAP`, default $2/workspace/month); "Monthly AI budget reached" error.
- **PRD layer**: structured Brand Kit form (8 fields) + completeness % + validation warnings +
  "Generated using Brand Kit ✓ / Generic Voice" badge · Prompt Context Summary atop each brief ·
  explicit failure messages · full telemetry in `brief_meta` (tokens, cache reads, cost, versions,
  validation — internal only) · Copy Brief → "Copied ✓" · words + reading time · Generated date.

## Status / failures log (2026-07-21)

| Item | Status |
|---|---|
| Boilerplate ≥2,048-token cache floor (est. 2,124 w/ empty kit) + system-prompt structure + validation math | ✅ Fixture-verified (first draft was under the floor — caught and expanded, the deep-dive's exact predicted failure mode) |
| **LIVE Sonnet generation** for Minimalist w/ demo Brand Kit | ✅ 312-word brief, brand named 7×, exact products + percentages, kit's transparency angle used, "state your strongest clinical proof point here" instead of invented claims, zero banned words. **Cache HIT on call 2 (2,179 tokens read)**. Truncation stop_reason detectable. Cost ≈ $0.05 total test spend |
| TypeScript + smoke (brief 401, brand-kit GET/PUT 401) | ✅ Clean |
| Panel screenshot (`docs/Feature Plans/screenshots/chunk_brief_generator.png`) | ✅ Full flow visible |
| Persistence, regen gate, refund on real DB | ⏸ End-of-chunks migration pass — **5 migrations now**: workspace_plan, citation_page_checks, geo_audits, opportunities, briefs_brand_kit |
