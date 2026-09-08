# Minimalist IN — Run Now timing

Measured 2026-09-09 IST, branch feature/scoring-v3 at 36a21c8. Real vendor APIs, existing local Supabase validation workspace, same 40 unbranded prompts. Used production enqueueOnDemandBatch and executeBatchRuns with default generation concurrency 4 and analysis concurrency 6. No application code edits.

This measures backend enqueue through the first worker pass, not browser click-to-render or hosted serverless execution. All four engines use APIs on Run Now/onboarding. Another pre-existing API test was running concurrently against the same vendor accounts; timing and rate-limit results are therefore confounded.

Queue insertion: 44 ms. First stored raw answer: 15.429 seconds. First worker pass ended: 491.761 seconds (8m12s). Full 160-answer readiness was NOT achieved.

| Engine | Worker duration | Usable answers | Visibility |
|---|---:|---:|---:|
| ChatGPT API | 179.633 s | 40/40 | 50.00% |
| Gemini API | 100.975 s | 40/40 | 95.00% |
| Perplexity API | 92.150 s | 37/40 | 83.78% |
| Claude API | 118.833 s | 23/40 | 91.30% |

Sequential engines account for almost the entire elapsed time. Aggregate 110/140 = 78.57% visibility; prominence 58.09; no unavailable positions. These are partial-sample figures, not a successful validation result. Ledger-estimated spend $4.419992; not invoice-reconciled.

## Shortcomings observed

- Three Perplexity generation requests failed with HTTP 429, explicitly request rate limit exceeded. The concurrent test may have contributed; causality cannot be isolated here.
- Seventeen Claude generation requests failed with HTTP 400. The persisted code does not contain a detailed vendor explanation, so the exact rejection reason is unresolved.
- Twenty-three analyses retained anthropic_http_400 and two retained unparseable_extraction despite status ok. Deterministic fallback allowed these answers into metrics, but the run records analysis_pending and schedules recovery. The displayed metrics therefore do not prove full extraction quality.
- executeBatchRuns awaits one complete engine before starting the next. No test-only parallelism was introduced.
- Run Now route maxDuration is 60 seconds; this uninterrupted local worker took 492 seconds. Hosted termination/recovery and final dashboard rendering were not exercised. Do not present 8m12s as a verified hosted customer SLA.

## Comparison with prior supplied report

Prior: three engines, hybrid paths, 120/120 answers per round, 7.89–8.96 minutes, visibility 84.17–86.67%, roughly $0.64 per round.

Current: four API engines, only 140/160 usable answers, 8.20 minutes to partial first-pass completion, 78.57%, $4.42 estimated. ChatGPT API was 50% versus prior collector 82.5–90%; this is a different collection method, not evidence of a real brand decline. The common three-engine subset is 89/117 = 76.07%, still incomplete and method-confounded. No new repeatability spread can be calculated from one round.

Stopped after the incomplete first round to avoid repeating failures and unnecessary spend. No replacement generation, migrations, production data changes, or additional rounds were performed. Prior spend-guard rejection in CLIENT-TIMING.json is preflight history; the final stop was the incomplete round.

Evidence: CLIENT-TIMING.json and CLIENT-TIMING-ERRORS.json in this directory.
