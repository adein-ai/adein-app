# Round-two independent UI logic review

2026-09-09. Reviewed corrected `lib/scan-store.ts`, `lib/visibility/v3/dashboard-publication.ts`, `OverviewPanel.tsx`, `VisibilityHero.tsx`, and `FreshCheckPanel.tsx`, plus the engine-filter transformation and headline-series ordering they depend on.

Result: no additional confirmed defect in the reviewed corrections.

- `loadHeadlineSeries` returns ascending publication order after reversing its descending limited query. Deriving `currentPublished` from its final element aligns displayed score, sample denominator, period and predecessor with the same query result, eliminating the earlier two-query mismatch.
- The published comparison supplies directional claims; unconfirmed changes yield null rather than an up/down assertion. Existing small confirmed changes remain visible.
- Both headline components use the published sample/period when the publication owns the score, and the engine-specific sample when the engine filter owns it.
- Published movement labels now describe previous publication; live-window coverage/trend have an explicit live-window label.
- The fresh-check component explicitly says its score spans all engines and names an active engine filter when it does not apply.
- Two-decimal percentage-point formatting is retained for the overview movement chip.

Executed `node --import tsx --test lib/visibility/v3/ui-labels.test.ts`: **18 passed, 0 failed**. Relevant tests cover retained publication counts despite new live answers, filtered samples, unconfirmed movements and small confirmed direction.

This was an independent source/test re-review, not a new browser visual pass. Both-theme and viewport rendering evidence is owned by the UI review; no new screenshots or production checks were performed here.
