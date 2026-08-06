# Brief Generator

Fills the "brief" slot on a [[Recommendation Engine]] scorecard: open a card, get a
Sonnet-written brief in the brand's own voice, built from the structured Brand Kit.
**~$0.009–0.02 per brief · ~$0.35–0.50/brand/month · hard cap $2/workspace/month.**

Note the sequencing decision: the Recommendation Engine shipped first with a visible
"Brief coming soon" slot and full deterministic detail behind every card, so this chunk
dropped in later with **zero rework**.

## Mechanics (locked)

- **Sonnet only.** **Lazy** — the first open generates, cached thereafter.
- 500-token cap (800 for `schema_fix`), with a truncation guard: if `stop_reason` is
  `max_tokens`, one uncapped retry.
- **Regenerate 1 per brief per week** (Monday UTC) — doesn't consume a weekly open.
- Double failure → **the weekly open is refunded** + manual retry offered.
- Cost cap checked from `llm_spend_events` **before every call**
  (`BRIEF_MONTHLY_COST_CAP`, default $2/workspace/month) → "Monthly AI budget reached".

## Prompt caching (verified live)

System prompt = `<boilerplate_v1>` (~2,090 stable tokens) + `<brand_kit>` (8 structured fields,
5,000-char cap) with `cache_control: ephemeral`. Rec-type framing goes in the **user** prompt so
the system block stays byte-stable.

Live test: call 1 `cache_creation = 2,179` → call 2 `cache_read = 2,179`. ✅

> The fixtures caught the exact failure the deep-dive predicted: the first boilerplate draft
> was **under the 2,048-token cache floor**, so caching would silently never engage. Expanded
> and re-verified. This is why the boilerplate must not be trimmed casually.

Caching is real here (long stable prefix) — unlike sampling, where it was removed from the cost
math entirely. See [[Cost Economics]].

## Brand Kit

8 structured fields with completeness % and validation warnings, seeded from the
[[Onboarding]] description, editable in [[Workspace Hub]]. Every brief shows a
"Generated using Brand Kit ✓ / Generic Voice" badge, a Prompt Context Summary, word count and
reading time, Copy → "Copied ✓", and full internal telemetry in `brief_meta` (tokens, cache
reads, cost, versions, validation).

## Quality bar (live-verified)

A real 312-word brief named the brand 7×, used its exact products and percentages, used the
kit's transparency angle, wrote *"state your strongest clinical proof point here"* instead of
inventing a claim, and used zero banned words. **Not inventing facts is the point** — it fits
the product's honesty principle.

## Code paths

`lib/llm/generate-text.ts` · `lib/briefs/{boilerplate,generator}.ts` ·
`/api/workspace/opportunities/brief` · `/api/workspace/brand-kit`

## Screenshots

![[chunk_brief_generator.png]]
![[briefgen_pipeline.png]]
![[briefgen_brandkit.png]]

---
*Sources: `brief-generator/README.md`, `BriefGenerator_DeepDive.docx`, `Brief_Generator_PRD_Update.docx`. Curated 2026-08-05.*
