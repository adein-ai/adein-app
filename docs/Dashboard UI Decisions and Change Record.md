# ClerAEO Dashboard UI — Decisions and Change Record

**Date:** 2026-09-14  
**Status:** Working branch only. Nothing in this record is a production deployment approval.

This is the single working record for the dashboard measurement, information architecture, and
UI decisions made during the visibility cleanup. Mockups shown in conversation are concepts only;
they are not screenshots of the live app and do not imply that the pictured UI has been built.

## Measurement decisions (locked)

- Customer-facing metric is **AI Visibility**, not Score. It is the mention rate: eligible answers
  that mention the brand divided by eligible analysed answers.
- Comparable surfaces use the same reporting cohort, numerator, denominator, and percentage.
- Branded/comparison prompts count in AI Visibility like every prompt (2026-09-29).
- Fresh Check is an unpublished diagnostic with its own timestamp and evidence. It must not move the
  published headline.
- Missing, indeterminate, or unanalysed data is never rendered as a fabricated zero.
- A comparison period is the previous equal completed period (weekly compares with weekly; monthly
  compares with monthly).
- Engine filtering is scoped to the Visibility analysis. It must not silently change Overview or
  Competitors figures.

## Implemented before this record

- Unified the dashboard reporting calculation through the shared visibility aggregator.
- Added invariant coverage for comparable surfaces.
- Updated Overview, Visibility, Competitors, Insights, prompts, and task attribution to use the
  mention-rate visibility model.
- Separated branded answers into Brand Battle (since 2026-09-29 they also count in the headline).
- Added the published-period/cohort database columns and applied the additive migration to the
  production Supabase database.
- Added V3 rollout configuration to the preview branch only; production remains on `main`.
- Fixed the preview dashboard loading failure caused by missing V3 rollout configuration.
- Added dashboard route-error logging.
- Gates previously passed: TypeScript, lint, 411 tests, Go API tests, and production build.

## Local UI changes currently on the working branch

These are uncommitted local edits and have not been pushed or deployed:

- Removed the global engine dropdown from the top bar.
- Added the engine selector inside the Visibility section.
- Removed the duplicate Overview visibility sparkline; the full trend belongs in Visibility.
- Removed the technical empty-state lines about the engine roster and per-engine visibility number.
- Removed branded query checks from Overview, but kept them in the Prompts section as the
  **Branded comparisons** card.
- Kept Brand Score removed. The section shows misses, recognised answers, and answer placement.
- Replaced the average-position tile with a simple **Answer placement** distribution: #1, #2, #3,
  and #4+.
- TypeScript and diff checks pass after these edits.
- Removed explanatory subtitles directly beneath client-facing page headings; removed formula and
  arithmetic explanations from the visible dashboard UI. Internal methodology remains in source/docs.

## Approved design direction, not yet built

### Visibility

- Use one prominent Visibility trend chart.
- Place a `Trend by engine` filter inside the chart card: All engines, ChatGPT, Gemini, Perplexity,
  and Claude (additional engines only when entitled and backed by real data).
- Add real per-engine historical series before drawing engine-specific trend lines; do not derive a
  trend from one current snapshot.
- Keep engine cards/bars below the trend and allow an engine selection to open a compact right-side
  evidence drawer, closed by default.

### Prompt performance

- Do not render four tall engine bars for every prompt. That does not scale to 80 prompts.
- Group prompts by topic first. A topic summary shows visibility, prompt count, strongest engine,
  and opportunity.
- Clicking a topic opens a dedicated **Topic Details** page, not a large modal. Preserve period,
  engine, and topic filters in the URL.
- Topic Details contains the trend, engine comparison, search, filters, and paginated prompts.
- A smaller evidence drawer can open for one prompt or one engine from Topic Details.

### Competitors

- Keep Branded comparisons in Prompts as supporting evidence, labelled as counting in AI
  Visibility like every prompt. Do not duplicate it in Competitors.
- Use a clear horizontal-bar leaderboard with exact values and a highlighted YOU row.
- Represent prominence as interpretable answer placement/average position in the competitor context,
  not as a mysterious homepage score.

## Not approved for implementation

- No automatic production deployment from a mockup.
- No extra answer-count copy on every headline figure; the founder explicitly rejected that addition.
- No popup that takes over the full page for topic prompt lists.
- No fabricated engine trend lines or dummy data in the live app.

## Deployment checklist

Before deployment, review the combined pages in dark and light themes, at approximately 1440px and
ultrawide widths, including empty/cold-start states. Then run TypeScript, lint, the full test suite,
and the production build. Review the preview with the founder, commit the approved working-tree
changes, push only to `origin`, and deploy only after explicit final approval.

**Current production state:** unchanged.  
**Current preview state:** the earlier preview deployment; local UI edits above are not in it.
