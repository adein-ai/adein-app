# Prompt Portfolio

The Tracked tab of the Prompts section. **Reframe: prompts are a portfolio of 20 slots, not a
settings list.** Every slot should be earning its place.

## Grading (A–D)

| Grade | Rule |
|---|---|
| **A** | mentioned on every scanned engine, avg rank ≤ 3 |
| **B** | mentioned on most engines, or avg rank ≤ 5 |
| **C** | weak, or absent in the latest scan |
| **D** | 0 mentions across all of the last 3 scans (dead weight) |

Cold start (<3 scans): no D grade, no Swap Advisor. The exact rule is in each capsule's tooltip.

## Swap Advisor ⭐ (the deal-breaker feature — free, nobody else has it)

Pairs a dead-weight prompt (grade D) with the top pending candidate from
[[Prompt Intelligence]] and offers a one-click swap. Atomic-ish: delete → add with a
compensating restore if the add fails, plus a same-text guard. Honest note about losing history.

**Why it matters competitively:** HubSpot suggests prompt *additions* from paid volume data.
We suggest *upgrades* from the user's own performance data, at zero cost. See
[[Competitive Landscape]].

## The rest of the panel

- **Verdict strip** — earning / weak / dead split, segmented bar, pills.
- **Engine chips** — real icons, connected engines only; absent renders outline/strikethrough.
- **Per-scan trend spark** — nulls render as gaps. **Never fake a trend.**
- **Journey on expand** — per-engine results, two-step Remove.
- **Quota footer** reframed: "Swap Advisor keeps every slot working."

## Code paths

`lib/prompt-portfolio.ts` · `/api/workspace/prompts/portfolio` · swap action on
`/api/workspace/prompts` · `swapWorkspacePrompt` · `app/components/dashboard/YourPromptsPanel.tsx`

## Verification

Adversarial rounds: logic agent 14 findings, UI agent 12 findings — all confirmed items fixed,
including a B-rule mismatch, spark-gap honesty, `ilike` wildcard escaping in `addWorkspacePrompt`,
compensation-error surfacing, swap-card staleness, `aria-controls`, absent-chip contrast,
responsive verdict/quota, ultrawide cap, hex → token migration, two-step Remove.
Round 2: **8/8 PASS, zero open defects.** `tsc` + tests + build green.

## Parked

True search-volume data behind suggestions (HubSpot-style licensed datasets) — costly,
see [[Deferred - V1.5 and V2]].

## Screenshot

![[mocks-prompts-portfolio.png]]

---
*Sources: `docs/UI_Fixes.md` (2026-07-28). Curated 2026-08-05.*
