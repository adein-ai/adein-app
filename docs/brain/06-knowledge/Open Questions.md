# Open Questions

Decisions that are genuinely not made. Move an item to [[Decision Log]] when it's answered —
don't leave it here as a ghost.

## Blocking or near-blocking

| # | Question | Context |
|---|---|---|
| 1 | **4 engines or 5?** Copilot is dropped by FR-2 but present in the UI and in marketing copy. | → [[Contradictions]] #1 |
| 2 | **Prompt quota: 15/30 or 20/40?** Code says 20/40; pricing docs say 15/30. Public pricing copy depends on this. | → [[Pricing and Plans]] |
| 3 | **Is the `auth-server.ts` JWT fallback fixed?** Flagged "fix before production", no record of a fix. | → [[Risks]] |
| 4 | **First five pilot customers** — who? Open since the planning era. | → [[Launch Plan]] |
| 5 | **Founder discount for the first five** — grandfather Pro at $29? | Never decided |

## Product

| # | Question | Context |
|---|---|---|
| 6 | **Google Ads MCC account: who owns it, and when does it start?** Flagged in FR-10 as a critical-path external dependency with **no owner**. Approval takes days–weeks, so it must start well before the volume anchor is wanted. | → [[Prompt Intelligence]] |
| 7 | **Prompt surface count** — how many discovery candidates to show. FR-10 says decide with the engineer. | → [[Prompt Intelligence]] |
| 8 | **Replacement for "See, fix and improve"** — rejected as not catchy, no replacement chosen. | → [[Marketing Site]] |
| 9 | **Studio and Agency tiers** are "Contact us" with no self-serve path. Intentional for launch — but for how long? | → [[Pricing and Plans]] |

## Engineering

| # | Question | Context |
|---|---|---|
| 10 | **Port or delete `services/api`?** | → [[Contradictions]] #7 |
| 11 | **Merge `feature/v1-chunks` into `main`?** Both branches exist on origin; `main` is far behind. What is the release branch strategy? | → [[Current Status]] |
| 12 | **Commit author email** — commits use `shuklatejanshu@gmail.com`; the founder raised `iamtejanshu@gmail.com`. Cosmetic, but decide once. | — |

## Knowledge hygiene

| # | Question | Context |
|---|---|---|
| 13 | Should `DECISION_LOG.md` be back-filled with post-July decisions, or does this vault become the decision home? | → [[Decision Log]] |
| 14 | Archive `PROJECT_MEMORY.md`? It actively misleads if read as current. | → [[Contradictions]] #8 |

---
*Compiled 2026-08-05.*
