# Visibility v3 Pipeline (scan rebuild)

*Updated 2026-09-07 via Codex. Local fixes above `6b6d982`; 272 tests pass. All 29 migrations applied to local Supabase only. Real IN/US tests and remaining gates are in `dry-run/scan-v3-verification/`; production migration and rollout remain pending.*

> **2026-09-08 — the scoring formula on this pipeline is defective and the metric is being changed.**
> Seven confirmed defects, including an inversion where more mentions can lower the score, and a
> 32-point single-answer cliff. The founder has ruled the replacement metric (mention rate) and the
> SoV denominator. Run-to-run noise is now measured: 42% of brand mentions vanish between identical
> runs. **Read [[Scan v3 Scoring and Noise]] before touching scoring, the read model or the
> dashboard.** Nothing is implemented yet.

## What it is

The neutral two-stage scan that replaces the primed v2 scan. Stage 1 sends an engine ONLY a neutral system line + market + language + the buyer prompt and stores the raw answer before anything brand-aware runs. Stage 2 (analysis) is the only stage that knows brand, aliases, domains and competitors; it never rewrites the answer. Every row carries `collection_method` (`api`, `browser_collector`, `api_fallback`) and the series never mix. Plan source: `~/.claude/plans/so-based-ont-eh-foamy-meteor.md` and `docs/Feature Plans/2026-09-07 Scan Rebuild and Collector.pdf`.

## Engines and paths

| Engine | On-demand / onboarding | Scheduled | Fallback |
|---|---|---|---|
| ChatGPT | OpenAI Responses API, web_search, user_location | Bright Data collector `gd_m7aof0k82r803d5bjm`, country | API, own labelled series |
| Gemini | generateContent + google_search, market hint in system line | Bright Data collector `gd_mbz66arm2mf9cu856y` | API |
| Perplexity | sonar API, user_location | API (collector is auth-walled, verified 2026-09-07) | none needed |
| Claude | Messages API, `web_search_20250305`, `max_uses` 1, user_location | same, via Message Batches (24 h deadline) | direct API |
| Google AI Overviews | queued to collector | Bright Data SERP API, `brd_ai_overview=2`, needs `BRIGHT_DATA_SERP_ZONE` | mark missing; `no_surface` when no overview shown |
| Google AI Mode | queued to collector | collector `gd_mcswdt6z2elth3zqr2` | mark missing |
| Copilot | queued to collector | collector `gd_m7di5jy6s9geokz8w` (returns no country) | mark missing |

Plans (`lib/visibility/v3/plans.ts`): Standard 30 prompts (mix: at least 50% Discovery, at most 25% each Comparison / Branded) / weekly cadence / 28-day window / 1 market / 4 on-demand runs / ChatGPT + Gemini + Perplexity, Claude grounded as add-on. Pro 80 / every 3 days / 14-day window / 5 markets / 8 on-demand / the four plus AI Overviews, AI Mode, Copilot as add-ons. Entitlements carry `addons` (jsonb).

## Run Now timing (2026-09-24, branch `perf/parallel-engines`, not deployed)

- A batch's engines run side by side (`executeBatchRuns`, `Promise.allSettled`). Before: one after another, 3m18s for 16 prompts on 4 engines. Expected after: the slowest engine alone.
- Prompt concurrency per engine (`engineGenerationConcurrency`): Claude 16, Gemini 10 by default; Perplexity and ChatGPT API capped at 4 (rate limits); an explicit `VISIBILITY_GENERATION_CONCURRENCY` overrides the defaults; per-engine `VISIBILITY_GENERATION_CONCURRENCY_<ENGINE>` beats both. The Oxylabs collector still submits one prompt at a time.
- Live engine cards: `applyLiveEngineResults` (headline.ts) builds `v3.liveRoster` for on_demand and onboarding batches on dry-run or first-scan workspaces; only the Overview engine cards read it. The headline never moves on a partial scan.

## Code map (`lib/visibility/v3/`)

- Contracts: `constants.ts`, `types.ts`, `config.ts` (all env getters, dataset ids, kill switch `VISIBILITY_ENGINE_DISABLED`, flags `VISIBILITY_V3_ENABLED` / `VISIBILITY_V3_WORKSPACES`), `plans.ts`, `hash.ts`, `citations.ts`, `text-clean.ts`, `pricing.ts`, `spend.ts`.
- Stage 1: `request-builder.ts` (only place a system line is built; `assertNeutral`), `engines/{base,openai,gemini,perplexity,anthropic,index}.ts` (Anthropic batch helpers included).
- Collector: `collector/{client,ingest,webhook-handler,webhook-store,index}.ts`; fixtures with real vendor records in `__fixtures__/collector/`.
- Stage 2: `analysis/{deterministic,llm,marketplaces,analyse,index}.ts` (Haiku extraction is brand-agnostic; target matched afterwards; three signals: prose, card, citation; position = mention order).
- Orchestration: `deps.ts`, `runs-store.ts` (claim lock), `raw-store.ts`, `brand-context.ts`, `roster.ts`, `worker.ts` (execute, complete, fallback, expire), `scheduler.ts` (rolling daily slices + shadow), `budgets.ts`, `alerts.ts`, `alerts-admin.ts`, `tick.ts`, `on-demand.ts`, `canary.ts`, `shadow.ts`, `kill-switch.ts`.
- Read side: `read-model.ts` (v3 rows to `VisibilitySampleInput`, coverage, roster tiles, Brand Battle, verbatim, method changes), `ui-labels.ts`; `lib/scan-store.ts` `loadDashboardPayload` branches to v3 per workspace flag and fills `DashboardPayload.v3` (`lib/types.ts`).
- Routes: `app/api/cron/visibility-tick` (every 5 min, `maxDuration` 300, needs Vercel Pro), `app/api/webhooks/brightdata`, `app/api/scans/run-now` (v3: 202 queued, `after()` executes), `app/api/scans/progress`, `app/api/workspace/{alerts,engine-status,brand-profile}`.
- UI: `EngineRoster`, `BrandBattleCard`, `BatchProgressStrip`, `MethodologyPanel` (Workspace hub tab), `AlertsPanel`, verbatim `MentionsPanel`, `BrandPanel` collection settings, roster-driven `LLMMatrixCard` / `IntegrationsPanel`, sample + coverage line in `VisibilityHero`.
- Deleted (no primed generation can exist): `lib/openai.ts`, `lib/anthropic.ts`, `lib/llm/analysis.ts`, `lib/llm/run-platform-scan.ts`, `lib/visibility/collector.ts`, `lib/scan.ts`, `lib/run-workspace-scan.ts`, `app/api/scan`, `lib/prompts.ts`, `lib/search-log.ts`. Legacy read bridge kept in `lib/visibility/adapters.ts`.

