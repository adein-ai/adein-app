# ClerAEO Dashboard UI — Decisions and Change Record

**Date:** 2026-09-14  
**Status:** Working branch only. Nothing in this record is a production deployment approval.

This is the canonical record for dashboard measurement, information architecture, and UI decisions
made during the visibility cleanup. Conversation mockups are concepts only, not live screenshots.

## Measurement decisions (locked)

- Customer-facing metric is **AI Visibility**, not Score: eligible answers mentioning the brand ÷ eligible analysed answers.
- Comparable surfaces use the same reporting cohort, numerator, denominator, and percentage.
- Branded/comparison prompts count in AI Visibility like every prompt (2026-09-29).
- Fresh Check is an unpublished diagnostic with its own timestamp and evidence; it cannot move the published headline.
- Missing, indeterminate, or unanalysed data is never rendered as a fabricated zero.
- Comparison uses the previous equal completed period.
- Engine filtering is scoped to Visibility and must not silently change Overview or Competitors figures.

## Implemented before this record

- Unified dashboard reporting through the shared visibility aggregator and added invariant coverage.
- Updated Overview, Visibility, Competitors, Insights, prompts, and task attribution to use mention-rate visibility.
- Separated branded answers into Brand Battle (since 2026-09-29 they also count in the headline).
- Added and applied the additive publication-cohort migration to production Supabase.
- Added preview-only V3 rollout configuration, fixed the preview dashboard loading failure, and added route-error logging.
- Previous gates passed: TypeScript, lint, 411 tests, Go API tests, and production build.

## Local UI changes currently on the working branch

These edits are uncommitted, unpushed, and undeployed:

- Removed the global engine dropdown from the top bar; engine selection is inside Visibility.
- Removed the duplicate Overview visibility sparkline; the full trend belongs in Visibility.
- Removed the technical empty-state lines about the engine roster and per-engine visibility.
- Removed branded query checks from Overview, but kept them in the Prompts section as the
  **Branded comparisons** card.
- Kept Brand Score removed. The section shows misses, recognised answers, and answer placement.
- Replaced the average-position tile with an **Answer placement** distribution: #1, #2, #3, and #4+.
- TypeScript, lint, and diff checks pass after these edits.
- Removed explanatory subtitles directly beneath client-facing page headings; removed formula and
  arithmetic explanations from the visible dashboard UI. Internal methodology remains in source/docs.

## Approved design direction, not yet built

### Visibility

- Use one prominent Visibility trend chart with an in-card `Trend by engine` filter.
- Use real per-engine historical series before drawing engine-specific trend lines; never derive a trend from one snapshot.
- Keep engine cards/bars below the trend. An engine selection opens a compact right-side evidence drawer, closed by default.

### Prompt performance

- Group prompts by topic first; do not render four tall engine bars for every prompt.
- A topic summary shows visibility, prompt count, strongest engine, and opportunity.
- Clicking a topic opens a dedicated **Topic Details** page, not a large modal. Preserve period, engine, and topic filters in the URL.
- Topic Details contains trend, engine comparison, search, filters, and paginated prompts. A smaller drawer can show one prompt or engine's evidence.

### Competitors

- Keep Branded comparisons in Prompts as supporting evidence, labelled as counting in AI
  Visibility like every prompt. Do not duplicate it in Competitors.
- Use a clear horizontal-bar leaderboard with exact values and a highlighted YOU row.
- Represent prominence as interpretable answer placement/average position in competitor context, not as a mysterious homepage score.

## Not approved for implementation

- No automatic production deployment from a mockup.
- No extra answer-count copy on every headline figure; this was explicitly rejected.
- No full-page takeover popup for topic prompt lists.
- No fabricated engine trend lines or dummy data in the live app.

## Deployment checklist

Before deployment, review the combined pages in dark/light themes, at 1440px and ultrawide widths,
including empty/cold-start states. Run TypeScript, lint, the full test suite, and production build.
Review the preview with the founder, commit approved changes, push only to `origin`, and deploy only
after explicit final approval.

**Current production:** unchanged.  
**Current preview:** earlier preview deployment; local UI edits are not in it.
