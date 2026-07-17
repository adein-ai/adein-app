# Competitor Analysis V1 — Complete Package

Share of Voice + full brand leaderboard + competitor-gap signal. **$0 LLM / $0 running cost** —
pure computation over existing `visibility_samples` (fallback: latest scan's `scan_prompt_results`).
No new migration. Copies for easy reading; live code is already wired at the paths below.

## Folder map (copy → live path)

| File here | Live path |
|---|---|
| `lib/competitor-analysis.ts` | `lib/competitor-analysis.ts` |
| `api/competitors-analysis.route.ts` | `app/api/workspace/competitors-analysis/route.ts` |
| `api/competitors.route.ts` | `app/api/workspace/competitors/route.ts` |
| `ui/CompetitorsPanel.tsx` | `app/components/dashboard/CompetitorsPanel.tsx` |
| `ui/IndustryRankingCard.tsx` | `app/components/dashboard/IndustryRankingCard.tsx` |

Other live files touched (small edits, not copied): `lib/types.ts` (`sov` on DashboardRankingRow),
`lib/visibility/dashboard-builder.ts` (SoV + fixed hardcoded competitor position 0),
`lib/scan-store.ts` (SoV in non-V2 rows), `lib/dashboard-ui.ts` + `lib/launchpad.ts`
(`competitors` nav id), `app/app/DashboardPageInner.tsx` (panel branch + View-all wiring),
`app/dashboard.css` (gap/detected/window-toggle styles).

## What it does

- **New "Competitors" sidebar page**: leaderboard (# / Brand + YOU badge / Mentions / Avg Position /
  Share of Voice / Visibility / W-W), 7d/30d toggle; cold-start competitors sit unranked with
  "Collecting data…"; Otterly-style "+N more detected brands" collapsed toggle with one-click
  "Add as competitor"; "Prompts competitors win" gap section (per competitor, prompts where they
  appear and you never do in the window, with topic + platforms + expand).
- **Dashboard Industry Ranking card**: gained SoV column, real Avg Position (was hardcoded 0),
  and a "View all →" link to the new page.

## Metric definitions (locked, per Metrics_DeepDive)
- SoV = entity mentions ÷ (brand + all tracked competitors' mentions), 1 mention per response.
- Avg Position = mentions-only mean, order of first mention (competitor = index in answer list).
- W/W (on SoV) = "—" unless ≥14 distinct data days, previous > 0, and |change| ≥ 5%.
- Name matching: case-insensitive, punctuation/legal-suffix stripped, leading-word match
  ("Plum" ↔ "Plum Goodness"). Detected brands need ≥2 mentions (LLM-noise filter).

## Status / failures log (2026-07-17)

| Item | Status |
|---|---|
| Computation library (SoV sums 100%, gap excludes brand-won prompts, cold-start unranked, W/W gating, detected-brand dedupe vs tracked) | ✅ Verified via fixture run |
| TypeScript | ✅ Clean (`npx tsc --noEmit`; pre-existing scoring.test.ts errors only) |
| API routes + panel + nav + dashboard edits | ✅ Built, compile clean |
| **Browser E2E on real data** | ⏸ BLOCKED — the onboarding-chunk Supabase migration (`supabase/migrations/20260716120000_workspace_plan.sql`) is **still not applied** (verified live: `workspaces.plan` missing). Until applied: onboarding save fails → no completed workspace → dashboard/Competitors page unreachable, and no scan samples accumulate. **Unblock: paste that SQL in the Supabase SQL editor (project szpramiskmycrjhawvzw), complete one onboarding, run one scan.** |
| Go API parity | ⚠️ New endpoints exist only in Next.js; Go port task tracks separately. |
