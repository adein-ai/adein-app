# Visibility Score

The core metric. Everything else in the product is downstream of it.

## The formula (locked)

```
visibility = (mention_rate × 0.50) + (position_quality × 0.30) + (llm_coverage × 0.20)
```

- **mentionRate** — answers mentioning the brand ÷ all eligible answers × 100
- **positionQuality** — average of `100 / position` over mentioned answers
  (rank 1 = 100, rank 2 = 50, rank 3 = 33…) — **harmonic decay**, chosen to match
  click-through-rate research
- **llmCoverage** — engines with ≥1 mention ÷ **tracked** engines × 100

Weights 50/30/20 ("Option A — Balanced"), revisitable after three months of real data.
Computed over the selected window (7/30/90 days) across every eligible answer.

Per-engine chip scores are the same composite on that engine's slice. Because the headline
pools the whole window while chips reflect one engine, **the headline can legitimately sit
below every chip** — this confused us once and is documented, not a bug.

## Sampling

- 2 samples per (prompt × LLM × day), split 6am / 6pm UTC — but see [[Cost Economics]]:
  Standard drops to 1/day and Perplexity to 1/day as locked cost optimizations.
- 7-day rolling window default, 30-day toggle. Rolling means samples are reused across
  overlapping windows for free.
- New-prompt warm-up: 3 samples on days 1–2, then the normal rate.

## Honesty rules (locked)

| Situation | Display |
|---|---|
| Confidence | Low (<3 days), Medium (3–6), High (≥7 days) |
| W/W change | number only if \|change\| ≥ 5%, else "—" |
| Previous window = 0 | "—", never "+∞%" |
| Brand never mentioned | "—", never 0, for position |
| "I don't know" answers | excluded from the denominator, tracked separately as indeterminate |
| New competitor, first 3 days | "Collecting data…" badge, never 0% |
| Matrix cell, <50 samples | not shown as a number |

Brand detection is exact match + alias list. Aliases matter enormously: a missing alias
silently undercounts the score, which is why the alias editor is surfaced in [[Workspace Hub]].

## Score breakdown strip ("reason everything")

Under the visibility hero: `Why this score: 100 Mentioned ×0.5 · 94 Position ×0.3 ·
100 Engine coverage ×0.2 = 98.2`, fed by the **real** headline components and weight constants
(not the stale per-scan breakdown), with per-part tooltips showing the exact arithmetic.
Hidden under platform filters, because it explains only the composite.

Publishing our own weights openly is a deliberate trust differentiator — no competitor does it.

## Per-prompt score (different formula)

`computePromptScore`: mentioned base 45 + rank term (35/position; unknown rank 10) +
sentiment (positive 20 / neutral 10 / negative 0).
→ #1 positive = 100 · #1 neutral = 90 · #2 neutral = 73 · unranked = 65 · absent = 0.
Feeds the A–D grades in [[Prompt Portfolio]].

## Sentiment

Per-answer label (positive/neutral/negative) from the answer parser, stored on
`scan_prompt_results.sentiment`. When every answer is neutral — the norm for factual
list-style AI answers — the component is 0 and the UI says **"Neutral"**, not 0.

## Fixed bugs worth remembering

- **B3:** `llmCoverage` counted all 5 roster platforms while only 2 were connected
  (2/5 = 40% dragged 99.6 → 87.6). `getTrackedPlatforms()` now returns enabled platforms only.
- **LLM Matrix single-cell formula** was degenerate (capped at 84); re-normalised to 0.625/0.375.
- The `(±N%)` margin was removed from the headline — still computed for the confidence tier.

## Code paths

`lib/visibility/scoring.ts` · `lib/visibility/collector.ts` · `lib/visibility/dashboard-builder.ts` ·
`app/components/dashboard/VisibilityHero.tsx`, `VisibilityScoreCard.tsx`, `LLMMatrixCard.tsx`

## Diagrams

![[visibility_composition.png]]
![[visibility_position_decay.png]]
![[visibility_rolling_window.png]]
![[visibility_confidence_tree.png]]
![[mocks-breakdown-strip.png]]

---
*Sources: `DECISION_LOG.md` (V1–V15, M1–M19, LM1–LM10), `docs/UI_Fixes.md`, `lib/visibility/scoring.ts`. Curated 2026-08-05.*
