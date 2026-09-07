# Round 2 findings for the READ-MODEL / UI fixer (scan v3, diff since 8ac0b3c)

Line numbers are from the current tree.

**R2-U2 (medium) Overview "Presence by engine" mislabels Gemini as "AI Overview" and can never show the three collector-only engines.**
`app/components/dashboard/OverviewPanel.tsx:49-58,205,648`. ENGINE_META is a legacy five-key map: gemini carries label "AI Overview", and ai_overview / ai_mode have no entry, so Gemini's bar is captioned "AI Overview" and a Pro workspace whose only scored engines are AI Overviews and AI Mode gets "No engine data yet, run a scan." despite a measured headline.
Fix: build the list from ENGINE_IDS / ENGINE_LABELS with a per-id icon map (engineLogoId exists in ui-labels), and use v3 empty copy ("no analysed answers per engine yet").

**R2-U3 (medium) Opted-out collector engines are selectable in the platform filter and described as "not connected / never queried".**
`app/app/DashboardPageInner.tsx:453-461,681,708`. v3FilterRoster.entitledEngines drops only addon, coming_soon, not_configured, so a tile that is missing with reason collector_opt_out appears in the Topbar filter as "no answers yet"; selecting it hits the legacy branch ("is not connected, no scan has ever queried it", "is not wired up yet").
Fix: exclude tiles with a reason from entitledEngines in v3FilterRoster, or add a branch that prints tileReasonCopy(reason).

**R2-U4 (medium) Pending-state and branded chips fail AA in both themes.**
`app/dashboard.css:7076` .mn-chip-off is --ink-400 on --ink-100: 2.16:1 light, 2.32:1 dark; it now carries "brand hit: analysing" etc. (MentionsPanel.tsx:549-559). `dashboard.css:5425` .mn-chip-neutral (--ink-500 on --ink-100) is 4.12:1 light and carries the "branded prompt" tag.
Fix: .mn-chip-off { color: var(--ink-700) } (or --ink-500 on a lighter ground); .mn-chip-neutral { color: var(--ink-700) }. Verify both themes.

**R2-U5 (low) Methodology still promises "preview, API-based" everywhere.**
`MethodologyPanel.tsx:38-39`. After the U4 fix, on-demand rows for AI Overviews / AI Mode / Copilot are labelled "preview, consumer interface".
Fix: "labelled 'preview' plus the collection path that produced them (API-based, or consumer interface for engines with no API)".

**R2-U6 (low) Engine counts disagree between hero/overview and the Integrations verdict.**
`VisibilityHero.tsx:353`, `OverviewPanel.tsx:259` count tiles with sampleCount > 0; `IntegrationsPanel.tsx:103` counts status === "active" only. Fix: one helper (observedEngineCount in ui-labels) used in all three, or word Integrations as "collecting" only where it means active and add the observed count beside it.

**R2-U7 (low) S7 side effect: prompt drawer silently loses evidence for rows past the newest 60.**
`read-model.ts:560` evidenceExcerpt returns "" when answer_text is null; `PromptPerformanceCard.tsx:313-318` omits the evidence block with no hint. Fix: render "answer text not loaded for this view" when the row is ok and evidence is empty (carry a textLoaded flag on the row).

**R2-U8 (low) Legacy tier pills under AA on the v3 hero.**
`dashboard.css:3838-3839`: .vhero-tier.is-strong 3.74:1 light / 3.22:1 dark; .vhero-tier.is-mid 3.22:1 light. `dashboard.css:7036` .vhero-v3-cadence is --ink-400 (2.42:1). Fix: --accent-on-soft, --warn-on-soft, --ink-500. Check the legacy hero still looks right since the classes are shared.

**R2-U9 (low) Stale batch re-adopted from the previous workspace's payload (latent).**
`DashboardPageInner.tsx:361-370` adoption effect and `:373-383` slug-change reset. Fix: in the adoption effect, `if (data?.workspaceSlug && data.workspaceSlug !== workspaceSlug) return;`.

**R2-U10 (low) "collected from ChatGPT, Gemini, Perplexity" on a workspace with nothing stored.**
`DashboardPageInner.tsx:715`. Fix: "will be collected from ..." when v3.sampleCount === 0, or "monitored on ...".

**Test hygiene (low):** tsconfig excludes `**/*.test.ts`, so the `roster()` helper in read-model.test.ts omits the required `optedOutEngines` field. Add the field to the helper so the fixture matches the type.

**Handoff from the backend fixer (apply when the file exists):** `lib/visibility/v3/alerts.ts` will export a single tenant-key scrub constant; import it in `alerts-admin.ts` instead of the local list. Check `scratchpad/backend-handoff-r2.md` before finishing.
