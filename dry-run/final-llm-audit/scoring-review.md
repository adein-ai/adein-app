# Independent scoring / publication audit

Commit reviewed: `87999c0` (`final-llm-setup`). Read-only source review; only audit artifacts written. No paid calls or production operations.

## Confirmed release-blocking findings

### P1 — Reanalysis permanently stops behind already-corrected rows

`lib/visibility/v3/reanalysis.ts:61–85`: the stale-version query selects the newest `limit * 2` historical records **before** excluding raw answers with a current-version analysis. Historical rows are intentionally retained, so after correcting the first 100 answers (default limit 50), every later tick selects those same historical rows and returns nothing. Any older in-window answers remain invisible because `loadAnalysesForRawIds` reads only the current version. A second starvation exists at workspace selection (`reanalysis.ts:193–205`): the same first three workspaces keep winning even after corrected, since their old rows remain.

Reproduction: 150 eligible old analyses, first 100 also have current analyses. `findStaleAnalyses(...,50,...)` returns zero although 50 still require correction. Executed successfully in `scoring-repro.ts`.

Fix direction: page/anti-join against current analyses before applying the work budget, including workspace discovery; filter reporting-window raw rows before treating the page as exhausted. Prove eventual completion across more than 100 rows and more than three workspaces.

### P1 — In-flight scheduled batches can change a published candidate

`lib/visibility/v3/headline.ts:16–21` only checks scheduled kind and observed answers, never run/batch settlement. `publish-job.ts:237–245` passes the entire window returned by `loadV3Samples`, including running batches, to this function. `newestPublishableBatchPerWorkspace` can select an older settled batch while a newer one is running; that older batch then acts as the publication identity for both sets of answers. The stored batch completeness describes only the selected batch.

Reproduction: one completed unmentioned answer yields 0%; adding one analysed mentioned answer from a `running` scheduled run yields a 50% candidate under the completed batch identity. Executed successfully. Also consider a completed engine run with a running sibling: checking individual run status alone is insufficient.

Fix direction: freeze the reporting population to eligible settled batches and exclude all answers from any unsettled batch. Test mixed sibling statuses and overlap between old/new batches end-to-end.

### P1 — Verification inspects a different window from the candidate it publishes

`lib/visibility/v3/publish-job.ts:175–186` loads samples relative to resolution time and the **current plan**, rather than candidate periodStart/periodEnd, then publishes the stored candidate unchanged. Any delayed tick or plan change can replace the evidence being checked. `verification-checks.ts:39–132` never recomputes candidate score/count or checks row identity; sample composition compares only two supplied counts. All five checks pass with one current stored answer and a candidate claiming 100 answers (successful local reproduction). Consequently a passing verification does not establish that the published candidate is supported by the answers examined.

Fix direction: load candidate's exact fixed period (and capture population/collection identity), recompute its eligible score/count under the recorded methodology, compare before allowing publication. Validate changed evidence, delayed resolution and plan changes.

## Test result

86 existing tests passed (metrics, headline, publish-job, analysis and evidence suites), zero failures. Log: `scoring-tests.log`. Additional independent reproduction: `node --import tsx dry-run/final-llm-audit/scoring-repro.ts` passed all three assertions demonstrating the defects. The CLI `tsx` wrapper hit sandbox IPC restriction; `node --import tsx` ran safely without escalation.

## Other concerns / scope limits

- Settled partial batches intentionally publish with completeness metadata when movement is below the trigger; this is explicitly encoded in tests/comments. It differs from the conversation's stronger “only complete batch” acceptance wording, so the release contract should be aligned; not treated as an accidental source bug here.
- Verification's collection check includes secondary series excluded by headline computation, and raw-text check only requires one mention with text. Sample composition uses count rather than prompt/engine population. These are methodological limitations beyond the confirmed window mismatch above.
- Core visibility denominator excludes branded, indeterminate and missing analyses; no-surface observations count as unmentioned. Fresh checks are kept out of headline by run kind. Existing tests cover these behaviors.
- No live-vendor accuracy study, hosted data verification or production approval performed. Recommendation for reviewed commit: NO-GO until confirmed findings are corrected and independently reverified.

## Fix pass — 2026-09-09

All three confirmed findings have source fixes in the working tree:

- Reanalysis pages beyond corrected historical rows; workspace discovery pages in-window raw answers and consumes its work budget only for workspaces still needing correction. Publication holds while any current-window backfill remains, preventing publication of the first corrected page alone.
- Headline construction rejects unsettled runs and all completed siblings of an unsettled batch. Publication supplies the complete run inventory, including queued runs with no raw answers.
- Verification loads the candidate's exact stored start/end dates, independent of current plan/date, rebuilds its eligible count/score/methodology/prominence, and rejects mismatches. Comparison permits only the database's documented three-decimal numeric rounding. Secondary series are excluded consistently with headline construction.

Validation: **91 tests pass**, zero failures, across scoring/headline/publication/analysis/evidence. Added regression cases demonstrate more than 100 historical rows, progress through five workspaces, queued sibling exclusion, a two-month verification delay, a forged candidate count rejection, SQL decimal precision, and publication waiting for backfill. See `scoring-fix-tests.log`. The original `scoring-repro.ts` records pre-fix assertions and is intentionally not a post-fix test.

Typecheck at this stage reported only an unrelated worker.ts missing import being fixed by its owner; no scoring type errors. Independent second-pass review and root full verification remain required before release approval.

Second-pass correction: reviewer identified that passing primary-only rows to verification suppressed its mixed-method detector. Fixed by exposing settled scheduled observations before method splitting; candidate scoring still uses primary series, verification sees all settled methods. Expanded integration test confirms a mixed-method candidate is explained rather than published. All 13 publication tests pass (`scoring-round2-tests.log`). This supersedes the fix-pass sentence saying secondary series were excluded from verification.
