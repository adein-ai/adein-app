# Recommendation Engine

**The keystone.** Deterministic detectors → an Opportunity Store (dedup, impact, rank) →
scorecards with weekly caps. **$0 running cost — no LLM anywhere in the scoring path.**

That last point matters: every recommendation is explainable and reproducible, because nothing
was generated. The only LLM in this area is the optional [[Brief Generator]].

## Impact and ranking (locked)

```
impact  = affected_queries(count) × competitor_dominance × visibility_gap × 100   (clamp 100)
ranking = impact × confidence multiplier (1.0 / 0.7 / 0.4)
```

The breakdown is stored per row, so **every score can be explained on screen**. No rec-type
hierarchy — a schema fix and a content gap compete on the same scale.

> Fixed bug worth remembering: the original impact formula had no normalization, so "most
> prompts wins" always dominated. A 0–1 `query_factor` was added.

## Detectors → rec types

| Detector | Produces |
|---|---|
| Citation gap | `content_gap` |
| Competitor prompts | `competitor_prompt_mining` |
| Untracked brands | `prompt_recommendation` |
| Matrix weak cell (<50 and <0.7 × best) | `per_llm` |
| Weak topic | `content_gap` (topic) |
| W/W ≥30% drop | `freshness_decay` |
| GEO schema issue | `schema_fix` |
| GEO structure / authority / entity (cited) | `onpage_rewrite` |
| Cannibal pairs | `cannibalization_fix` |
| Citation win by source class | `citation_win` |
| Prompt winback (covered-set dedupe) | `prompt_winback` |

Plus `offsite_action` and a KNOWLEDGE_ASSETS menu (3 shipped + 15 roadmap, extensible).

## Lifecycle

Dedup per gap type; re-detection **refreshes in place** and keeps `previous_impact`;
30-day auto-archive. Statuses include an explicit "In Progress". **Blocked-By is shown, not
hidden** — a deliberate conflict rule.

## Quota

Weekly scorecard opens: Standard 3 / Pro 10, Monday-UTC reset, counted via `viewed_counted`.
**Critical override:** impact ≥ 80 opens free. Enforcement is **server-side with payload
redaction** — an early version enforced only in the client, and the adversarial pass caught
that a redacted card could be unlocked by calling the API directly. Both holes closed.

## The panel

Executive summary · Opportunity Score (average of top-10 rank scores, hidden below 5 active) ·
Quick Wins (≤5) · filters/search/sort · displayPriority, ROI stars, expected gain, difficulty,
owner, confidence sources, whyThisExists, expectedOutcome · **This Week's Plan** hero cards ·
**Impact × Effort quadrant** · brief lead-first skim · **Proof section with ship-marker
sparklines** · Authority filter · hook-number verdict (+X pts over unique prompts, tooltip-
documented, honest zero fallback) and a measured track-record pill.

## Verification

All detectors fixture-verified against hand-computed spec values (competitor-win expected 100
got 100; schema 75 = High 65 + cited 10; freshness 40). Display metadata and Monday-UTC week
start verified. Two adversarial rounds: round 1 found 8 confirmed → fixed; round 2 all VERIFIED
plus 3 residuals → fixed.

## Code paths

`lib/opportunities/{rec-types,detectors,store,refresh}.ts` · `lib/workspace-data.ts`
(shared loader, also used by competitors and sources) ·
`/api/workspace/opportunities{,/refresh,/status}` · `OpportunitiesPanel.tsx`

## Screenshots

![[chunk_opportunities.png]]
![[mocks-rec-page-mature.png]]
![[mocks-rec-card-states.png]]
![[mocks-rec-day0-options.png]]
![[reccore_pipeline.png]]

---
*Sources: `recommendations/README.md`, `RecEngineCore_DeepDive.docx`, `RecTypes_DeepDive.docx`, `docs/UI_Fixes.md`. Curated 2026-08-05.*

## Dashboard redesign, coded locally (2026-09-21)
Recommendations is rebuilt (`OpportunitiesPanel.tsx`, `rc-*` CSS): four KPI cards, Quick wins and Highest impact cards, a visibility-over-time block (single bar for 1 or 2 scans, line with ship markers from the 3rd), grouped list, detail drawer. Removed: quadrant, "+8.0 pts", opportunity score, fake proof sparkline, stars and emoji.
- Brand Kit is temporarily a collapsible inside the drawer's Brief section until Settings is designed.
- Open: locked rows are still redacted server-side (`redact()` in `lib/opportunities/store.ts`), so "everything open for the dry run" needs a non-presentation change; "Unlock with Pro" has no destination yet.
