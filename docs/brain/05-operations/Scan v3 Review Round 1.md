# Scan v3 Review Round 1 (2026-09-07)

*Three adversarial reviews of checkpoint `8ac0b3c` on `feature/scan-v3` (logic, UI + honesty, security). Findings are recorded here UNFIXED so the next session can run the fix pass and round 2. Feature note: [[Visibility v3 Pipeline]]. Paths are repo-relative; line numbers are as of `8ac0b3c`.*

## How to resume (next session)

1. `git checkout feature/scan-v3` (head `8ac0b3c`), confirm `npx tsc --noEmit && npm test && npm run build` green (171 tests).
2. Run the fix pass with two agents and disjoint file ownership so edits never collide:
   - **Backend fixer** owns `lib/visibility/v3/{worker,runs-store,raw-store,scheduler,tick,budgets,spend,on-demand,roster,alerts,config}.ts`, `lib/visibility/v3/{collector,engines}/**`, `app/api/webhooks/**`, `app/api/cron/**`, `app/api/scans/run-now/route.ts`, `orchestration.test.ts`, `collector.test.ts`, the migration, `.env.example`.
   - **Read-model / UI fixer** owns `lib/visibility/v3/{read-model,read-model.test,ui-labels,alerts-admin}.ts`, `lib/scan-store.ts`, `lib/types.ts`, `lib/dashboard-ui.ts`, `lib/billing/entitlements.ts` (upgradeUrl only), `app/components/**`, `app/app/**`, `app/dashboard.css`, `app/api/workspace/**`.
3. Round 2: re-run the three reviewers restricted to the diff since `8ac0b3c` plus regressions; exit at zero confirmed findings.
4. Then step 13 (stress test on a Supabase branch: ASK the founder first, it costs money), step 14 (vault + `docs/costing/EXPENDITURES.md`, ask for the push go), step 15 (ChatGPT security bundle; the threat model summary is at the end of this note).

## A. Logic review (backend)

**Critical**
- L1 `collector/webhook-handler.ts:112` sets the run to `running` before scheduling `completeRun`; `worker.ts:579` refuses anything not `submitted`; the tick only touches `running` runs past deadline and `expireRun` (`worker.ts:604-609`) then triggers an API fallback. Every webhook-notified collector job is paid for, never ingested, and re-bought via API 30 or 240 minutes later. `route.test.ts:135` hides it by stubbing `completeRun`. Fix: drop `markRunRunning` (or let `completeRun` accept `running` when `vendor_job_id` is set); add a test that drives the real `completeRun` through the handler. (Security review found the same, S1.)

**High**
- L2 `runs-store.ts:189` stamps `deadline_at` at batch creation; `tick.ts:159-161` expires queued runs past deadline before they ever start; `listOpenRuns` (`runs-store.ts:251-260`) returns the 25 oldest open rows incl. 24 h Claude batches and locked rows, starving queued runs. Fix: set the deadline at `started_at`, run queued rows regardless of deadline, query queued runs separately ordered by deadline with a higher limit.
- L3 `collector/client.ts:207` returns null on HTTP 202; `worker.ts:364` treats null as `[]`, marks all prompts `collector_missing`, and `triggerFallback("low_delivery")` fires at `:385`. Fix: on null, `releaseRun({})` and return unless past deadline.
- L4 `spend.ts:42-48` selects the whole month with no `.range()` (PostgREST caps at 1000 rows), so `fallbackBudgetState` undercounts; `globalSpendGuard` (`budgets.ts:40`) has no caller. Fix: aggregate server-side (sum RPC) or page; call `globalSpendGuard` in `executeRun` and in batch creation, fail closed. (Also S6.)
- L5 Unbounded work per invocation: `scheduler.ts:178-203` runs all submissions + 10 inline runs with no time budget inside the tick's step 1 before the 40 s budget starts; `runInline` stores raw rows only after the whole pool (`worker.ts:288-296`), so a 300 s kill or the 60 s Hobby `after()` cap discards paid answers and leaves a `running` row that `expireRun` marks `expired` and never re-runs. Fix: store raw rows per prompt as they arrive; `expireRun` requeues (`queued`, `attempt+1`) a stale inline run without raw rows and calls `finishRun` when rows exist; time-budget `runScheduledBatches`.
- L6 `read-model.ts:718-726` queries `visibility_analyses` per 100 run ids with no `.range()`; beyond 1000 rows ok answers look unanalysed and vanish from samples and coverage. Fix: `fetchAll` or chunk by `raw_answer_id`.

