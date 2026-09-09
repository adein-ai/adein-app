# Independent security and collector review

Reviewed baseline: final-llm-setup 87999c0, 2026-09-09. Compared application/security changes against scan-rebuilt and origin/main. The findings below were confirmed in source and offline injected-transport probes. No vendor calls, production mutations, credentials, or database permission changes were performed.

## Confirmed findings and corrections

1. **P1: transient Oxylabs reads became terminal missing delivery.** Baseline `lib/visibility/v3/collector/oxylabs.ts:207-217` swallowed exhausted network/GET failures without marking the job pending. A pre-deadline all-network-error probe returned `[]`, and worker low-delivery handling could purchase an API fallback while the original paid job still existed. Corrected: unreadable jobs remain pending until the deadline; the deadline still permits available partial records. Regression covers waiting and preserving already fetched records at deadline.

2. **P1: mixed uncertain purchases lost their spend holds and job durability.** Baseline `lib/visibility/v3/collector/oxylabs.ts:101-127` represented a lost POST response as an empty ID, indistinguishable from rejection; one successful prompt made the entire bulk call successful. Offline probe returned `["1111111", ""]` after success plus simulated response loss. Baseline `worker.ts:620` then finalized the whole reservation using only retrieved answers. Also, successful IDs were held only in memory until every sequential submission ended. Corrected worker submission uses a durable paid-operation journal entry per prompt. Previously recorded IDs replay without another POST; unresolved requests retain individual reservations. Completion accounts only known delivered jobs, and low delivery with unknown submission slots does not buy fallback replacements. A read-only journal lookup preserves existing bulk-operation recovery behavior. No schema migration is required.

3. **P2: market-aware routing was not used by execution.** Baseline `worker.ts:526` called `collectorVendorFor(run.engine)` although configuration supports a market argument. Brand profile accepts two-letter codes beyond the adapter's twelve mapped markets. With credentials present, NZ was routed to Oxylabs and failed inside the paid reservation. Corrected: market reaches worker vendor selection, scheduled/on-demand vendor assignment, canary vendor assignment, and method selection. Regression verifies NZ uses Bright Data without an Oxylabs purchase.

## Verification

- Offline pre-fix probes: mixed unknown submit returned empty slot; transient pre-deadline result fetch returned terminal empty list.
- Corrected targeted suite: **79 passed, 0 failed**, using `node --import tsx --test` on collector/oxylabs, run-lifecycle, spend-quota and round2-lifecycle test files.
- New worker regressions exercise retained unknown reservations, no fallback for those unknown purchases, durable ID replay without new vendor calls, and real worker market routing.
- TypeScript `tsc --noEmit` passed after the collector corrections; the coordinating audit repeats the final gate after all concurrent changes settle.

## Security boundaries inspected

- Scan Run Now resolves a signed-in user and checks workspace membership through `getWorkspaceScanContextBySlug`; entitlement and monthly/daily admission gates are server-side.
- Progress resolves membership against the batch's own workspace before returning raw-answer previews.
- Workspace alerts restrict fleet-wide rows to an explicit operator user allowlist; alert acknowledgement validates ownership.
- Bright Data webhook requires a timing-safe bearer-secret comparison, validates snapshot IDs, looks up a known vendor job, rate-limits wakeups, and fetches results server-side rather than trusting submitted records.
- Cron handler fails closed without a configured secret and compares accepted bearer values timing-safely.
- New pipeline/headline SQL enables RLS and revokes anon/authenticated table access; paid-operation functions revoke public/anon/authenticated execution and pin search_path. Admission serializes through an advisory transaction lock and verifies run/workspace ownership.

No confirmed cross-workspace or webhook-authentication bypass was found in these inspected paths. This is source-review evidence, not a hosted permission probe or proof that every application endpoint is safe.

## Remaining limits / operational follow-up

- Existing pre-fix Oxylabs bulk submissions with lost IDs or charges cannot be reconstructed by this correction. Reconcile those vendor purchases before treating historical spend totals as final. Compatibility preserves their journal records and does not re-purchase an uncertain bulk operation.
- Unknown vendor outcomes intentionally retain budget holds and need operator reconciliation. This can pause work until reconciled; automatic repeated purchasing is avoided.
- Hosted migration replay, production RLS, actual vendor response latency, vendor billing reconciliation, secret rotation, deployment settings, and customer rollout were not verified by this sub-review.
- Dependency audit and the full build/test gate are owned by the coordinating audit. This report alone is not a production approval.
