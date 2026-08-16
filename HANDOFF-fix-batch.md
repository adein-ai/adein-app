# Handoff — fix batch, 2026-08-15/16

Session hit usage limits mid-verification. This file is the resume point.
**Delete this file once the batch is merged.**

## UPDATE 2026-08-16 (second session) — ALL 10 HIGH + 6 MEDIUM FIXED, gates green

tsc clean · 13/13 tests · build passes. Fixed this session (uncommitted):
- Quadrant: competitor visibility now from samples via aggregateVisibilityForEntity
  (same composite scale as brand, null when unmeasured — kills unit mismatch,
  top-5 truncation zeros, undetected-competitor zeros); caption uses distinct
  prompt count; competitor position strength reads ALL engine rows.
- run-now: freebie is a CLAIM (insert 'running' row + optimistic lock, released
  in finally, 10-min staleness); persistScanResult inserts 'running' → children →
  flips 'completed'; child failure flips row to 'failed' (PersistedScanFailureError
  prevents double failed rows in run-workspace-scan).
- vercel.json: daily cron for /api/cron/collect-samples; route now exports GET
  and accepts Vercel's CRON_SECRET alongside VISIBILITY_CRON_SECRET.
  ⚠ Founder: set CRON_SECRET in Vercel env (or reuse VISIBILITY_CRON_SECRET value).
- OverviewPanel: null per-engine score now drops the engine (matches VisibilityHero).
- New AA-safe --btn-primary-bg/-hover/-ink tokens (light 6.2/7.6:1, dark 6.7/7.7:1);
  .dash-btn-primary + auth .primary use them; #107a70 hardcode gone.
- computeScore: single-platform coverage denominator (fixes +10 phantom delta);
  matrix competitor cells scored with trackedPlatforms=[platform].
- Discovery manual run gated by requireEntitlement("run_collection").
- Kickoff: kickoffHint = permission to poll only; narration needs evidence
  (scanning or live events). Stage list opacity ramp → ink tokens.
- Root onboarding/ copy-folder excluded from tsconfig (deletion blocked by
  sandbox — founder: `git rm -r onboarding` and also delete orphaned
  app/components/dashboard/CompetitorRadarCard.tsx; quadrant table covers it).

Still open: round-2 re-verify, clean re-onboard test, destructive SQL (deferred),
vault corrections + costing docs, remaining pre-existing MEDIUMs (ink-400 body
text, ranking change:0, ranking row role=button, sidebar aria-hidden, legend chip
pin, discovery stale-lock reclaim, failed-run 429 message, 60s maxDuration, filter
refetch flash).

## Where things stand

Branch: `fix/batch-2026-08-15` (cut from `feature/clayhog-exploits`).
**Uncommitted.** 134 changed files — but ~106 of those were ALREADY dirty when the branch was
cut (the in-flight marketing-site work). The fix batch itself touched 63 files.

| Gate | State |
|---|---|
| `npx tsc --noEmit` | clean |
| `npm test` | 13/13 pass |
| `npm run build` | passes |
| Adversarial verify | COMPLETE: 71 raw → **29 confirmed / 42 refuted** |
| Fixing confirmed findings | **2 of 10 HIGH done**, 0 of 18 MEDIUM, 0 of 1 LOW |
| Round-2 re-verify | not started |
| Clean re-onboard test | not started |

**HIGH fixes already landed (2026-08-16, uncommitted):**
1. `lib/scan-store.ts` ~:929 — removed the `scoreVersion` filter from the dashboard's
   `loadVisibilitySamples` call (samples are raw observations; the bump orphaned all history).
   The `versionSnapshots` filter at ~:972 was deliberately KEPT — snapshots store computed
   scores, so version-filtering them is what prevents splicing two scales in the trend.
2. `lib/scan-store.ts` ~:1095 — brandPositionStrength now guards on
   `breakdown.positionQuality > 0` instead of `pct(breakdown.positionPoints, 30)`, which
   returned a fabricated 0 for a never-ranked brand.

**Remaining 8 HIGH (full details in the confirmed-findings file below):**
- Quadrant x-axis mixes brand composite vs competitor raw mention % (scan-store :670) —
  unify on one metric for both.
- Quadrant competitors read latest scan's truncated top-5 `top_competitors` (scan-store :918)
  — rebuild from samples like `buildRankingFromSamples`, null when unmeasured.
- Same root: undetected tracked competitors plot at 0% in Laggers (:922).
- Quadrant caption counts prompt×engine rows, not distinct prompts (:1105).
- "First scan free" is check-then-act, racy (run-now :60) — claim via scans row
  status='running' insert, not a count-then-run.
