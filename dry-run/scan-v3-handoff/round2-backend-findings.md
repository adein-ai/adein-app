# Round 2 findings for the BACKEND fixer (scan v3, diff since 8ac0b3c)

Line numbers are from the current tree. Reproductions for R2-L1..L7 live in `scratchpad/proof.mts` (read-only reference).

## Logic

**R2-L1 (high) Collector answers are stored under the wrong prompt when a prompt is deleted or edited between submit and complete.**
`lib/visibility/v3/worker.ts:408` re-reads `loadPromptJobs(run.prompt_ids)` at completion; `runs-store.ts:451` drops deleted/blank prompts and `:452` dedupes by hash; `collector/ingest.ts:308-310` maps vendor record `index i+1` to `jobs[i]` of that new list. The list submitted at `worker.ts:376` is not persisted.
Scenario: on-demand Copilot run, 5 prompts, user deletes prompt 2 during the 4 h window. 3 of 4 stored rows carry another prompt's answer, then the run fails low_delivery. Editing a prompt keeps the position, so the old text's answer is stored under the new prompt_text/prompt_hash.
Fix: persist the submitted job list on the run (ordered prompt_hash + text, e.g. a `submitted_jobs` jsonb column in the unapplied migration) and map records by that; a record whose original prompt no longer exists is dropped, never re-attributed.

**R2-L2 (high) `expireRun` requeues `analysing` collector and Claude-batch runs, and the requeue re-submits the vendor job (double spend). Regression from the L5/L12 fix.**
`worker.ts:689-699` requeues any non-submitted run with `rows.length < expected_count`; `executeRun` then goes back through `submitCollector` (`:616-623`) or `submitClaudeBatch` (`:625-626`), triggering a brand-new paid job. Ledger records nothing for the second job (all rows duplicate in storeAndRecord), so the spend guard never sees it. Up to MAX_RUN_ATTEMPTS=3 jobs per run.
Fix: only requeue runs whose method is resumable inline (`api`, `api_fallback`); for `browser_collector` / Claude batch in `analysing`, call `finishRun` whenever rows exist; compare against the rows the run can still have (`jobs.length` from loadPromptJobs, or the persisted submitted_jobs), not `expected_count`.

**R2-L3 (medium) Delivery ratio uses creation-time `expected_count`; one deleted prompt on a small run fires a spurious fallback.**
`worker.ts:433-437`: `expected = run.expected_count || jobs.length`, delivered counted over current jobs. 5-prompt scheduled ChatGPT collector run, one prompt deleted, snapshot delivers 4/4: error low_delivery, fallback run created, 4 API generate calls. Standard slices are 4-5 prompts per day, so this is the normal case.
Fix: `expected = jobs.length` (prompts that still exist).

**R2-L4 (medium) A `running` / `analysing` run with a stale lock is not resumed until its deadline (4 h on-demand collector, 24 h Claude batch).**
`tick.ts:188-191` only calls expireRun when isPastDeadline; a stale lock before the deadline does nothing. With the webhook after() 60 s cap this is the normal path for any collector run whose analysis does not finish in 60 s.
Fix: in the tick, treat a stale lock (`!hasFreshLock`) on running/analysing as resumable now (call expireRun, whose logic keeps stored rows), not only past the deadline.

**R2-L5 (medium) A transient storage error mid-store closes a paid run as `failed`; stored rows never analysed, snapshot never re-fetched.**
`raw-store.ts:88` and `runs-store.ts:246` throw a plain Error; `worker.ts:177-181` isRetryableError only recognises StorageUnavailableError or retryable === true, so completeRun (`:668`) and executeRun (`:630`) mark the run failed.
Fix: throw a retryable storage error (subclass StorageUnavailableError) from storeRawAnswers / markRun on non-unique failures; leave the run submitted (collector/batch) or running (inline, requeue path resumes).

**R2-L6 (medium) = R2-S2. The 60 s body-read deadline does not apply to the streaming snapshot path: a stalled stream hangs the worker.**
`collector/client.ts:74-83` checks elapsed time only between chunks; `await reader.read()` at `:78` has no timer.
Fix: race reader.read() against the remaining deadline (same idiom as readText), cancel the reader on timeout, throw the retryable timeout error. Add a test with a stream that sends one chunk then stalls.

