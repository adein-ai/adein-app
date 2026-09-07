# Round 3 findings for the READ-MODEL / UI fixer (scan v3)

**R3-U1 (medium)** `lib/scan-store.ts:1152` + `read-model.ts:166-169, 884-894`. "answer text not loaded for this view" fires for genuinely empty answers: `discoveryRows` admits no_surface rows via isObservedRow, `loadAnswerTextForRows` only loads status === "ok", so every no_surface row gets textLoaded: false. Fix: `textLoaded: row.raw.status === "ok" ? answerTextLoaded(row) : true`, and carry `noSurface: row.raw.status === "no_surface"` on DashboardPromptAnalysisRow so PromptPerformanceCard.tsx:313-322 prints "no answer surface shown". Add a read-model test.

**R3-U2 (medium)** `lib/scan-store.ts:1126-1131`. Indeterminate analyses (parse_error, error, indeterminate: true) pass isObservedRow (only checks analysis !== null), then promptResultOf does `mentioned: Boolean(row.analysis?.brand_mentioned)` and computes a score. Prompt table and drawer render "Not mentioned" plus a number for a row the hero treats as no sample. Fix: gate discoveryRows with `!analysisIndeterminate(row.analysis)` for ok rows (export it from read-model), or carry pending: true and render "analysing". Add a test.

**R3-U3 (medium)** Opted-out collector-only engines still presented as collectable in three places:
- `IntegrationsPanel.tsx:155-171`: missing tile has showsData: true, so the "why" line prints tile.methodLabel ("consumer interface, IN"), no reason. Fix: print tileReasonCopy(tile.reason) in place of methodLabel when reason is set.
- `LLMMatrixCard.tsx:35-38` via entitledTiles (`ui-labels.ts:270-272`) excludes only addon/coming_soon, so the opted-out tile becomes a matrix column. Fix: entitledTiles also drops tiles with t.reason.
- `AlertsPanel.tsx:79-80`: `/api/workspace/engine-status` (route.ts:28-38) returns neither optedOutEngines nor missingReasons, so a Pro opt-out workspace sees "Not on your plan". Fix: engine-status returns optedOutEngines; AlertsPanel maps it to "Not collected, collector opt-out".

**R3-U4 (medium)** `DashboardPageInner.tsx:638-660` + `VisibilityHero.tsx:352-357`, `OverviewPanel.tsx:413`. Under a platform filter the headline becomes the per-engine score, but viewData.v3 passes through untouched, so the line beneath reads "based on 412 answers across 3 engines" under a ChatGPT-only number. Fix: when platformKey is set on v3, build the sample line from the engine tile (tile.sampleCount, 1 engine) and hide or relabel the coverage line.

**R3-U5 (low)** `dashboard.css:7094` .mv-cite-kind (--ink-500) on .mv-cite --ink-100: 4.12:1 light. Fix: --ink-700.

**R3-U6 (low)** `MentionsPanel.tsx:548-553` assigns mn-chip-rank (--accent on --accent-soft, css:5423) to "brand hit" and "position N": 3.74:1 light, 3.22:1 dark. Fix: color: var(--accent-on-soft). Also `.mn-chip-absent` and `.vhero-tier.is-low` (--neg on --neg-bg) dark computes 4.4997; nudge to a passing token if one exists (e.g. --neg-on-soft) else leave and note.

**R3-U7 (low)** `OverviewPanel.tsx:417, 685-691` prints a per-engine score with no sample count, and a dash delta meaning both "steady" and "no previous window" (dashboard-builder.ts:371-374 returns 0 when previous === undefined). Fix: append n from v3.roster tile sampleCount; carry hasPrevious and render "no prior window" instead of the dash. Do not touch dashboard-builder legacy semantics beyond adding hasPrevious.