**Medium**
- L7 `worker.ts:379-380, 454-455` record generation spend for all inputs, not the rows actually inserted; a stale-lock retry re-records every cost. Fix: record for `result.rows` only.
- L8 Migration line 238 defaults `kb_prompts.is_branded` false and `worker.ts:274` asserts neutrality with `allowInPrompt: false`, so any pre-v3 prompt naming the brand (or an alias that is a common word) is a permanent `neutrality_violation` error row. Fix: backfill `is_branded` with `isBrandedPrompt` (migration or `loadPromptJobs`).
- L9 `on-demand.ts:22,64-70` onboarding run key is the constant `onboarding:v3`; a failed or expired first scan can never be retried (`orchestration.test.ts:520-527` asserts this). Fix: date or attempt in the key, or allow re-enqueue when no prior run completed. Note: nothing calls `kind: "onboarding"` yet (S17); the first scan currently goes through Run Now and counts against the on-demand quota since the legacy first-scan claim was removed. Wire: run-now treats a workspace with no prior batch as `onboarding` (quota exempt).
- L10 Duplicate normalised prompt text: `expected_count = promptJobs.length` but the `(run_id, prompt_hash)` index drops the second row, so 4/5 = 0.8 < 0.9 fires a spurious fallback every run. Fix: dedupe jobs by `promptHash` in `loadPromptJobs`/`applyPromptCaps`.
- L11 `tick.ts:117-128` schedules only during the 06:xx UTC hour and `hasScheduledBatchForDay` (`runs-store.ts:273-281`) is fleet-wide, so a crash after the first workspace, or a late cron, skips the day for everyone else. Fix: schedule whenever `now >= 06:00` and check per workspace.
- L12 `worker.ts:608-611` marks a stale `running`/`analysing` API run `expired` even when raw rows exist; stored answers are never analysed. Fix: in `expireRun`, if raw rows exist call `finishRun`.
- L13 `budgets.ts:56-70` on-demand quota counts only batches with `ok_count > 0`; in-flight and failed batches are free, so with the 60 s rate limit a user can start several paid batches. Fix: count batches created this month regardless of outcome; add a daily cap. (Also S5.)
- L14 `ingest.ts:247-252` maps empty `answer_text` to `error: empty_answer` and `:204` treats any vendor `warning` as an error, so AI Mode / Copilot showing no AI answer is excluded instead of observed as `no_surface`. Fix: surface present but empty -> `no_surface`; only `error` is an error.
- L15 `worker.ts:588-592` marks the run `failed` on a transient snapshot / batch-results download failure. Fix: on retryable errors release and re-poll until deadline.

**Low**
- L16 `worker.ts:229` tags analysis spend with `run.collection_method`, so Haiku cost on fallback runs eats the fallback budget.
- L17 `scheduler.ts:19-29` adding/removing a prompt shifts every later slice boundary (skips/doubles within one cadence); documented trade-off, understated.
- L18 `scheduler.ts:88`, `tick.ts:41-46,68-72` unpaginated reads (1000-row cap).
- L19 `runs-store.ts:278` `like` on `run_key` cannot use the index; full scan at every 06:xx tick.
- L20 `webhook-handler.ts:100-105` dedupes on snapshot id alone, so a vendor retry after a failed `completeRun` is dropped; recovery relies on the tick.

Clean: brand data never reaches stage 1 (all bodies, collector inputs, SERP URL, batch custom ids; calibration tests); store-before-analyse in every path; single-method runs; no fallback loops; claim lock conditional with stale reclaim; raw dedupe; canary/shadow excluded; branded rows to Brand Battle only; tenancy filters on every query; numeric strings wrapped in `Number()`; migration matches code; UTC helpers correct.

