# Visibility volatility investigation — 2026-09-08

Read-only investigation of existing local test data. No new vendor scans, production changes, or historical database edits. The audited mention flags below are an offline correction, not a shipped fix.

## Conclusion

The saved Minimalist hybrid comparison reproduces 16/24 = 66.7% versus 10/24 = 41.7%. It uses only six selected neutral prompts, each answered once by four engines. Gemini accounts for four of the six net lost stored mentions. There are also three confirmed brand-identity false positives. Correcting them yields 15/24 = 62.5% versus 8/24 = 33.3%, a 29.2-point gap. This is a real change in this small set of recorded answers; it does not establish that underlying brand visibility deteriorated by 29 points in minutes.

The underlying cause of every model response change cannot be identified from two batches. Random generation/retrieval, differing answer formats and uncontrolled browser context remain possible contributors. Calling the entire change proven ordinary random noise would overstate the evidence.

## Evidence and reproducibility

Sources: `dry-run/scan-v3-verification/comparison-state.json`, `COMPARISON.json`, `COMPARISON.md`, the actual local `visibility_runs`, `visibility_raw_answers`, and `visibility_analyses` records. Credentials were kept in process memory. `minimalist-paired-evidence.json` contains all 48 neutral answers, original and manually audited flags, request hashes and relevant metadata. Original records remain unchanged.

Verified: 24 answers in each hybrid batch, identical six prompt texts, paired engine assignments, IN/en recorded market/language, analysis and generation versions, and matching request hashes for all 24 pairs. All 48 raw/analysis statuses are ok and none has an indeterminate flag. Four-engine method mix stays ChatGPT/Gemini browser collector plus Perplexity/Claude API. There is no denominator change or API-to-browser switch between these two particular batches.

Request hashes cover the request envelope, not the vendor's entire execution context. They do not prove identical hidden browser sessions or actual model versions. All 12 Minimalist Gemini answers are labelled Flash-Lite. Most ChatGPT answers have null model metadata; one first-round answer is labelled gpt-5-6. A model change is neither established nor ruled out by incomplete metadata.

Recorded generation timestamps span 2026-09-07 19:01–19:09 UTC for hybrid 1 and 19:10–19:15 UTC for hybrid 2 (early September 8 in India). Batch API timestamps are ingestion records, not proof of the model's exact execution instant.

| Engine | Stored H1 | Stored H2 | Audited H1 | Audited H2 |
|---|---:|---:|---:|---:|
| ChatGPT | 5/6 | 4/6 | 5/6 | 3/6 |
| Gemini | 6/6 | 2/6 | 6/6 | 2/6 |
| Perplexity | 2/6 | 2/6 | 2/6 | 2/6 |
| Claude | 3/6 | 2/6 | 2/6 | 1/6 |
| Total | 16/24 | 10/24 | 15/24 | 8/24 |

Audited paired results: eight present in both, nine absent in both, seven present only in H1, none present only in H2. The seven losses cluster across prompts and engines; independence should not be assumed for a significance claim.

The exact API baseline selected by the comparison has 12/24 = 50%, with no adjective-only positives found. The reported 61% is not reproducible from that baseline. It requires the exact source run/filter/formula before it can be interpreted. The saved comparison report and checked-out aggregator still display the old composite metric, so old Score /100 columns must not be mixed with the new mention percentage.

## Confirmed false positives

All three hits identify the adjective “minimalist” as the brand, although the surrounding sentence names another brand.

| Round/engine | Prompt | Raw ID | Evidence |
|---|---|---|---|
| H1 Claude | Gentle cleanser | 9563b801-dd79-4463-8bac-e75a5c886a10 | “from Vanicream is another minimalist, fragrance-free option” |
| H2 Claude | Fragrance-free moisturiser | 22f662d3-07f6-4339-b50c-7a48f1ec798d | Doctor Rogers “delivers a minimalist formula” |
| H2 ChatGPT | Gentle cleanser | 6b627793-f51d-4fe9-a696-e24af4efb14c | “Vanicream — Gentle Facial Cleanser : a minimalist option” |

Code: `analysis/deterministic.ts` recognizes standalone alias strings; `analysis/analyse.ts` admits deterministic matches even without reliable entity identity. LLM-only entities also lack validated supporting spans. Stable text matching is not sufficient for common-word brand names.

Fix: distinguish candidate text spans from confirmed brand entities. Require contextual evidence for ambiguous names; validate extraction against exact saved answer spans; cache/version analysis by answer and brand-context versions. Capitalization alone is insufficient. Preserve old analysis versions when backfilling corrected results.

## What actually changed in the responses

Gemini lost Minimalist on gentle cleanser, value routine, oily-skin moisturiser, and local availability. These are actual absences from the saved response bodies. For gentle cleanser, H1 includes Minimalist Oat Extract 6% Gentle Cleanser in a six-brand list. H2 lists Cetaphil, CeraVe, Simple, and Dot & Key without Minimalist. For the value routine, a broad multi-brand discussion became a four-brand product/shopping presentation without Minimalist. It is not a simple parser loss of an otherwise present brand.

ChatGPT H2 local availability (`387044c6-37e0-4a6c-a7ca-93926d363160`) asks for location and includes location-picker UI text. H1 supplied a brand list. The saved H2 text is 322 characters and is counted as a valid non-mention. This is not the earlier Dot & Key “Unable to connect Retry” transport error.

The browser request builder (`collector/client.ts:146-155`) sends prompt, country and index; ChatGPT additionally gets web_search=true. It does not transmit the API system line, language parameter or an explicit model selector. Therefore recorded IN/en is not proof that browser locale and conversational market context were fully applied. Standardize and log actual provider-supported settings; use a transparent, fixed, brand-neutral market context where needed, versioning the measurement when it changes. Do not silently rewrite or expand the selected prompt portfolio.

