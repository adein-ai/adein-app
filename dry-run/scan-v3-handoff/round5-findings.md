# Round 5 findings (scan v3). Probes: scratchpad/r5-probe.test.ts, all 4 reproduce. Run `npx tsx --test <path>`.

**R5-L1 (HIGH) `attempt` now serves two masters; the storage path eats the inline requeue budget.**
`worker.ts:226-228` (releaseAfterStorageFault burns attempt) vs `worker.ts:903` (resumeRun's requeue guard `missing > 0 && run.attempt < MAX_RUN_ATTEMPTS`). Two shapes:
- Zero retries (probe P1): inline run, 3 prompts, 1 stored, attempt = 3 from two legitimate requeues, stale lock, one transient 57P01 on visibility_raw_answers. expireRun -> resumeRun throws -> releaseAfterStorageFault sees attempt >= MAX on the FIRST fault -> critical alert + failed/"storage". The bounded retry is zero retries for runs that already had a rough life.
- Budget theft (probe P2): same run at attempt = 1. Two transient read faults on two ticks take attempt 1->2->3 while nothing about the run changed. Storage recovers; the third expireRun finds missing = 2 but attempt is spent, skips the requeue, and closes **completed, delivered 1 / expected 3**. Prompts q2 and q3 are never asked, no alert, 0 generate calls.
- The same counter leaks into triggerFallback (`worker.ts:717` `attempt: run.attempt + 1`): a collector run that burned storage attempts spawns a fallback at attempt 3-4, which gets no inline requeue of its own.
Fix: do NOT write `attempt` in releaseAfterStorageFault. Bound the storage retry on its own axis: a `storage_attempt` column on visibility_runs (the migration is unapplied, add it there), or elapsed time since started_at. The requeue guarantee at :903 and the fallback attempt seed must stay untouched. Test both probe shapes.

**R5-L2 (HIGH) Both new terminal closes strand paid answers that can never be analysed and never be read.**
`worker.ts:241` (storage) and `worker.ts:253-269` (closeWithoutBrand, called at :592 and :662). Probe P3: onboarding collector run, profile deleted between submit and completion, 3 paid ok rows stored, 0 analyses, run closed failed/no_brand_profile. Unrecoverable: finishRun is only reachable from runInline / completeCollector / completeClaudeBatch / resumeRun, all gated by claimRun, which only takes OPEN_RUN_STATUSES (`constants.ts:69`); a closed run can never be claimed again and there is no re-analysis or backfill entry point anywhere in app/, lib/ or scripts/. Downstream: `read-model.ts:168-170` isObservedRow requires analysis !== null for ok rows, so those answers are excluded from samples, splitSeries and buildCoverage forever; meanwhile `runs-store.ts:430-436` onboardingState counts their ok raw rows as a delivered first scan, so resolveRunNowKind (`on-demand.ts:48`) returns on_demand and the free onboarding is spent. The customer pays, sees the answers in the live preview, then sees nothing, and loses the free retry. Same shape for the storage close whenever the fault was on visibility_analyses, which is the R4-L1 test's own scenario.
Fix, both parts:
(a) a re-analysis entry point: a tick job that finds raw rows with no analysis at ANALYSIS_VERSION belonging to closed runs and analyses them (respecting the analysis budget and the claim lock). Keep it bounded per tick.
(b) until (a) runs, exclude runs whose error is `no_brand_profile` or `storage` from onboardingState's delivered check so the free scan is not consumed.
Test both.

**R5-L3 (LOW) The storage close writes no counts, so the run row and the preview disagree.**
`worker.ts:241` writes status/error/completed_at only; delivered_count stays 0 (probe P1: delivered 0 with 1 row in the table). `app/api/scans/progress/route.ts:76-80` and `read-model.ts:695-696` then report expected 3 / delivered 0 / ok 0 while the same route's preview block reads the raw rows directly and shows the answers.
Fix: attempt loadRawAnswersForRun inside a try in releaseAfterStorageFault and write counts when it succeeds; the fault is often confined to visibility_analyses.

**R5-L4 (MEDIUM) The roster fail-closed throw was applied to two pure read paths; the dashboard now 500s where it used to render.**
`roster.ts:50` is new. `lib/scan-store.ts:1077` calls loadWorkspaceRoster as the first await in loadV3DashboardPayload, and `app/api/dashboard/route.ts:24` has no try/catch, so a transient brand_profiles blip is an uncaught 500 for the whole dashboard where it previously rendered with a cosmetically wrong market label. `app/api/workspace/engine-status/route.ts:23` degrades the same way. The fail-closed rationale is a write-path argument; nothing is stored on either of these paths.
Fix: keep the throw for the write paths (`scheduler.ts:139`, `on-demand.ts:55`) and give the read paths a tolerant variant, or catch in loadV3DashboardPayload and fall back to the defaulted roster. At minimum wrap the dashboard route so StorageUnavailableError returns 503 with a body rather than an uncaught 500. Prefer the tolerant read variant, and make it obvious in the name (e.g. loadWorkspaceRosterForRead).

**R5-L5 (LOW) resumeRun was left behind by R4-L3: the same missing profile closes expired/"deadline" with no counts.**
`worker.ts:912-913`. Probe P4: inline run, 1 paid row stored, profile deleted, expireRun -> `rows.length > 0 && brand` is false -> expired/"deadline", delivered_count 0, row still in the table. The two completion halves now close no_brand_profile WITH counts; this third site blames the vendor's deadline for our own missing profile.
Fix: `if (rows.length > 0 && !brand) return closeWithoutBrand(run, deps);` before the expire release.

## Verified clean by round 5, do not change
The queued early return in expireRun (tick reads queued runs independently and always progresses them). raw-store throws reaching uncatching callers (every caller sits inside a catch; enqueueOnDemandBatch maps StorageUnavailableError to 503). No new null->0, missing->observed, or discarded answer. brand_profiles.workspace_id is a primary key so maybeSingle cannot throw a multi-row error.
