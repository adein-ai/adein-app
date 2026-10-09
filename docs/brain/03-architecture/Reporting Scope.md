# Reporting Scope

One answer set per workspace that every visibility number is computed from, so the same formula
([[Visibility Score]]: mentioned answers ÷ analysed answers × 100) runs over the same answers on
every surface. Code: `lib/visibility/v3/reporting-scope.ts` (`loadReportingScope`). Built and
pushed 2026-09-14 on `fix/scan-based-visibility`; the matching production schema change is applied.
CONFIRMED against code and against Dot & Key production data (read-only) on 2026-09-14.

**Status: code and schema complete; preview deployment ready.** New publications store their exact
batch and answer cohort. Existing published rows have no reconstructable cohort, so they retain the
explicit recompute/mismatch warning described below.

## The rule

| Workspace | Scope | Rows |
|---|---|---|
| Dry-run (test): `entitlements.grant_reason` starts with `dry-run` | Newest **completed** scan (no run of the batch still open) | Every row of that batch, any run kind (scheduled, fresh check, onboarding) |
| Real customer, headline published | Current **published period** (`period_start` to `period_end` of the latest published headline) | Settled scheduled batches in the period, read exactly as publication read them |
| Real customer, nothing published yet | Rolling plan window (28 days Standard, 14 Pro) ending now | Onboarding plus settled scheduled runs; fresh checks and open batches excluded |

Inside every scope: one collection method per engine (collector, then API, then API fallback);
every prompt type counts, blended 80 / 10 / 10; indeterminate or unanalysed answers are dropped; a
"no answer surface" row counts as analysed and not mentioned. Market is **not** a filter anywhere.
The comparison cohort is the previous completed scan, the previous published period, or the prior
window.

## Audit: what each surface counted (before 2026-09-14 → now)

| Surface | Before | Now |
|---|---|---|
| Overview headline | Real: published figure (published period, scheduled only). Dry-run: newest scan batch, even one still running | Unchanged for real customers. Dry-run: newest **completed** scan |
| Overview cards and leaderboard, Visibility page (chips, tiles, topics, matrix, prompt tables, citations, Brand Battle) | Rolling plan window ending now, **all run kinds** (fresh checks and onboarding included), method split over twice the window. Dry-run: newest batch | Reporting scope |
| Competitors page | Rolling **7 days** by default (7/30 toggle), all run kinds, loaded 14 days | Reporting scope only on v3 (toggle removed; legacy keeps 7d / 30d) |
| Insights | Rolling **30 days** (prompt ranking 7), all run kinds, trend against the 30 days before | Reporting scope, trend against the previous cohort; the card prints the scope label |
| Trend chart, fresh-check card, "last scan" time, engine run status | Live | Unchanged (live), by design: they describe time, not the figure |
| Overview date picker (7 / 30 / 90) | Widened the Overview cards only (to the larger of the pick and the plan window) | v3: removed; the control shows the fixed scope label. Legacy keeps it |

Engines everywhere: the workspace's entitled engines that produced analysed answers in scope.

## Verified on Dot & Key (2026-09-14, read-only)

Scope `latest_scan`, batch `ce313c47…` (scheduled, 2026-09-14, market IN, API method, Claude,
Perplexity and Gemini; ChatGPT failed on the expired Oxylabs trial). 6 analysed unbranded
answers, 2 mentioned. Overview headline 33.33 = Overview leaderboard 33.33 = Competitors page
33.33 = Insights 33.33. The Competitors page's old 7-day default read 35.71 from 168 answers.

## Known limits

- **Before a first publication:** all cards and the fallback headline use the same baseline:
  onboarding plus settled scheduled answers. A manual fresh check is never folded into it, and an
  open batch cannot move it.
- **Older published rows:** the cards recompute the period because those rows predate stored cohort
  IDs. They can differ if a scheduled batch was still running when the figure was published, or
  analyses were reprocessed afterwards. `loadReportingScope` compares counts, logs a server warning,
  exposes `v3.reportingScope.mismatch`, and prints the mismatch in the scope label. Publications
  written after the applied cohort migration pin the exact batch and answer IDs instead, so all comparable
  surfaces read the original published cohort.
- **Week-over-week** on the leaderboard reads live answers (last 7 days against the 7 before), not
  the cohort, because a single scan or a closed period has no week-over-week.
- **Dry-run "latest completed scan" follows whatever ran last.** The daily scheduled slice (Dot & Key:
  6 answers on 2026-09-14) replaces a 30-answer fresh check as the headline. Tied to the parked
  dry-run rules (full scan every run) and the open question of pausing the daily scan.
- Legacy (non-v3) workspaces are unchanged: rolling windows.

## Dot & Key follow-up (2026-10-08, read-only)

Dot & Key is paused and its grant is marked as an archived pilot. Its current real-customer scope
therefore remains the last published period (2026-08-16 through 2026-09-13), backed by a legacy
headline whose cohort IDs are null. The cards recompute four analysed primary samples in that
period, while the stored headline recorded two. Later on-demand and scheduled batches are excluded
by the published-period rule, and no newer headline was published. The production cohort columns
exist, so this is legacy-row behavior, not a missing migration.

Seven Gemini citations in that current scope are Google redirect wrappers. The Google API adapter
preserves those wrapper URLs; current Bright Data scopes do not contain them. Fixing API/fallback
ingestion should resolve or reject opaque wrappers rather than presenting them as destination URLs.
