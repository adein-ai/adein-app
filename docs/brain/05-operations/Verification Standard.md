# Verification Standard

**The standing rule.** This is the single most important operating practice in the project and
it is not negotiable per-task.

## The rule

> **Every section gets an adversarial logic agent AND an adver sarial UI agent** — both themes,
> edge cases, empty states → **fix all confirmed findings** → **round-2 re-verify** → only then
> is it done.
>
> **Final condition: zero bugs, zero errors.** `tsc` + unit tests + `next build` must pass.

## Why two agents, and why adversarial

The two agents look for different failure classes and reliably find different bugs. In this
project the logic/security agent has found bypasses and race conditions; the UI agent has found
contrast failures, focus traps and fabricated states. On the [[Workspace Hub]] pass they found
17 and 38 findings respectively — and **round 2 still surfaced 5 new defects** after all of
those were fixed. That is the argument for round 2: the first fix pass introduces its own bugs.

Agents must be told to **try to break it**, not to confirm it works. A verifier that sets out to
agree will agree.

## What "both themes, edge cases, empty states" means concretely

| Check | Why it earned its place |
|---|---|
| Dark **and** light | Two AA contrast failures shipped before this was mandatory |
| Empty / cold start | Restored audits fabricated zeros; "Needs attention" rendered empty |
| Single-item and single-character input | A one-character brand name was a silent dead end |
| Restored-from-DB state | Persisted ≠ restored; issues were saved but never read back |
| Concurrent writes | TOCTOU race on domain verification |
| Direct API call bypassing the UI | Redacted scorecards could be unlocked via the API |
| Fresh-database replay | A migration filename sorted before its own dependency |
| Ultrawide **and** ~1440px | Review happens on a 34" monitor |

## Verification evidence

Each feature note carries its own verification table with fixture counts and live-run results.
Fixture suites are real: 68/68 ([[Prompt Intelligence]]), 43/43 ([[Tasks and Attribution]]),
26/26 ([[Competitor Analysis]]), 20/20 ([[Billing and Entitlements]]).

**Screenshots are evidence, not decoration** — see [[Screenshots]].

## Honesty clauses

- If a round-2 agent dies mid-run, **complete its checklist manually and say so.** (This
  happened on 2026-08-03 and is recorded in [[Change History]].)
- If something couldn't be tested, say what and why. "Deferred to the 5-brand dry run" is an
  acceptable answer; silence is not.
- Never report a section done with known confirmed findings outstanding.

## Related rules from the same brief

- Free features: add without asking, list them in the final report.
  **Costly features: do not build** — list them with cost reasoning instead.
- **No dummy data in the live app, ever.** Mockups go to PNG in `docs/`.
- QuickTask buttons only where improvement is needed, never on green data.
- Push to `origin` only; never commit `.env.local`; never run destructive DB operations.

---
*Source: `docs/BUILD_BRIEF_2026-07-27.md` standing rules + memory `cleraeo-verification-rule`. Curated 2026-08-05.*