## B. UI and honesty review

*Browser leg blocked: `/app` needs a session (no dev bypass). Theme is `localStorage["cleraeo:theme"]` -> `data-theme` on `.dashboard-page`, so use the in-app toggle, not `colorScheme`. Screenshots of the auth gate at 1440 and 2200 px: `dry-run/stress/ui-review-round1/`.*

**High**
- U1 `DashboardPageInner.tsx:685` throws `json?.error` so the banner reads "quota_exhausted" / "scan_pipeline_disabled". Fix: `json?.message ?? json?.error`. Also `entitlements.ts:87` `upgradeUrl: "/app?section=billing"` is not a nav id; use `section=workspace&tab=billing`.
- U2 Collector opt-out not honoured for collector-only engines: `roster.ts:85` returns `browser_collector` before `collectorOptOut` is consulted; `on-demand.ts:50` forces it; `scheduler.ts:109` maps every entitled engine; `MethodologyPanel.tsx:112-116` and `BrandPanel.tsx:55` promise otherwise. Fix: drop collector-only engines when opted out and show them `missing` with a note (backend files: backend fixer).
- U3 `scan-store.ts:1102` `score = headline.score ?? 0` with `scoreDisplay = null`; `VisibilityHero.tsx:119-121,200,342` and `OverviewPanel.tsx:240-250` print "0% Low presence, steady this week" on an empty v3 workspace. Fix: render "not measured yet" when `scoreDisplay === null`.

**Medium**
- U4 `read-model.ts:349-350` derives `previewLabel` from run kind not method; `BatchProgressStrip.tsx:111` hard-codes "preview, API-based" for collector rows. Fix: label per row from `collection_method`.
- U5 `read-model.ts:470-473` coerces unanalysed flags with `Boolean()`; `MentionsPanel.tsx:524,533-542` shows "no brand hit" for pending analyses. Fix: `brandMentioned: boolean | null`, use `brandHitCopy`, exclude nulls from counts.
- U6 `buildVerbatim` (`read-model.ts:457-461`) mixes branded, fallback and unanalysed rows; `MentionsPanel.tsx:443-459` prints "20 most recent of 12" and counts branded hits; `BrandBattleCard.tsx:97` promises a full list the page caps at 20. Fix: pass a stored-answer total, tag branded rows, exclude them from the verdict, drop the promise.
- U7 `PromptPerformanceCard.tsx:15,107-110,288-291` hard-coded `ENGINE_ORDER` lacks `ai_overview`/`ai_mode` while `avgScore` includes their rows. Fix: order from `ENGINE_IDS`, chips from `ENGINE_LABELS`.
- U8 `EngineRoster.tsx:79` prints "model not disclosed by interface" whenever `modelLabel` is null (incl. API rows); `:76` prints "mentioned in not measured yet". Fix: render only when non-null; "mention rate: not measured yet".
- U9 `DashboardPageInner.tsx:1072-1092` baseline goalbar "scan N of 3" on v3. Fix: gate on `!data.v3`.
- U10 AA contrast: `.er-pill.is-addon` (`dashboard.css:6730`) ~3.2:1; `.vhero-v3-missing` (7021), `.dash-runnow-hint.is-off` (7007) raw `--warn` 3.54:1; `.er-tile-model`, `.er-seen`, `.mv-cite-kind`, `.mx12-engine-method` use `--ink-400` (2.4:1). Fix: `--warn-on-soft`, `--ink-500`, on-soft token for the add-on pill.
- U11 v3 `activePlatforms` = observed engines (`scan-store.ts:1220`), so `DashboardPageInner.tsx:651-660` says "Configure OpenAI or Anthropic API keys" and the topbar marks unobserved engines "not connected" (`dashboard-ui.ts:186`). Fix: derive from the roster; unobserved = "no answers yet".
- U12 `OverviewPanel.tsx:352,393,417-422` prints "0 citations across 0 sources", "run a scan" on empty v3. Fix: "no answers stored yet" when `v3.sampleCount === 0`.