## Data (migration `20260907120000_visibility_v3_pipeline.sql`, NOT applied)

`visibility_runs` (workspace x engine x run, batch_id, kind, method, market, status, unique run_key, vendor_job_id, deadline, lock, fallback_of, counts, cost), `visibility_raw_answers` (stored before analysis, unique (run_id, prompt_hash), request_hash, citations jsonb, shopping, ads, answer text / markdown / section html capped 64 KB, page_build_id, tokens, cost), `visibility_analyses` (unique (raw_answer_id, analysis_version)), `visibility_webhook_events`, `visibility_canary_daily`, `visibility_alerts`. Columns: `kb_prompts.is_branded`, `brand_profiles.market/language/markets/collector_opt_out`, `llm_spend_events.engine/model/vendor/collection_method/stage/run_id/search_units`, `entitlements.addons`. All new tables service-role only. Score version `v3_neutral_two_stage`; dashboards read v3 only when the workspace flag is on.

## Rules encoded

Store before analyse; request neutrality asserted before every paid call and pinned by `calibration.test.ts`; `no_surface` = surface absent, observed, never a fallback trigger; coverage denominator = prompts x entitled engines x scheduled runs in the window; missing stays null; every prompt type counts, blended 80 / 10 / 10 (Discovery / Comparison / Branded); canary and shadow never reach dashboards; fallback only for API engines, never chained, budget-capped ($20 workspace / $300 global per month), all-or-nothing per engine; UTC everywhere; full page HTML never stored; secrets only via `config.ts`.

## Verification status

2026-09-07 via Codex: 269/269 tests, TypeScript and production build pass; lint has 0 errors / 55 pre-existing warnings. Local PGlite verifies migration SQL, reservations, ledger recovery, atomic insertion and service-role privileges against a minimal baseline. Supabase, real vendor spend and UI checks remain pending. Details: `dry-run/scan-v3-handoff/codex-fix-verification.md`.

Paid work now uses `visibility_paid_operations`, with atomic budget reservations and idempotent spend export. Storage attempts are separate from generation attempts; bounded recovery reuses retained answers. Missing prompts prevent false completion, and onboarding eligibility requires usable analysis. Unknown vendor outcomes retain budget holds and require reconciliation; reservations are not a verified vendor billing cap.

## Founder setup surfaced by the build

`BRIGHT_DATA_SERP_ZONE` (create a SERP zone for AI Overviews), `BRIGHT_DATA_WEBHOOK_SECRET` (16+ chars), `VISIBILITY_CANARY_WORKSPACE_ID` (system workspace with a placeholder brand profile), `NEXT_PUBLIC_APP_URL` https, Vercel Pro (5-minute cron, 300 s tick), Supabase Pro, OpenAI / Anthropic rate tiers, Stripe add-on prices. Measured: grounded Claude about $0.045 direct / $0.027 batch per answer (plan assumed $0.015 to $0.02).

## 2026-09-08 full-batch verification

The collector download path now streams NDJSON with bounded per-record and total retained data, so large browser transport fields no longer require whole-snapshot JSON buffering. Real 36 MB and 49 MB seven-prompt Gemini snapshots were recovered without replacement generation. Tests: 274 passing. See the explicit API/hybrid comparison for scores and pricing; earlier tiny scheduled slices are not substituted.

## 2026-09-08 visibility volatility audit — via Codex

Read-only local-data investigation reproduced Minimalist hybrid mention rates 16/24 (66.7%) and 10/24 (41.7%) across identical six neutral prompts/four engines. Three confirmed adjective-only “minimalist” matches are false brand positives: one in round 1, two in round 2. Offline manual correction gives 15/24 (62.5%) and 8/24 (33.3%). Gemini contributes four genuine lost mentions; all 24 paired request hashes match, and both rounds have complete analysis. This is variation in observed responses, not proof of a corresponding market visibility decline or proof that all variation is random.

Unfixed issues: common-word brand disambiguation, unvalidated LLM evidence spans, incomplete browser locale/model controls, fixed confidence margins in the payload, and method-cohort selection in the read model. The score-card hides the confidence margins, but the underlying constants are not statistical intervals. Checked-out aggregate/report code still uses the old composite; the new mention formula was calculated offline for this audit, not shipped. Detailed evidence and recommendations: `dry-run/visibility-volatility-audit/FINDINGS.md` and `minimalist-paired-evidence.json`. No new paid scans or database/code changes. Existing passing tests do not establish measurement validity or repeatability.
