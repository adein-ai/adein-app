# Scan rebuild and collector integration

Feature plan, 2026-09-07. Source of truth for the production rebuild that replaces the primed single-call scan with the neutral two-stage pipeline, adds the Bright Data collector with automatic API fallback, and hard-codes the locked plans. Decisions and numbers: `docs/brain/01-product/Pricing Discussion.md` section 9. Measured data: `dry-run/cost-probe/`.

## 1. Why

Dry run 1 (2026-09-04) showed the live scan names the target brand inside the generation call, stores no raw answer and invents citations. Every answer-derived number is invalid. The benchmarks of 2026-09-06 established the corrected design, the per-engine costs, and that consumer-interface collection is cheaper and closer to what a shopper sees. This plan builds that into the product.

## 2. Locked scope

### Plans

| Plan | Price | Prompts | Refresh | Engines | Extras |
|---|---|---|---|---|---|
| Standard | $29 | 30 (6 may be branded, Brand Battle) | weekly, daily rolling collection, 1 country | ChatGPT, Gemini, Perplexity | Claude model-only at +$9 labelled "no search"; at least 4 on-demand runs a month |
| Pro | $99 | 80 (12 may be branded) | every 3 days, daily rolling collection, multi-country | ChatGPT, Gemini, Perplexity, Claude grounded (web search, location, max_uses 1, Batch API), Google AI Overviews, Google AI Mode, Copilot | 8 to 10 on-demand runs a month |

Copy rule: "monitored daily, every prompt refreshed weekly / every 3 days". Never "daily scan". No score without its sample count.

### Collection sources

| Path | Source | Label on row |
|---|---|---|
| Onboarding first scan, on-demand runs | Official APIs, all engines | `api`, "preview, API-based" |
| Scheduled: ChatGPT, Gemini, AI Mode, AI Overviews, Copilot | Bright Data collector, country per brand | `collector` |
| Scheduled: Perplexity | API with user_location | `api` |
| Scheduled: Claude on Pro | API, web search tool, user_location, max_uses 1, Batch API | `api-grounded` |
| Claude on Standard | API, model-only, market hint | `api-model-only` |
| Fallback | API, automatic on collector failure | `api-fallback`, own series |
| Control | 10 percent of ChatGPT prompts also through the API | `api-control` |

### Automatic fallback

Trigger: collector job fails, returns under 90 percent of records, or misses a 30-minute window. Action: that engine runs through the API for that run, automatically, into its own labelled series; dashboard marks the run "collected via API". Next scheduled run tries the collector first. A run is all collector or all API per engine. An engine budget caps fallback spend per brand per month and alerts before it is exceeded.

## 3. Phases

### Phase A: neutral two-stage scan path (2 days)

1. `raw_visibility_answers` table: engine, model (nullable), collection_method, market, language, search_enabled, search_used, citations (canonical, deduplicated on URL without query), search_sources, shopping (JSON), ads (JSON), answer_text, answer_markdown, answer_section_html, tokens, cost_estimate, vendor_job_id, page_build_id, generation_version, prompt_hash, request_hash, timestamps. Additive migration only.
2. `visibility_analyses` table: brand, mentioned, mention spans, position (mention order), position_type, sentiment, competitors, citations classified verified / model-only, card_presence, confidence, analysis_version.
3. Neutral generation builder shared by scheduled runs, on-demand runs, onboarding and retries: one system line with market and language plus the buyer prompt. No brand, alias, domain, product, competitor or evaluation intent. Unit test asserts none of those strings can reach the request.
4. Analysis stage: deterministic alias and domain match first, Haiku 4.5 JSON extraction for the rest, marketplace exclusion list, interface-string cleanup for collector text, three signals per answer.
5. Score version bump; legacy rows excluded from dashboards and trends; per-engine, per-method series.
6. Duplicate-job lock; retry analysis without regenerating; missing answer stays null, never "not mentioned".
7. Calibration harness: a production request versus a direct neutral request must match byte for byte except market, language and provider fields.
8. Per-call spend logging into `llm_spend_events` for every generation and analysis call, engine budgets per brand per month.

