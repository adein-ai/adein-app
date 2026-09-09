# Final LLM branch: adversarial UI review

Reviewed 2026-09-09 against HEAD `87999c0`, changes relative to `scan-rebuilt`. Read-only source inspection; no vendor calls, production changes or application source edits.

## Confirmed findings

1. **P1 — Published headline uses an unpublished delta.** `lib/scan-store.ts:1331–1332` returns `rawDelta` and `formatScoreDelta(rawDelta)` after replacing the score with `currentPublished.visibility` at 1313–1314. `rawDelta` compares current live scheduled window rows against the prior window, whereas the published score describes a fixed prior publication. `VisibilityHero.tsx:122` and `OverviewPanel.tsx:307–313,345` render that delta and assert its direction beside the published number. A new partial batch or an update being verified can therefore change the displayed direction while the displayed score remains fixed; incomparable methodology/count periods bypass `publishedChange.confirmed`. Use the published change report for every published headline surface and expose exact unconfirmed differences only as qualified details.

2. **P2 — Sample explanation describes a different dataset than the published score.** `VisibilityHero.tsx:363–364` and `OverviewPanel.tsx:429` describe the headline as based on `sampleLineFor(v3)` over the current window. That helper (`lib/visibility/v3/ui-labels.ts:305–314`) uses current stored `v3.sampleCount`, populated by `input.samples.length` in `read-model.ts:758`, rather than the publication's analysed discovery count and frozen period. Additional incomplete/unanalysed observations, aging rows or changed date filters can make the claimed basis disagree with the actual published denominator; the Hero's newer “Why this figure” block then prints the different correct count. Published headline captions must use publication metadata; live coverage needs an explicit separate scope.

3. **P2 — Overview explains the obsolete formula.** `OverviewPanel.tsx:339` still has a tooltip stating `0.5 × mentions + 0.3 × rank + 0.2 × engine coverage`. The branch now supplies a mention-rate published score, so this is a factually wrong explanation on the primary Overview KPI. Use the v3 visibility definition conditionally and retain composite copy only for legacy payloads.

4. **P2 — Overview exposes unrounded binary arithmetic.** `OverviewPanel.tsx:304` interpolates `viewData.scoreDisplay` directly, while `computeVisibility` returns `(mentionedAnswers / analysedAnswers) * 100`. One mentioned answer of three renders `33.33333333333333%`; this violates the chosen two-decimal display and can overflow the KPI. Use the same null-safe two-decimal formatter as the Hero and metric card.

5. **P2 — Fresh check silently ignores active engine filter.** `OverviewPanel.tsx:662` passes unchanged `v3.latestFreshCheck` into `FreshCheckPanel`; `DashboardPageInner.tsx:680` adds only `engineFilter` metadata to the v3 payload. `FreshCheckPanel.tsx:16–33` prints all-engine aggregate values without disclosing that scope. The neighboring `MetricTrendCard` explicitly says its history is across every engine, but the fresh check does not. Selecting an engine with zero mentions can still show a positive latest-scan visibility from other engines. Label the scope explicitly or compute an engine-specific check.

## Reviewed edge behavior

- MetricTrendCard handles no publications and null values without fabricating zero, breaks paths on null values, and draws an isolated raw point.
- Separate visibility/prominence selection changes metric values and change calculations together.
- Mention evidence is rendered as React text, with explicit legacy evidence and unavailable-position labels.
- New CSS uses theme tokens and includes focus-visible styling for metric and detail controls.
- These source observations are not visual or end-to-end test passes.

## Required checks still outstanding

Dark/light rendering at approximately 1440px and ultrawide; real empty/partial/error states; filter interactions; authenticated persisted dashboard restore; keyboard/accessibility checks; post-fix round two. No browser visual checks were performed. Repository instructions require `.claude/launch.json` preview tooling (`theaeo-dev`) rather than a raw dev-server shell command; no compatible preview launch tool was exposed in this session. No unsupported launch was attempted.

Recommendation: **NO-GO on UI sign-off** until confirmed findings are fixed and the required visual and post-fix checks complete.


## Fix pass (2026-09-09)

All five source findings above were corrected in the working tree:

- `scan-store.ts` derives published directional UI state from `publishedChange`; first periods, verification and incomparable periods suppress arrows. Confirmed small changes retain their actual value.
- Shared `dashboard-publication.ts` binds Hero and Overview captions to frozen published counts and period; active engine filters retain their own sample caption. Hero movement labels now say “since previous publication”; current coverage and the Overview daily trend are explicitly labelled as live-window values.
- Overview v3 tooltip explains mention-rate arithmetic; legacy payloads retain their original formula explanation.
- Overview visibility and visibility delta use two decimals and percentage-point delta units.
- Latest-scan panel explicitly names its all-engine scope, including the selected engine it is not filtered to.

Regression verification: `node --import tsx --test lib/visibility/v3/ui-labels.test.ts`: **18 passed, 0 failed**, including two new publication alignment tests covering verification suppression, small confirmed changes, frozen counts/dates versus additional live rows, and engine filter captions. Initial TypeScript check after implementation passed. Focused ESLint could not finish during concurrent dependency replacement (`next/dist/compiled/babel-packages` missing); parent agent will rerun after installation. `git diff --check` passed. Full suite/build and independent post-fix review remain the parent audit's responsibility. No visual verification claimed.
