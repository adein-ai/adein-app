# Tasks Workflow + "Visibility Trend Since You Shipped" ⭐

The differentiator chunk: a shipped scorecard becomes a task, and we honestly
measure how AI visibility moved afterwards — observed movement + confidence,
**never causal attribution**. Built per `Attribution_DeepDive.docx` (§13 demotion)
+ `Workflow_and_Visibility_Trend_PRD_Update.docx`.

## Files

- `migration/20260726120000_tasks_attribution.sql` — `tasks`, `attribution_snapshots`
  (partial unique index preserves invalidated un-ship history), `task_events` audit log.
  **9th migration in the apply-at-the-end pile.**
- `lib/store.ts` → `lib/tasks/store.ts` — dual-status state machine, ship-time freeze,
  event logging, lifecycle sweep (83/90/97-day).
- `lib/attribution.ts` → `lib/tasks/attribution.ts` — baseline capture, atomic cron claim,
  weighted pp trend, confidence ladder, overlap detection, recheck.
- `api/tasks.route.ts` → `/api/workspace/tasks` (GET list + summaries + derived fields;
  POST create/start/ship/unship/archive/update/recheck).
- `api/cron-collect-samples.route.ts` — cron now also runs `measureDueTasks()` + `sweepLifecycle()`.
- `ui/TasksPanel.tsx` — summaries, lifecycle, trend cards with locked copy.
- `ui/OpportunitiesPanel.tsx` — "Fixed" hook context + "View task & trend →" chip.
- Also edited: `lib/opportunities/store.ts` (Fixed → shipped task, best-effort),
  `lib/dashboard-ui.ts`/`DashboardPageInner.tsx` (tasks nav unstubbed), `app/dashboard.css`.
- `lib/fixture-suite.ts` — the 43-assertion verification fixture.

## Dual status model (the PRD's core decision)

- `task_status`: pending → in_progress → shipped → archived (execution)
- `measurement_status`: not_started → waiting_day_28 → early_signal_ready →
  measured | low_confidence | unmeasurable (measurement)

A shipped task **stays shipped** even when measurement is low-confidence or
unmeasurable. Scorecard **"Fixed" creates the task directly as shipped**:
scope frozen (`*_at_ship` columns), baseline captured immediately (7-day
rolling window — same math as the dashboard), day-28/60 due dates set once.
Notes/deadline changes extend retention only; they can never move measurement.

## Measurement rules (locked)

- Display in **percentage points**: Before / After / Change pp / Relative %.
- `|change| < 5 pp` → "No measurable change" (locked copy).
- Weighted delta = Σ(promptDelta × weight)/Σ(weight), weight = max(preVisibility, 5).
- ≥5 valid samples per prompt per window, else `unmeasurable` (baseline_missing /
  post_samples_missing). Completeness < 70% → `low_confidence`.
- Day-28 = interim **early signal, framed non-final**; day-60 = final.
- Overlap: another task ships same prompt before day 28 → superseded; between
  28–60 → partial_overlap + low confidence (locked copy shown).
- Un-ship (24 h window) **invalidates** snapshots — never deletes; events preserved.
- Manual "Recheck Trend": low-confidence only, 7-day cooldown, supplemental result.
- Cron safety: atomic claim (`measurement_locked_at/by`), technical failures retry
  max 3, missing data classifies without consuming attempts.

## Reason codes

baseline_missing · post_samples_missing · prompt_removed · plan_changed ·
platform_scope_changed · overlapping_task · technical_failure · tables_missing
(client-facing text goes in `attribution_note`).

## Locked client copy (verbatim in UI)

- Methodology: "This compares the 7-day visibility window before shipping with the
  7-day window ending 60 days after shipping. It shows movement over time, not
  proven causation."
- No change: "No measurable movement yet. Visibility changed by less than 5
  percentage points during the measurement window."
- Decline: "Visibility declined during this period. Model updates, competitor
  activity, changing source coverage and the shipped work may all influence the result."
- Context: "Affected prompts improved X points more than other tracked prompts
  during the same period." (never called attribution)

## Status / failures log (2026-07-19)

| Item | Status |
|---|---|
| Fixture suite (transition matrix, 24 h boundary 23:59/24:01, derived fields, due dates, weighted pp math, threshold edges, weight floor, snapshot math, summaries) | ✅ 43/43 passed |
| TypeScript | ✅ Clean (`npx tsc --noEmit`; pre-existing scoring.test.ts errors only) |
| Screenshot evidence | ✅ `docs/Feature Plans/screenshots/tasks-attribution.png` (all states + final & interim trend cards) |
| Honest-math note | The deep-dive's worked example (+11.3% relative) computes to **+4.2 pp** under the PRD's pp threshold → correctly shows "no measurable change" — the demotion working as designed |
| **Real-data E2E** (Fixed → task → day-28/60 cron) | ⏸ Joins the end-of-chunks migration pass (9 migrations pending) |
| Go API parity | ⚠️ Next.js only; Go port tracked separately |

## V1.5 parked

Cumulative lift dashboard · day-7/14/21 snapshots · GEO-audit auto-verification of
shipped work · email digests · confidence intervals · citation-rate metric ·
bulk actions · delegation.