### Phase C: engines and collector (1.5 days)

1. Engine adapter interface ported from `dry-run/cost-probe/run.mjs`: OpenAI Responses with web search and user_location; Perplexity with user_location; Gemini API grounded with thinking low (fallback path only); Claude grounded with max_uses 1 and Batch API for scheduled runs; Claude model-only with market hint. Grounded flag from actual search use. Model name from config, never hard-coded.
2. Collector adapter ported from `bd-run.mjs`: async trigger, poll, per-record schema check, uppercase country code, numeric index, cleanup, canonical citations, model and build id captured where present, snapshot id stored. Engines: ChatGPT, Gemini, AI Mode, AI Overviews (SERP product), Copilot.
3. Fallback controller per section 2.
4. Scheduler: daily rolling collection (about one seventh or one third of prompts per day), per-plan cadence, on-demand runs queued with "results in a few hours", onboarding first scan on the API.
5. `lib/platforms.ts` and `lib/dashboard-ui.ts` engine roster to the seven engines with per-plan availability; `lib/plan.ts` quotas to 30 and 80; sampler constants replaced by cadence per plan.

### Phase D: measurement and labels (1 day)

1. Discovery visibility on unbranded prompts as the score; Brand Battle on branded prompts as a separate score; never mixed.
2. Rolling windows (28 days Standard, 14 days Pro) with sample counts on every score.
3. Per-row and per-tile labels: collection method, located or market hint, grounded or model-only, verified citation or model-only citation.
4. Daily canary: five fixed prompts through collector and API; alert on brand-overlap drop against the trailing 14 days or a page build id change.
5. Methodology page, one paragraph per engine and path; privacy policy line on the collection provider.
6. Recommendations unchanged (deterministic); briefs quotas unchanged.

### Then

Dot & Key rerun on the corrected path and report regenerated without the internal page. Dry run: 10 Indian and 10 US brands, market-specific collection, three repetitions per prompt for the first reading.

## 4. Pre-build tests (day 0, about $1)

1. Gemini collector pilot: 30 prompts, country IN, free tier. Confirms country, search behaviour, fields.
2. Grounded Claude measurement: 30 prompts, web search, user_location IN, max_uses 1. Replaces the $0.030 estimate.
3. AI Overviews collector price from Bright Data's SERP product.

## 5. Verification and commitments

- Adversarial logic agent and adversarial UI agent on every section, both themes, edge cases and empty states, all confirmed findings fixed, round-2 re-verify, zero bugs.
- `npx tsc --noEmit`, `npm test`, `npm run build` green before any push.
- Tests: generation neutrality, pipeline ordering (store before analyse), cache and lock behaviour, retry neutrality, citation integrity, score integrity (no summary shown as verbatim), method isolation (fallback never merges), calibration harness.
- Security: secrets only in `.env.local`, vendor token never logged; collector input validated client-side; per-record schema check before a row is counted; RLS on the new tables, service role only; engine budgets prevent runaway spend; rate-limit backoff on every adapter.
- Push to `origin` only, on a feature branch. Preview and explicit founder go before any deploy or migration. Migrations are additive only.
- `docs/costing/EXPENDITURES.md`, the feature notes, `Change History`, `Decision Log` updated in the same session.

## 6. Timeline

| Day | Work |
|---|---|
| 0 | Pre-build tests; plan approved |
| 1 to 2 | Phase A |
| 3 | Phase C adapters and collector |
| 4 | Phase C fallback and scheduler; Phase D labels and windows |
| 5 | Phase D canary and methodology; verification passes; Dot & Key rerun |
| 6 onward | 20-brand dry run |

## 7. Open items carried

Stripe account country (finance model only); Copilot reliability watch; Bright Data KYC review if triggered; grounded Claude and Gemini collector numbers to be replaced by day-0 measurements.
