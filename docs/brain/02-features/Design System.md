# Design System (dark calm glass)

**Status:** built on branch `design/system-revamp`, local only, awaiting founder review (2026-11-20). Not pushed, not deployed.

**Source of truth:** `design-system/`, the approved Claude Design handoff: `tokens.css`, `components.css`, `reference/overview.dc.html`, plus the skills (copied to `.claude/skills/`).

## What is in the app

- `app/ds.css`: tokens and component styles copied 1:1 from the pack, scoped to `.ds-app` (the signed-in app only). Dark is the default; a light theme (same colour meanings) is one override block in `ds.css`, switched by the sun/moon button in every page header and remembered per browser.
- A **bridge layer** in the same file re-points the legacy tokens (`--ink-*`, `--rd-*`) and the shared `rd-*` building blocks (cards, tables, buttons, segmented controls, KPI tiles) onto the new system. Pages not rebuilt line by line still read as the same product.
- `app/components/ds/`: the shell (`shell.tsx`: sidebar Monitor / Improve / Measure, wallpaper, two-row page header, notifications, ⌘K palette), the primitives (`ui.tsx`), the charts (`charts.tsx`: line chart with the nearest-line hover pill, donut, quadrant), the data hooks (`data.ts`), and the pages (`pages/OverviewPage.tsx`, `pages/VisibilityPage.tsx`).

## Page status

| Page | State |
|---|---|
| Overview | Rebuilt to the reference |
| Visibility | Rebuilt on the system's parts |
| Competitors, Sources, Recommendations, Mentions, Prompts, Tasks, Site health, AI traffic | KPI-card row from the system on top; their lists, tables and controls keep their logic and wear the system skin |
| Settings, Profile | Forms inside the new shell and skin; no KPI row |

## Honest gaps (no fake data)

- **Visibility over time draws your line only.** The payload has no per-day competitor history, so competitor lines are not invented.
- **Share-of-voice "Change" shows a dash.** No previous-period share of voice is stored.
- **Average position, Share of voice and Owned citations KPIs have no delta**, for the same reason.
- **Date range is 7 / 30 / 90 days** (the app's real windows, not the mock's 28). v3 workspaces show their fixed reporting period.
- **The ⋯ menu holds only "Run a fresh check".** Export and custom date range don't exist yet.

## Local review

Demo data lives in `lib/dev-demo/` (never committed). Open `/app?demo=1` in `next dev`. Screenshots: `docs/screenshots/design-system-2026-11-20/`.
