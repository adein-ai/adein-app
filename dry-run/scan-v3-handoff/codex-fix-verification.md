# Scan v3 — Codex fix verification, 2026-09-07

> This records the initial offline fix phase. Later real local-Supabase/vendor verification is in [the current report](../scan-v3-verification/REPORT.md).

Base: `scan-rebuilt` at `6b6d982`. Changes are local and uncommitted. No push, merge, deployment, live migration or paid scan was performed.

## Implemented corrections

- R5-L1: storage retries have their own counter; terminal completion checks missing prompt answers.
- R5-L2: paid answers can be analysed after profile/storage recovery; onboarding eligibility requires usable results, rather than a terminal status alone.
- R5-L3: storage closure records retained answer counts and schedules bounded recovery.
- R5-L4: dashboard and engine roster read failures return explicit 503 responses.
- R5-L5: missing brand profiles close with the correct reason and retain recoverable answers.
- C1: journal vendor submission results before updating the run; replay known results without another purchase. Disable automatic retry on non-idempotent submission POSTs.
- C2: workers stop assigning work after failure and wait for started siblings before releasing the run lock.
- C3: persist accounting alongside paid results; retry ledger export idempotently using unique operation keys, including vendor results for subsequently deleted prompts.
- C4: insert a batch atomically so a partial day cannot suppress scheduling.
- C5: disabled or unconfigured included engines remain in the coverage denominator.
- C6: reserve budget under a database advisory lock before paid work, including workspace/global fallback limits.
- S1: entitlement lookup failures deny paid access instead of granting it.

The unapplied migration now includes a service-role-only paid-operation journal and reservation/export functions. The production journal uses the same database client as the pipeline, including an explicitly supplied branch client.

## Evidence

- `npm test`: **269 passed, 0 failed**, including 15 added regression tests.
- TypeScript: no errors; production `npm run build`: passed. The first sandboxed build could not fetch Google Fonts; the network-enabled retry passed.
- Lint: **0 errors, 55 existing warnings**, unchanged from the review baseline.
- Local PostgreSQL-compatible PGlite: full v3 migration executed against a minimal baseline; reservation limits, durable results after ledger failure, idempotent export, monthly accounting, atomic rollback, RLS and function privileges passed. Reproduction: `node dry-run/scan-v3-handoff/verify-paid-operations.mjs <path-to-pglite-dist/index.js>`.
- Initial dependency audit found no known vulnerabilities; dependencies were not changed by these fixes. No additional agents were used.

The extra alert in the budget test is intentional: exhausted fallback budget produces a critical alert, and an unresolved vendor charge produces a separate reconciliation warning. The test asserts both.

## Remaining rollout gates and limits

This is local verification, not proof of bug-free software or rollout readiness. PGlite uses a minimal baseline and does not replace Supabase testing of the complete existing schema, platform roles, concurrent connections and hosted scheduling.

Next: use a Supabase branch for the specified two-account Standard runs, fake-vendor failure/concurrency scenarios and real-data UI checks. Measure vendor spend and block rollout on a discrepancy above 20 percent. Complete the remaining vault/cost reconciliation, external security review, setup, separately approved migration, three-day canary and brand reruns before global enablement.

Budget reservations are conservative admission limits, not a guarantee of vendor billing. Transport retries and vendor error responses can have unknown billable usage; adapter cost estimates must be reconciled against invoices. Unknown thrown submission outcomes retain their holds and require operator reconciliation rather than automatic replacement purchases. Exhausted recovery attempts also require operator attention. No claim of verified actual vendor spend is made here.

Real scan spend in this fix phase: **$0**. Codex credit usage and incremental hosting/storage costs were not measured. Additional journal storage and recovery analysis costs need measurement during the branch test.