- Discovery queue has no consumer — vercel.json has NO crons array (runner.ts :83).
- OverviewPanel renders 0 for null per-engine score (:178) — em-dash like VisibilityHero.
- Auth primary button fails AA contrast in both themes (auth/styles.module.css :343).

Confirmed findings with evidence + fixes:
`/private/tmp/claude-501/-Users-tejsuniverse-Applications-Chrome-Apps-localized/6b891a4b-6ca0-4111-b60d-0998cfa9ef5c/tasks/wnhfo5p80.output`
(18 MEDIUM + 1 LOW also in there; ~10 MEDIUMs are batch regressions worth fixing in the same
pass — denominator mismatches in dashboard-builder :340/:255, discovery entitlement bypass,
persistScanResult marks 'completed' before children, kickoff evidence-gating, hardcoded
#107a70 hover. The rest are pre-existing and can wait.)

## Founder decisions locked this session

- **D1** First scan FREE (zero existing scans → skip `requireEntitlement`). No trial rows. No
  business-model change. Every later scan stays gated.
- **D2** Quadrant axes = Visibility × **Position Strength**, NOT sentiment. Sentiment is
  unusable: `parseSentiment` returns `"neutral"` for both "judged neutral" and "said nothing"
  (`lib/llm/analysis.ts:30`), it is folded to 100/50/0, `lib/workspace-data.ts:58` hardcodes it,
  and `visibility_samples.sentiment` is never written. Quadrants: Niche Players / Leaders /
  Laggers / Contenders.
- **D3** `SCORE_VERSION_V2` bumped. Phantom-row deletion **approved in principle but NOT RUN** —
  see below.
- **D4** Brand is exactly `ClerAEO`. Logo is the orbital mark everywhere.
- **D5** Goals expanded 5 → 7, adding `"Buyer Questions"` → Prompts and `"Citation Building"` →
  Sources. Deliberately NOT "AI Crawler Readiness" (lands on a domain-verification gate).
- **Reset scope** wipe `shuklatejanshu+pilot01` + `avvatar-protein` only. KEEP `minimalist`.

## NOT DONE — pick up here

1. **Finish refutation** of the 71 raw findings, then fix what survives.
2. **Three known issues, independent of verification:**
   - `CompetitorRadarCard.tsx` is orphaned — the quadrant replaced it at
     `DashboardPageInner.tsx:666`, so its detail table (the only place `"N/A"` was honest) is
     unreachable. Fold the table into `VisibilityQuadrant`.
   - Quadrant caption over-counts: fed `scoredPromptRows.length` from
     `buildQuadrantRows` (`lib/scan-store.ts:1105`), which is one row per platform × prompt.
     Says 40 when 20 prompts are tracked. Needs a DISTINCT count.
   - `onboarding/ui/state.ts` (repo root, dead code, nothing imports it) still lists 5 goals.
     Typechecked, so it will drift. Delete it or sync it.
3. **Destructive SQL — approved in principle, NOT executed.** Verified 24 rows, 8 scans, 3 per
   scan, all `prompt_count = 0`:
   ```sql
   delete from public.scan_platform_scores
   where platform in ('perplexity','gemini','copilot') and prompt_count = 0;
   ```
   Safe to defer — the code no longer writes new ones and the UI filters on `hasData`.
4. **Round-2 re-verify** to zero bugs per the standing rule.
5. **Clean re-onboard** — wipe pilot01, sign up fresh, walk onboarding with ZERO manual SQL.
   This is the actual proof the batch worked.
6. **Vault + costing** — `docs/costing/EXPENDITURES.md`, feature notes, dated entry in
   `04-decisions/Change History.md`, and the dry-run plan as a PDF in `docs/Feature Plans/`.

## Vault corrections found this session (not yet written back)

- `01-product/Current Status.md` says `next build` is broken and the branch is
  `feature/design-8b`. Both false — build was green before this batch, branch was
  `feature/clayhog-exploits`.
- `02-features/Onboarding.md:15` says step 3 is "save + first scan + dashboard".
  `onboarding/complete` never fired a scan; it is a separate client call that the paywall blocked.
- `02-features/Onboarding.md:33` says the live feed "replaced six fake stage messages". They were
  still there in `DashboardPageInner.tsx:347`, naming three engines that never run.

## The two agent push-backs worth preserving

Both were correct and prevented regressions:
- Dropping `answer_summary`/`evidence` from the fallback select would make `responseText` empty,
  so `isIndeterminateResponse` (`lib/visibility/parser.ts:30`) returns true for EVERY fallback
  sample. Not done, correctly.
- The "duplicate" competitors select in `app/api/workspace/sources/route.ts` is not a duplicate:
  `TrackedCompetitor` has no `website_url`, which is the entire input to `competitorFor(domain)`.
  Deleting it would silently kill competitor-owned source classification.
