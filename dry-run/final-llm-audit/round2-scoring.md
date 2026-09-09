# Independent round-two scoring review — 2026-09-09

Reviewed working-tree fixes in `headline.ts`, `publish-job.ts`, `reanalysis.ts`, `read-model.ts` and their added tests, independently from their implementing agent. No source modifications made by this reviewer.

## Confirmed regression requiring correction

**P2: Method-change verification loses its evidence before checking it.** `publish-job.ts` passes `headlineEligibleRows(loaded.rows, loaded.runs)` to `runVerificationChecks`. That helper returns `splitSeries(observed).primary`, intentionally retaining only one collection method per engine. `verification-checks.ts` then looks for multiple methods per engine to fail the `collection_method` check. With the new input, this check cannot detect a mixed-method reporting window and can permit a held candidate that previously failed verification. Use settled scheduled observations before primary-series splitting for verification, retaining primary series for candidate arithmetic. Sent to implementation agent for correction and a regression test.

## Checks completed

- In-flight batch exclusion also sees queued siblings with no raw answers when full run inventory is supplied by publication.
- Frozen candidate dates are supplied as explicit read-model bounds; changing current time or plan does not substitute a different reporting interval.
- Candidate reconstruction compares methodology, count, visibility and prominence, allowing the documented database rounding tolerance.
- Stale analysis pagination advances beyond already-corrected and out-of-window history; workspace discovery skips completed workspaces without consuming the correction budget.
- Reads fail closed on database errors in stale detection.
- Publication stale backfill hold reviewed; implementing agent added its focused regression while review was running.

Focused run: `node --import tsx --test lib/visibility/v3/headline.test.ts lib/visibility/v3/metrics.test.ts lib/visibility/v3/publish-job.test.ts lib/visibility/v3/read-model.test.ts` — **99 passed, zero failed** before the final stale-hold regression was added. Output: `/private/tmp/final-llm-round2-scoring-tests.log`.

Operational limitation: stale discovery scans historical old-version analyses and completed workspaces without a durable progress cursor. Correctness starvation is repaired, but database-read/time cost can grow with history; no scale/performance sign-off inferred from the fake-database tests.

No production database or live vendor checks performed. Round-two sign-off is pending the method-verification regression correction.

## Resolution and independent recheck

The implementing agent corrected the regression by extracting `settledScheduledRows`, passing unsplit settled observations to verification, and retaining primary-series filtering for candidate arithmetic. The delayed-verification integration regression now also constructs mixed methods and asserts a `collection_method` failure. Independently inspected this correction and reran the four focused suites: **99 passed, zero failed**. The final run includes the stale-backfill publication-hold regression. No confirmed issue remains within the reviewed change scope. This is source/fixture sign-off only; the operational and environment limitations above still apply.
