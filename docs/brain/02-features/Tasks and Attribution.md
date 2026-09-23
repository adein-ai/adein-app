# Tasks and Attribution ⭐

The differentiator. A shipped scorecard becomes a task, and we measure how AI visibility moved
afterwards — **observed movement with confidence, never causal attribution.**

## The demotion (FR-5) — read this before writing any copy

Originally "Attribution Tracker". Renamed **"Visibility Trend Since You Shipped"**, window
widened 28 → 60–90 days, day-28 reframed as an interim *early signal*, and the whole feature
reframed as a **leading indicator, not a causal claim**.

Why it matters: attribution-as-proof was one of four claimed moats, and adversarial review
found the claim couldn't be honestly supported. Data collection was unchanged (it's cheap) —
only the language changed. **Do not market this as proof.** See [[Launch Plan]].

## Dual status model (the core design decision)

- `task_status`: pending → in_progress → shipped → archived (**execution**)
- `measurement_status`: not_started → waiting_day_28 → early_signal_ready →
  measured | low_confidence | unmeasurable (**measurement**)

A shipped task **stays shipped** even when measurement is low-confidence or unmeasurable.
Execution and measurement never contaminate each other.

Scorecard "Fixed" creates the task **directly as shipped**: scope frozen (`*_at_ship` columns),
baseline captured immediately (7-day rolling window — the same math as the dashboard),
day-28/60 due dates set once. Notes and deadline changes extend retention only; they can never
move measurement.

## Measurement rules (locked)

- Displayed in **percentage points**: Before / After / Change pp / Relative %.
- `|change| < 5 pp` → **"No measurable change"** (locked copy).
- Weighted delta = `Σ(promptDelta × weight) / Σ(weight)`, weight = `max(preVisibility, 5)`.
- ≥5 valid samples per prompt per window, else `unmeasurable`.
- Completeness < 70% → `low_confidence`.
- **Overlap:** another task ships the same prompt before day 28 → `superseded`; between
  28–60 → `partial_overlap` + low confidence.
- **Un-ship** (24h window) **invalidates** snapshots — never deletes. Events preserved.
- Manual "Recheck Trend": low-confidence only, 7-day cooldown, supplemental result.
- Cron safety: atomic claim (`measurement_locked_at/by`), technical failures retry max 3,
  missing data classifies without consuming attempts.

Reason codes: `baseline_missing` · `post_samples_missing` · `prompt_removed` · `plan_changed` ·
`platform_scope_changed` · `overlapping_task` · `technical_failure` · `tables_missing`.

## Locked client copy (verbatim in the UI — do not paraphrase)

- **Methodology:** "This compares the 7-day visibility window before shipping with the 7-day
  window ending 60 days after shipping. It shows movement over time, not proven causation."
- **No change:** "No measurable movement yet. Visibility changed by less than 5 percentage
  points during the measurement window."
- **Decline:** "Visibility declined during this period. Model updates, competitor activity,
  changing source coverage and the shipped work may all influence the result."
- **Context:** "Affected prompts improved X points more than other tracked prompts during the
  same period." — *never* called attribution.

## QuickTask

Tasks can also be created directly from evidence anywhere in the app: losing prompts, absent
answers, weak engines, domains-to-win, audit issues. Fixed-position popup, server-side dedupe
on an origin signature (open tasks only — a recurrence can be re-raised), origin chips in the
Tasks list, same lifecycle and day-28/60 measurement. Rule: **QuickTask buttons only appear
where improvement is needed, never on green data.**

## Verification

**43/43 fixtures passed** — transition matrix, 24h boundary (23:59 / 24:01), derived fields,
due dates, weighted pp math, threshold edges, weight floor, snapshot math, summaries.

The honest-math moment: the deep-dive's own worked example (+11.3% relative) computes to
**+4.2 pp**, which correctly displays as "no measurable change" — the demotion working exactly
as designed.

## Code paths

`lib/tasks/{store,attribution}.ts` · `/api/workspace/tasks` ·
`app/api/cron/collect-samples` (runs `measureDueTasks()` + `sweepLifecycle()`) · `TasksPanel.tsx`

## Screenshots

![[tasks-attribution.png]]
![[mocks-task-simple-options.png]]
![[attribution_task_lifecycle.png]]
![[attribution_timeline.png]]

---
*Sources: `tasks-attribution/README.md`, `Attribution_DeepDive.docx` §13, `Workflow_and_Visibility_Trend_PRD_Update.docx`. Curated 2026-08-05.*

## Dashboard redesign, coded locally (2026-09-21)
Tasks is rebuilt (`TasksPanel.tsx`, `tk-*` CSS): one segmented control (All, To do, Measuring, Results), two-line rows with a stage-aware right cell, a right-side drawer. The locked methodology, no-change and decline sentences are unchanged and verbatim; the biased average-lift claim is removed. Actions and API calls are unchanged.
- Note: the Results counts line comes from `measurementSummary` (includes archived), the tab counts exclude archived, so they can differ slightly.
