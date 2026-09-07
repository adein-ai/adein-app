# Round 4 findings for the BACKEND fixer (scan v3)

Executable probes for all five: scratchpad/r4-probe.test.ts (run `npx tsx --test <path>` from the repo root). Read it before fixing.

**R4-L1 (HIGH) A storage fault that does not clear leaves a paid run open forever, silently.**
`worker.ts:745-752` (completeRun) and `:789-796` (expireRun). Submitted collector run, 3 rows stored, 25 h past deadline, every visibility_analyses insert rejected with a non-unique error (23514, 22003, or read-only mode). storeAnalysis throws StorageWriteError -> isStorageError -> releaseRun(run.id, {}). Six consecutive ticks days past the deadline leave the run analysing with locked_at null every time. No attempt cap, no deadline check, no alert; because the lock is always released, tick.ts:164-179's run_stuck alert (which needs a lock held > STUCK_RUN_ALERT_HOURS) can never fire. listInFlightRuns orders by deadline_at ascending limit 25, so the stuck run is re-processed first on every tick forever and permanently consumes an in-flight slot.
Fix: bound the storage-retry path. On each storage release, releaseRun(run.id, { attempt: run.attempt + 1 }), and when attempt >= MAX_RUN_ATTEMPTS close the run (failed, error "storage") and raiseAlert instead of releasing silently. Keep the no-fallback rule; only add termination. Test: repeated storage faults terminate with an alert rather than looping.

**R4-L2 (medium) The zero-row no_prompts verdict is built on a read that cannot fail loudly.**
`worker.ts:321-328`, enabled by `raw-store.ts:97-105` (`const { data } = ...; return (data as RawAnswerRow[] | null) ?? []` discards error). Collector run, 3 ok rows stored and analysed, one transient read error (57P01) on finishRun's own loadRawAnswersForRun: the run closes failed / no_prompts / delivered_count 0 with completed_at set while three paid ok rows sit in the table. Terminal. hasCompletedV3Batch returns false and the tick's collector failure ratio counts it as a failure.
Fix: loadRawAnswersForRun destructures error and throws StorageWriteError("visibility_raw_answers", error.code), like storeRawAnswers. Then an unreadable table takes the R4-L1 retry path and the zero-row branch only fires on a verified-empty read. Test it.

**R4-L3 (medium) A collector job is bought for a workspace with no brand profile and its snapshot is then discarded.**
Submit uses brandOrNull (`worker.ts:458`), completion uses loadBrandContext (`worker.ts:497`) which throws the non-retryable Error("brand profile not found") (`brand-context.ts:44`). A workspace with prompts and no brand_profiles row is fully schedulable (roster.ts:42-47 defaults market/language). executeRun submits and buys one Bright Data job; completeRun closes the run failed with 0 raw rows and no fallback. Same when the profile is deleted between submit and completion. The API and Claude-batch paths load the brand before spending. The test at round2-lifecycle.test.ts:621 asserts only the submit half.
Fix: preferred is to fail fast in submitCollector when brandOrNull returns null (match submitClaudeBatch, no spend). Alternative, if the product wants collector runs without a profile: use brandOrNull in completeCollector, store the snapshot rows first, then close partial with error "no_brand_profile". Pick the fail-fast option unless the code shows a reason not to. Test both submit and completion halves.

**R4-L4 (low) expireRun owns every status except submitted, including queued.**
`worker.ts:779-786`; resumeRun at `:799-831`. A run that is queued at claim time (tick reads its list at 152-153 and the status can change before the claim; overlapping ticks are expected) gets requeued with attempt 2, burning an attempt on work that never ran; at MAX_RUN_ATTEMPTS it closes expired/deadline; a queued browser_collector run is closed expired immediately with 0 triggers, killed before it ever submits.
Fix: mirror guard at the top of expireRun: `if (run.status === "queued") { await releaseRun(run.id, {}, deps); return run; }`. Test it.

**R4-L5 (low) The competitors throw widens an existing degrade in the scheduler.**
`scheduler.ts:106-110` catches every loadBrandContext error and sets brand = null; `brand-context.ts:60` now throws on a competitors read error that used to be ignored. A transient competitors read error during planScheduledBatches makes the whole context null, so applyPromptCaps sees only the stored is_branded flag: an unflagged branded prompt is counted as unbranded, slips past limits.brandedPrompts, and changes the branded-first ordering that feeds sliceForDay. Execution-time classification is unaffected.
Fix: in loadWorkspacePrompts, rethrow when the error is StorageUnavailableError/StorageWriteError and map only "brand profile not found" to null. Test it.

## Verified clean by round 4, do not change
Zero competitors returns data: [] with error null, nothing throws. All-no_surface and all-neutrality-violation runs leave rows so the zero-row branch cannot fire on them. brandOrNull's three call sites all sit inside a try whose catch releases the lock. No new null->0 or missing->observed path.