Claude's saved search queries also change. For fragrance-free moisturiser, H1 has a generic search while H2 adds an India-specific query. Same user prompt does not imply identical retrieval.

Policy: a genuine assistant clarification/non-brand answer remains a non-mention for exposure. Transport failures and extracted UI-only errors are missing observations. If the intended test context was not delivered, flag a measurement-quality problem. Do not selectively drop legitimate negatives or rerun only absent-brand answers until a mention appears.

## Why 24 observations are unstable

One binary answer changes a 24-answer percentage by 4.17 points. Six net flips make 25 points. The selected-prompt scope is correct; the issue is too few repeat observations to characterize inclusion probability reliably.

An illustrative independent-Bernoulli approximation near 50% gives a 95% half-width for the difference between two equal-size independent samples of `1.96 × sqrt(0.5/n)`:

| Answers per estimate | Approximate difference half-width |
|---:|---:|
| 24 | 28.3 points |
| 96 | 14.1 points |
| 240 | 8.9 points |
| 480 | 6.3 points |

These are planning illustrations, not confidence intervals for these runs or a guarantee. Repeated prompt/engine outcomes and common vendor/session effects can be correlated. Two batches cannot establish the required effective sample size or the distribution of repeatability errors.

## Recommended measurement and reporting contract

1. Keep Visibility = confirmed mentioned answers / valid analysed answers × 100. Fix entity identity before validating repeatability.
2. Preserve only the client-selected prompts. Keep prompt text, market, language, engine method and model settings stable, and version deliberate changes.
3. Accumulate balanced repeated observations of the same selected prompts over scheduled cycles. A high-variance engine can receive diagnostic repeats, but these must not silently increase its weight in the headline. Use a balanced published cohort or separately labelled equal-weight aggregation.
4. Define the headline as a stated rolling period, keeping the same formula on the period's eligible observations. Show latest-run snapshots separately. Initial scans are provisional until baseline evidence accumulates. Repeated manual Run Now clicks should not replace a multi-day estimate or overwhelm scheduled observations.
5. A rolling period reduces jitter but adds delay and overlap. It does not prove independent repeatability. Compare equal-length periods with matching composition; expose low coverage and methodology transitions.
6. Replace fixed confidence margins. `confidence.ts:46-57` plus `constants.ts:27-28` return ±6 or ±3 based on days, not measured variance. The score-card hides those margins, but they remain in the payload; do not describe them as actual statistical precision. Show sample/completion counts immediately; only publish quantified uncertainty once a suitable estimator exists. Estimate repeated-measurement uncertainty respecting engine/day clustering and the fixed prompt portfolio.
7. Validate a probabilistic target such as “95% of comparable repeat estimates differ by under 9 percentage points during calibration without known configuration changes.” Measure both absolute differences and directional bias across independent complete batches and days. Do not cap changes, manufacture stability, or prevent real platform shifts from appearing.
8. Keep generation temperature/configuration appropriate to the surface being measured. Lowering API temperature is a controlled diagnostic, not a cure for retrieval variance or a faithful simulation of consumer UIs. Re-running saved analysis should be stable; new consumer answers need not be.

For the six-neutral-prompt/four-engine test, ten balanced repeats produce 240 nominal answers per estimate; two independent such sets require 480. Their effective information may be lower. This is a calibration candidate, not a proposed mandatory paid production setting. Repeats of existing prompts increase observation cost without adding prompt scope. The saved full seven-prompt hybrid batches cost approximately $0.30–$0.34 each, so 20 such batches would be roughly $6–$7 for one brand at the observed mix, before contingencies; it would not by itself validate the proposed 95% service target. More calendar days can supply repeat observations through existing scheduled scans with a longer baseline wait.

No new paid scans were run for this investigation.

## Competitor evidence

- [Profound — Is once a day enough?](https://www.tryprofound.com/blog/is-once-a-day-enough), July 8, 2026: reports a two-week study of 753 prompts across seven platforms comparing daily with ten-times-daily runs. Its broad aggregate visibility estimates were close, and it recommends daily tracking over time. The study explicitly distinguishes same-day randomness from platform drift. These are vendor-reported results from a large portfolio, not evidence that six prompts are precise or a guarantee for ClerAEO.
- [Peec — introduction](https://docs.peec.ai/intro-to-peec-ai): describes daily collection and analysis of patterns over time because answers vary. [Performance documentation](https://docs.peec.ai/understanding-your-performance) defaults to the last seven days and permits equal-duration period comparisons.
- [Otterly — brand report onboarding](https://help.otterly.ai/onboarding4): recommends monitoring daily and interpreting performance over a date range because single-day readings fluctuate.

The reviewed documentation does not establish a universal competitor guarantee of less than ten points between arbitrary consecutive scans. Their general approach supports repeat measurement and period reporting, not forced stability.

## Separate reporting risks discovered

The current composite formula remains in `lib/visibility/aggregator.ts`/`scoring.ts` and in the comparison-report script. The user's new metric is evaluated here by direct count, not presumed shipped.

`read-model.ts:224-247` selects browser-collector rows for an engine whenever any exist in the loaded period, otherwise API. This can abruptly replace the available API population with a small collector sample. It is not the cause of this same-method pair, but needs an explicit method-series transition and baseline policy.

There is also an outcome-sensitive indeterminate heuristic for short/refusal answers. Clarify legitimate non-mentions versus collection/analysis failures so eligibility does not bias the denominator. Both audited Minimalist batches currently include all 24 observations.