**Low**
- U13 `BatchProgressStrip.tsx:62-68` title stays "Run queued" beside a 4xx error; "Run finished, refreshing" persists after refetch (`DashboardPageInner.tsx:1034-1050`).
- U14 Run Now enabled while a payload-adopted batch is open (`DashboardPageInner.tsx:351-357,854,1119`); quota hint stale for 20 min after a 202; bump `used` locally.
- U15 Poll effect keyed on `workspaceSlug` (`:362-413`) re-polls the previous workspace's batch (latent).
- U16 Accessibility: "Add" buttons without engine name (`EngineRoster.tsx:84`, `IntegrationsPanel.tsx:170`); `aria-live` on the whole strip (`BatchProgressStrip.tsx:71`).
- U17 Label drift: `AlertsPanel.tsx:61-66`, `IntegrationsPanel.tsx:127`, `MentionsPanel.tsx:40-46`, `VisibilityHero.tsx:20-26` bypass `tileStatusCopy` / `ENGINE_LABELS`.
- U18 `IntegrationsPanel.tsx:101-103` counts missing/queued/no_surface tiles as "collecting". Count `active` only.
- U19 `ui-labels.ts:84` coverage note vs `buildCoverage` (`read-model.ts:260`) wording; `OverviewPanel.tsx:230`, `VisibilityHero.tsx:351` count only `active` tiles ("12 answers across 0 engines" for a no_surface window). Count tiles with `sampleCount > 0`.
- U20 Layout: `.mx12-engine-method` nowrap (`dashboard.css:7030`) overflows 7 columns at 1440; `.dash-runnow-hint` absolute nowrap overlaps; `.mv-answer` lacks `overflow-wrap:anywhere`; `.bb-row-prompt` truncates without `title`; `.er-grid` 6+1 at the 1560 cap.
- U21 Non-token literals in legacy parts of `OverviewPanel.tsx:44-63,301-331,459-463,541,622` and `LLMMatrixCard.tsx:44-45` (beyond the four allowed data-viz accents).
- U22 `MethodologyPanel.tsx:65-68` says every interface forces search on; only the ChatGPT dataset sends `web_search=true`.
- U23 `read-model.ts:411-413` Brand Battle `sampleCount` includes indeterminate rows while `mentionRate` excludes them.
- U24 `Topbar.tsx:94-103` narrates scoring stages for up to 20 min on a v3 batch; static "Queued" on v3.
- U25 `DashboardPageInner.tsx:843` "Usually ready in 2 to 3 minutes" and legacy kickoff stages reachable on v3 with `kickoff=1` and no batch.

Clean: no em dashes; no summary shown as answer on v3 (`answerSummary: ""`, mentions route not fetched on v3); no "daily scan"; add-on / coming-soon tiles carry no numbers; method + location on every tile and matrix header; every score has its sample count; no causal wording; v3 CSS token-only and defined in both themes; timers cleared, no double polling; progress route membership-checked; ads never counted; marketplace exclusion; Standard second market rejected server-side; empty roster states exist.

## C. Security review

**High**
- S1 = L1 (webhook `markRunRunning` breaks ingestion, doubles spend).
- S2 `app/api/workspace/alerts/route.ts:19` grants `includeGlobal` on `requireBillingAdmin` (a workspace role every paying customer has); `alerts-admin.ts:52-62` returns fleet alerts whose context (`tick.ts:85`) carries other tenants' `workspaceId` and spend, and `:85-87` lets them acknowledge fleet alerts. Fix: operator allowlist (env list of user ids or `workspaces.is_internal`), never workspace role; drop `workspaceId` from global alert context.

