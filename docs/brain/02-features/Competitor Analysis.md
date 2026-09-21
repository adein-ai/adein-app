# Competitor Analysis

Share of Voice, full brand leaderboard, head-to-head and the competitor-gap signal.
**$0 running cost** — pure computation over existing `visibility_samples`.

## Metric definitions (locked)

- **Share of Voice** = entity mentions ÷ (brand + all tracked competitors' mentions).
  **One tracked entity appearing in one eligible answer counts as exactly one mention** —
  repetition never inflates SoV, and unknown brands never enter the denominator.
- **Avg Position** — mentions-only mean, by order of first mention (for a competitor, its
  index in the answer's list).
- **W/W on SoV** — "—" unless ≥14 distinct data days, previous > 0, and |change| ≥ 5%.
- **Name matching** — case-insensitive, punctuation and legal suffixes stripped, leading-word
  match ("Plum" ↔ "Plum Goodness"). Alias-aware: "ClerAEO" / "Cler AEO" / "cler-aeo" resolve
  to one canonical entity via `lib/visibility/strings.ts`.
- **Detected brands** need ≥2 mentions to surface (LLM-noise filter).
- Deterministic tie sort: SoV desc → mentions desc → brand name asc.

`sovPct` is exported and reused by the dashboard builder — **one formula, two surfaces**.

## What the section shows

- **Verdict strip** — "#N of tracked · SoV · biggest-threat chip", or an all-clear.
- **Leaderboard** — rank / brand (+ YOU badge) / mentions / avg position / SoV / visibility /
  W-W, with a 7d/30d toggle. Cold-start competitors sit unranked with "Collecting data…".
- **Detected brands** — Otterly-style "+N more detected brands" collapsed toggle with
  one-click "Add as competitor".
- **Prompts They Win** — per competitor, prompts where they appear and you never do in the
  window, with rival rank vs yours per engine.
- **Head-to-head** — scoreline, avg position, tone, SoV, engine duel bars, why-they-win.
- **Citation share** — you vs competitor domains vs other.

The dashboard's Industry Ranking card gained a real SoV column and a real Avg Position
(previously hardcoded to 0).

## Code paths

`lib/competitor-analysis.ts` · `lib/visibility/strings.ts` · `/api/workspace/competitors-analysis` ·
`/api/workspace/competitors` · `CompetitorsPanel.tsx` · `IndustryRankingCard.tsx` ·
`CompetitorBattleground.tsx` · `CompetitorRadarCard.tsx`

## Verification

26/26 fixture assertions across a 9-case PRD matrix: formula verified · sum ≈100% (no forced
total; 99.9/100.1 allowed) · alias matching · duplicate protection · window filtering ·
platform eligibility · API contract (`sov: null` on cold start, never `undefined`) · tie
ordering · UI verified.

**Known limitation:** competitor position and sentiment were originally N/A because the
pipeline only stored context for the tracked brand's rows. Fixed in B1 — the parser now
extracts per-competitor rank and tone into `scan_prompt_results.competitor_details`.
**Older scans stay N/A**; only scans run after that fix populate it.

## Parked to V1.5

Competitor movement charts + overtake alerts (needs daily snapshots — **history cannot be
backfilled**, so the snapshot table should be the first V1.5 task), competitor content
intelligence (crawl rival sites, link new pages to citation wins — the real "why they win"
moat), gap simulator. See [[Deferred - V1.5 and V2]].

## Screenshots

![[chunk_competitors.png]]
![[share-of-voice-verified.png]]
![[mocks-competitors-dummy.png]]
![[mocks-competitor-discovery.png]]

## Brand-sanity net (2026-08-10)

**`lib/brand-sanity.ts`** (+ tests): `isLikelyGenericTerm` — curated ingredient/category lexicon
plus conservative patterns ("Vitamin C", "SPF 50", "… Extract") — and `nameDomainCoherent`
(name-token vs domain check with acronym fallback). Applied in two places:

1. `suggestCompetitors` (onboarding) — generic names dropped; incoherent name↔domain pairs
   dropped below confidence 75. System prompt also hardened ("NEVER list ingredients…").
2. `deriveDetectedBrands` — a generic term can never become a detected-brand chip, so it can
   never pollute SoV-adjacent surfaces.

Why: ClayHog ships this exact bug (Niacinamide→theordinary.com as a "competitor", uncleaned
into their charts — teardown 2026-08-09). Deliberately conservative: false-generic hides a real
brand, which is worse than letting an odd name through.

---
*Sources: `competitor-analysis/README.md`, `C_Share_of_Voice_PRD_Update.docx`, `docs/UI_Fixes.md`. Curated 2026-08-05; sanity net added 2026-08-10.*

## Dashboard redesign, coded locally (2026-09-21)
Competitors is rebuilt (`CompetitorsPanel.tsx`, `CompetitorBattleground.tsx`, `cp-*` CSS): headline band, one continuous share-of-voice table, "Prompts you lose" accordion with Create task, tug-of-war head-to-head. Citation share is removed from this page.
- Not built: "See how this moved" and "up N places" (the payload has no previous-scan share of voice or rank); Visibility column dropped.
- Decision needed: Create task now dedupes per prompt (`competitors:they_win:<prompt>`), not per prompt, engine and rival.
