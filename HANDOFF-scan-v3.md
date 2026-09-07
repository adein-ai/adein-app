# HANDOFF: scan v3 rebuild, branch `scan-rebuilt`

> Latest verification: [Codex test report](dry-run/scan-v3-verification/REPORT.md). Local migration and database tests passed; consult the report for live outcomes and unresolved rollout gates.

> **2026-09-07 Codex update:** local fixes on top of `6b6d982` pass 269 tests, TypeScript, production build and local SQL checks. Migration remains unapplied to Supabase. The original checkpoint/history below is preserved; current results and pending gates are in [Codex fix verification](dry-run/scan-v3-handoff/codex-fix-verification.md).

Pushed 2026-09-07 for external review. Base: `feature/scan-v3` at `49c0a10`, itself on the
pre-review checkpoint `8ac0b3c`. **The migration is NOT applied. Nothing has ever run against a
real database.** Read this file before reading the diff.

## What this branch is

The neutral two-stage scan that replaces the primed v2 scan. Stage 1 sends an engine only a neutral
system line plus market, language and the buyer prompt, and stores the raw answer before anything
brand-aware runs. Stage 2 is the only stage that knows brand, aliases, domains and competitors, and
it never rewrites the answer. Full design: `docs/brain/02-features/Visibility v3 Pipeline.md`.
Approved plan: `~/.claude/plans/so-based-ont-eh-foamy-meteor.md`.

## State

| | |
|---|---|
| Gates | `npx tsc --noEmit` clean, `npm test` 254 pass / 0 fail, `npm run build` green |
| Diff vs `8ac0b3c` | 64 files, about 3,400 insertions |
| Migration | `supabase/migrations/20260907120000_visibility_v3_pipeline.sql`, **unapplied** |
| Tests | All fake fetch and fake Supabase. No test spends money or touches the network. |
| Real execution | **None.** No part of this has run against Postgres or a live vendor. |

## Review history

Five adversarial rounds (logic, UI and honesty, security), each on the diff since `8ac0b3c`.
Full findings with file, line, scenario and fix are in `dry-run/scan-v3-handoff/`.

| Round | Findings | Status |
|---|---|---|
| 1 | 62 | fixed, recorded in `docs/brain/05-operations/Scan v3 Review Round 1.md` |
| 2 | 30 | fixed |
| 3 | 11 | fixed |
| 4 | 12 | fixed |
| 5 | 5 | **OPEN, not fixed** |

Security reached zero confirmed findings at round 3 and stayed there.

## OPEN, and the reason this branch went out for external review

`dry-run/scan-v3-handoff/round5-findings.md` holds five unfixed findings, two of them high, with
runnable reproductions in `dry-run/scan-v3-handoff/r5-probe.test.ts.txt` (rename to `.ts` and run
`npx tsx --test <path>` from the repo root; all four reproduce today).

- **R5-L1 (high)** The storage-fault retry and the normal requeue share one `attempt` counter, so a
  run can exhaust its retry budget on storage faults, skip the requeue, and close `completed` with
  prompts that were never asked. Silent.
- **R5-L2 (high)** Raw answers stored on a run that closes as `no_brand_profile` or `storage` can
  never be analysed, because nothing can reopen a closed run, and the read model excludes `ok` rows
  without an analysis. The customer pays, sees the answers in the live preview, then never again.
  The same rows also count as a delivered first scan, so the free onboarding retry is consumed.
- **R5-L3 (low)** The storage close writes no counts, so the run row and the live preview disagree.
- **R5-L4 (medium)** The roster now throws on a `brand_profiles` read error, which is right for the
  write paths but was also applied to two pure read paths, so a transient blip is an uncaught 500
  for the whole dashboard where it used to render.
- **R5-L5 (low)** `resumeRun` closes a missing-profile run as `expired`/`deadline` with no counts,
  inconsistent with the two completion paths.

Four of these five are consequences of round 4's own fixes. That pattern is why review stopped: the
run lifecycle has many exit states and four drivers (cron, webhook, background completion, user
click), and correcting one exit moves the inconsistency to another. Reviewing code that has never
executed cannot settle it. **The next useful step is running it, not another review round.**

## Also open, deliberately not fixed

`dry-run/scan-v3-handoff/vault-open-items.md` lists seven items: a stale `recommendations/` mirror
inside the typecheck, a topic-filter asymmetry needing a product decision, the Standard-only test
scope leaving four engines unproven, a legacy citations KPI that caps at eight domains and so
undercounts, workspace access failing open on an entitlements read error, and two legacy
accessibility items.

## What has not happened

Step 13 (stress test on a branch database), step 14 (vault update and costing), step 15 (external
security bundle). The founder scoped the stress test on 2026-09-07 to **Standard only**: two brands
on separate accounts, onboarding plus three or four rounds, with the failure paths (forced collector
failures, budget exhaustion, duplicate webhooks, concurrent Run Now) driven against the same branch
database with faked vendors at no cost.

## Locked constraints for anyone continuing

Grounded Claude is decided as built, batch on scheduled runs, about $0.027 batch and $0.045 direct
per answer (Decision Log, 2026-09-07 evening). Do not re-open it and do not propose a cheaper Claude
model. Plan shapes, prices and the $99 are not to be changed. No V1.5 or V2 work. Never render a
zero where data is missing. No em dashes. Secrets are names only, never values. Push to `origin`
only, never to `shubham`.
