# Incident Runbook

For when something is actually broken. Bias: **stop the bleeding, preserve evidence, then fix.**

## First five minutes

1. **What is the user-visible symptom?** Site down · scans not running · payments failing ·
   wrong numbers on screen. These have different playbooks below.
2. **Preserve evidence before changing anything** — screenshot, copy the error, note the
   timestamp, pull the relevant Supabase log lines. A fix that destroys the evidence turns a
   one-hour incident into a recurring one.
3. **Stop affected automation** if it could make things worse (the sampling cron, any scheduled
   audit run).
4. **Do not run destructive database operations.** No `delete`, no `drop`, no bulk `update`
   without explicit approval. Recovery is almost always additive.

## Triage by symptom

**App down / build broken**
Check the last deploy and the last commit. The fastest safe fix is usually reverting to the last
known-good commit on `origin/feature/design-8b`, not fixing forward under pressure.
Known live hazard: uncommitted marketing-site work currently breaks `next build`
([[Current Status]]).

**Scans not running / stale data**
Check the cron, then `visibility_sample_failures`, then per-engine failures. A single engine
failing silently is the historical failure mode — it drags `llmCoverage` and every downstream
number without erroring. See [[Visibility Score]].

**Wrong numbers on screen**
Do not patch the panel. Numbers come from the aggregator, and panels never recompute
([[System Architecture]]). Find it in `lib/visibility/*` or the shared workspace loader —
otherwise you fix one surface and leave the other three wrong.

**Payments / access wrong**
**Stripe is the source of truth.** Never hand-edit `entitlements` to "fix" a customer. Re-run
`syncStripeSubscription`, check `stripe_webhook_events` for a missed or out-of-order event, and
verify with `GET /api/workspace/billing?diagnostics=1`. → [[Billing and Entitlements]]

**Suspected security incident**
Do not investigate quietly and alone. Preserve logs, rotate the affected credential (approval
required — it will break running jobs), and check whether the same class of bug exists
elsewhere; the [[Security Posture]] fixes were all systemic, not local.

## Recovery assets

- **Git** — every change is on a branch, `origin` is current, revert is always available.
- **Migrations** — 27 files in `supabase/migrations/`, replayable on a fresh database.
- **Supabase** — managed backups (verify the restore path monthly, per [[Maintenance Runbook]]).
- **Data that cannot be recreated:** `visibility_samples` and the scan history. Time series
  cannot be backfilled — treat that data as irreplaceable. This is also why competitor movement
  charts are the first V1.5 task ([[Deferred - V1.5 and V2]]).

## After the incident

Write it down: what broke, the root cause, the fix, and what would have caught it earlier.
Add it to [[Change History]], add any new check to [[Maintenance Runbook]], and add the residual
risk to [[Risks]]. An incident that produces no new check will happen again.

---
*Created 2026-08-05. No production incidents recorded yet — the product is pre-launch.*