**R2-L7 (medium) A "ready" snapshot with an empty body is a non-retryable parse error and closes the paid run.**
`client.ts:265` comment says the vendor returns an empty body for a still-warming snapshot, but JSON.parse("") at `:261` throws and `:263` converts it to a non-retryable parse error.
Fix: treat an empty/whitespace 200 body as null (re-poll like 202); keep genuine malformed JSON non-retryable. Adjust the L15 second test accordingly.

**R2-L8 (low) Onboarding attempts are unbounded.**
`on-demand.ts:56-59`, `runs-store.ts:387-398`: attempt n+1 allowed whenever nothing delivered and nothing open; no cap; run-now skips requireEntitlement for onboarding.
Fix: cap onboarding at MAX_RUN_ATTEMPTS (then route the click to on_demand with quota), and count partial collector rows toward "delivered".

**R2-L9 (low) Neutrality check inconsistent across paths.**
`request-builder.ts:72` uses includes; `prompt-classifier.ts:16` uses word boundaries; `worker.ts:369-393` submitCollector never calls assertNeutral. Brand "Zen", prompt "zendesk vs freshdesk" is a permanent neutrality_violation on API runs but is sent on collector runs.
Fix: one shared word-boundary predicate for both classification and assertNeutral's prompt check, applied on the collector path too. Update the orchestration test that enshrines the substring behaviour if needed, keeping the calibration test byte-for-byte.

**R2-L10 (low) Spend guards page the entire month's ledger on every run start.**
`budgets.ts:41,21` call monthlySpend which reads every llm_spend_events row of the month in 1000-row pages before every executeRun and fallback.
Fix: a server-side sum RPC in the unapplied migration (security definer, service role), used by monthlySpend, with the paged read as the fallback only when the RPC is missing; fail closed on RPC error.

## Security (all low)

**R2-S1** `app/api/scans/run-now/route.ts:44` + `budgets.ts:101-109` + `on-demand.ts:44,82`: Run Now cap is check-then-insert; two requests straddling the fixed 60 s rate-limit window both pass and both insert, so daily cap 2 becomes 3. Fix: derive the on-demand run key from a day-scoped slot (`ondemand:${day}:${usedToday+1}`) so the unique index rejects the loser, and treat the unique violation as quota_exhausted.

**R2-S2** = R2-L6.

**R2-S3** `budgets.ts:60`: onDemandBatchesSince returns 0 (allowed) when deps.supabase is null. Fix: return Number.MAX_SAFE_INTEGER like the error branch.

**R2-S4** `collector/webhook-handler.ts:105-121,124-126`: no rate limit on the webhook; each replay of a known snapshot id schedules completeRun (one vendor GET), each unknown well-formed id inserts an ignored event row. Fix: `rateLimitShared(\`bd-webhook:${snapshotId}\`, 1, 60_000)` before scheduling; skip the ignored insert for ids with no run.

**R2-S5** `.env.example` lacks `BRIGHT_DATA_DATASET_PERPLEXITY` which `config.ts:84` reads. Add the name.

**R2-S6** `alerts.ts:22` vs `alerts-admin.ts:42`: two different tenant-key scrub lists. Fix: one exported constant in alerts.ts used by both (alerts-admin.ts is owned by the UI fixer; export the constant and write the one-line import request to scratchpad/backend-handoff-r2.md). Also delete the unused duplicate `isOperatorUser` in `config.ts:206` if alerts-admin has its own; check which one the alerts route imports first and keep that one.

## UI item that lives in your files

**R2-U1 (medium) Live preview coerces an unusable analysis into "no brand hit".**
`app/api/scans/progress/route.ts:57-63,101` selects only raw_answer_id, brand_mentioned with no analysis_version / status / indeterminate filter, then Boolean(). A parse_error or indeterminate row renders as "no brand hit". Fix: select status, indeterminate, analysis_version; filter analysis_version = ANALYSIS_VERSION; set null when status !== "ok" || indeterminate.

## Note (not a finding, do not change)
`app/api/cron/visibility-tick/route.ts` maxDuration 300 and vercel.json */5 assume Vercel Pro; run-now comments mention Hobby. Leave as is; the founder owns the Vercel plan.
