# Current Status

## 2026-09-07 — Scan v3 verification update (local, not deployed)

`scan-rebuilt` at `6b6d982` plus local fixes: 272 automated tests pass, TypeScript and production build pass, production dependency audit reports zero known vulnerabilities. All 29 migrations apply on free local Supabase; all 10 database/security/recovery scenarios pass. Real four-engine IN/US tests are recorded in `dry-run/scan-v3-verification/`. Final UI screenshots, billing reconciliation and hosted configuration remain gates. Production migration is unapplied. See that folder's report for the latest live results.


*As of 2026-08-16. Update this note whenever the answer to "where are we?" changes.*

## Update 2026-09-04 (supersedes the lines below where they conflict)

**Update 2026-09-07 (supersedes 09-04 where they conflict):** the scan rebuild is BUILT on branch
`feature/scan-v3` (checkpoint `8ac0b3c`, not pushed, migration not applied). Round-1 adversarial
reviews are done and their findings are recorded unfixed in [[Scan v3 Review Round 1]]; the next
session runs the fix pass, round 2, the branch-DB stress test (ask first), then asks for the push go.
The legacy primed scan code no longer exists on that branch. Active branch on disk is
`feature/scan-v3`; `main` is still at `ced03c5` plus the vault commit `6856238` on
`codex/remove-legacy-marketing`. Detail in [[Visibility v3 Pipeline]].

Dry run 1 (Dot & Key, real customer path, local dev on the live DB) proved the flow end to end, then exposed a critical methodology defect: the scan primes the answer with the target brand, stores no raw answer and invents citations. All answer-derived numbers from the current pipeline are invalid. Redesign, cadence and pricing decisions are in [[Dry Run 1 and Scan Redesign]] and `dry-run/HANDOFF-scan-redesign.md`. Marketing surface removed from the product app (`ced03c5`); branch `main`. The 20-brand dry run is on hold until phases A and C of the redesign ship.

## One line

Pre-launch, mid-fix-batch. A live onboarding test (08-15) showed every self-serve signup
dead-ended at a silent 402 + paywall; a 63-file fix batch on `fix/batch-2026-08-15` is
**uncommitted and unfinished** — 2 of 10 confirmed HIGH findings fixed. Resume from
`HANDOFF-fix-batch.md` at repo root. Detail in [[Change History]] (2026-08-15/16 entry).

**Corrections to the 08-05 snapshot below:** `next build` is GREEN (the "broken until glossary
lands" claim was stale); the active branch before the fix batch was `feature/clayhog-exploits`,
not `feature/design-8b`; the working tree carries ~106 uncommitted marketing-site files that
predate the fix batch.

## Where the code is

| | |
|---|---|
| Repo | `Rusty29-Pipelined/cleraeo-final` (private) |
| Working copy | `/Users/tejsuniverse/Claude Code/ClerAEO/Codes/theAEO` |
| Active branch | `feature/design-8b` — head `4f3fa9f`, in sync with origin |
| Other branch | `feature/v1-chunks` — the earlier chunk work, merge target once approved |
| Remotes | `origin` (push here only) and `shubham` (**never push**) |
| Database | Supabase `ycgzmcqzgkpupfjjqfbz`, us-west-2, healthy. All **27 migrations applied**. |

**Uncommitted in the working tree:** the marketing-site work (glossary / compare / pricing
pages) plus dashboard and onboarding edits. A previous session noted this tree will fail
`next build` until the glossary module lands — verify before any release. See [[Marketing Site]].

## What is built and verified

All 14 subsystems in [[HOME]] are built, fixture-verified and adversarially reviewed to the
[[Verification Standard]]. Feature-level verification tables live in each feature note.

Recent completed passes: Prompts Portfolio + Swap Advisor · Site Health (3 rounds) ·
Cannibalization verdicts · [[Workspace Hub]] + security hardening · [[Onboarding]] redesign ·
goal routing + skip-ahead + public `/ai-readiness` · final fixes batch (live first-scan feed,
day-one banners, ultrawide cap, score-breakdown strip). Detail in [[Change History]].

## What is NOT done

| Item | Blocked on | Owner |
|---|---|---|
| **5-brand dry run** | Founder time; needs paid test scans | Tejanshu |
| **Live Stripe E2E** | ~15 min Stripe dashboard setup (products, prices, webhook) | Tejanshu |
| **Live GA4 E2E** | Google Cloud service account + `GA4_SERVICE_ACCOUNT_JSON` | Tejanshu |
| **Reddit source in discovery** | Free Reddit OAuth app (~2 min), else degrades gracefully | Tejanshu |
| **Google Ads volume anchor** | MCC account + developer token (days–weeks approval) | unassigned — see [[Open Questions]] |
| **Marketing site** | LIVE in the new design on cleraeoai.com (`cleraeo-lp-react`); old repo is backend only — see [[Marketing LP React Site]] | done |
| **End-to-end proof of live scan feed** | Deferred to the first dry-run scan | with the dry run |
| Spacing / density pass | Open UI item | — |

## Known-stale beliefs to ignore

- `product-docs/PROJECT_MEMORY.md` says clusters 2–6 are "NOT STARTED" and engineering
  "NOT STARTED". **Both are false** — everything is built. That file is a historical
  planning artifact.
- "3 migrations pending" (and every "apply-at-the-end pile" note in the feature READMEs) is
  **resolved** — all 27 are applied, verified live against Supabase on 2026-08-05.
- Feature READMEs reference Supabase project `szpramiskmycrjhawvzw`, which no longer exists.

Full list in [[Contradictions]].

## Next actions

1. ~~Finish and commit the marketing-site work~~ — done 2026-08-20; site rebuilt and live in the new design.
2. Stripe + GA4 setup (both are dashboard clicks, not code).
3. 5-brand dry run — the first real end-to-end proof.
4. Then: narrow launch per [[Launch Plan]].

---
*Verified against git, Supabase and the working tree on 2026-08-05.*