**Medium**
- S3 `engines/anthropic.ts:184,207-212` fetches `results_url` from the batch body with the API key attached and no host check. Fix: require `https:` and host `api.anthropic.com`.
- S4 `collector/client.ts:53,208-213` snapshot ceiling 4 MB x 500 = 2 GB buffered via `response.text()`; content-length guard skipped on chunked responses. Fix: cap the snapshot at tens of MB with a streaming reader; lower `COLLECTOR_MAX_RECORD_BYTES`.
- S5 = L13 (on-demand quota counts settled batches only).
- S6 = L4 (`globalSpendGuard` dead code).
- S7 `read-model.ts:105-116` loads every raw answer in the window with full `answer_text` (up to 40k chars) on every dashboard load. Fix: fetch `answer_text` only for the verbatim subset; cap rows.

**Low**
- S8 `collector/ingest.ts:211-215,244` stores an uncapped vendor `country` in `error`; `engines/base.ts:112-117` stores 200 chars of any non-2xx body. Validate `^[A-Z]{2}$`; keep only status for 4xx.
- S9 `engines/base.ts:91-106` timeout covers headers only; body reads have no deadline.
- S10 `webhook-handler.ts:51-52` remove the `x-webhook-secret` alternate header.
- S11 `collector/client.ts:124-125` webhook secret travels as `auth_header` in the trigger query string (vendor design); document, rotate, single-purpose.
- S12 `brand-profile/route.ts:257-286` any member can change `markets` / `collectorOptOut`; require billing admin.
- S13 `brand-profile/route.ts:316-319` echoes `err.message`; S14 `run-now/route.ts:94-99` logs `err.message` (body fragment on JSON parse error); use fixed codes.
- S15 `visibility-tick/route.ts:14` reads `CRON_SECRET` outside `config.ts`.
- S16 `.env.example` lacks every v3 variable name. S17 onboarding kind unused (see L9).

Clean: webhook auth (503 without secret, timing-safe, 413 oversize, id regex, wake-up only, idempotent); cron auth; cross-workspace access on all routes; outbound hosts hardcoded, webhook callback https-only; citations reject non-http(s); `answer_section_html` never selected or rendered, no `dangerouslySetInnerHTML`; no prototype pollution; stage 1 neutral; secrets only via getters, redaction in snippets; no prompt/answer text in logs or alerts; RLS service-role only on all six tables; fallback budget fails closed, no chaining; `after()` inputs server-generated.

## Threat-model summary (for the external security bundle)

1. Boundaries: internet -> Next.js routes (Vercel); routes -> Supabase service role only; worker -> four LLM vendors + Bright Data over hardcoded https hosts; vendor -> `/api/webhooks/brightdata` (shared secret).
2. Untrusted inputs: request bodies/queries; vendor bodies (answers, citations, snapshots, batch results); customer-authored `kb_prompts`.
3. Secrets: all through `lib/visibility/v3/config.ts` (OpenAI, Anthropic via `lib/config.ts`, Gemini, Perplexity, Bright Data token + webhook secret, SERP zone, alert webhook URL, cron secrets); service role key in `lib/supabase/server.ts`; the webhook secret is also handed to Bright Data as `auth_header`.
4. Auth per route: webhook Bearer shared secret; tick Bearer cron secret; run-now session + membership by slug + 1/60 s rate limit + entitlement; progress session + membership of the batch's workspace; workspace routes session on the primary workspace (alerts global scope currently on owner/admin role: S2).
5. `workspace_members` is the sole membership source; `workspace_id` always from server state.
6. RLS: six `visibility_*` tables service-role only; legacy tables keep their policies.
7. Cost controls: plan caps + cadence; on-demand quota per UTC month; fallback budget $20 workspace / $300 global, fail closed; $1500 global guard defined, unenforced (S6); collector jobs capped at 500 records.
8. Idempotency: unique `(workspace_id, run_key)`, `(run_id, prompt_hash)`, `(raw_answer_id, analysis_version)`, `(vendor, event_key)`; 15-min stale lock reclaim.
9. Data at rest: prompts and raw answers per workspace; capped HTML fragment stored, never rendered; no full page HTML; spend ledger.
10. Egress: no customer-supplied URL is fetched; alert webhook posts counts and ids only.
