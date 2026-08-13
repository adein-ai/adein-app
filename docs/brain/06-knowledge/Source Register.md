# Source Register

Every place ClerAEO knowledge lives. **Originals were never moved or modified** — this vault
curates from them.

## Inside the repo (versioned)

| Location | Contents | Status |
|---|---|---|
| `docs/brain/` | **This vault** | Curated, current |
| `docs/UI_Fixes.md` | 406-line running log of every change and decision since 2026-07-26 | **Live — keep appending** |
| `docs/costing/EXPENDITURES.md` | Per-feature build effort + running costs | **Live — standing rule** |
| `docs/ClerAEO_Design_System_v2.md` | Authoritative design spec (Turn 8b) | Live |
| `docs/V2_Parking_Lot.md` | Deferred features | Live |
| `docs/BUILD_BRIEF_2026-07-27.md`, `..._07-28_WORKSPACE.md` | Scheduled-run briefs + standing rules | Historical, rules still apply |
| `docs/visibility-v2-contract.md`, `visibility-v2-ops.md` | v2 sample pipeline contract + ops | Live |
| `docs/Feature Plans/` | `WEBSITE_CONTENT_AND_SEO_PLAN.md`, `LAUNCH_OUTREACH_AND_SEO_OPS.md` | Live |
| `docs/mocks-*.png` (20) | Approved design mocks | Evidence → [[Screenshots]] |
| `product-docs/docs/DECISION_LOG.md` | 318 lines, every locked decision + FR series | **Authoritative, but stale after the section-rebuild era** |
| `product-docs/PROJECT_MEMORY.md` | Original planning memory | ⚠️ **STALE** — says engineering not started |
| `product-docs/docs/*.docx` (18) | Per-cluster deep-dives + PRD updates | Authoritative for mechanics |
| `product-docs/docs/ClerAEO_V1_EngineeringSpec.pdf` | Master spec | Historical |
| `product-docs/docs/Feature Plans/screenshots/` (12) | Per-chunk verification screenshots | Evidence |
| `product-docs/assets/` (28) | Architecture + pipeline diagrams | Evidence |
| `product-docs/docs/Competitive Intelligence/` | Competitor teardowns. **Complete as of 2026-08-14**: ClayHog (master + UI/UX + both re-run prompts), Searchable (teardown, frame log, 47 app screenshots), HubSpot AEO, Peec AI, plus the `study/` set. The audit prompts are tracked deliberately — they are what makes a re-audit repeatable | → [[Competitive Landscape]] |
| `*/README.md` (10 feature folders) | Per-chunk build packages, mechanics, failure logs | Authoritative for mechanics |
| `supabase/migrations/` (27) | Full schema history | Live |
| `Feature_Tracker.xlsx`, `product-docs/Feature_Tracker.xlsx` | 76-feature engineering tracker | Historical |

## Outside the repo (NOT versioned — back these up)

| Location | Contents |
|---|---|
| `~/Cleraeo AI/` | Original PRDs, engineering spec PDFs, workflow docs, pitch decks, brand assets, logos, standalone dashboard HTML, `Competitive Intelligence/`, `ClerAEO LP React/` |
| `~/Claude Code/ClerAEO/` | Feature tracker, `docs/`, `content/`, `assets/`, `scripts/` (PDF/DOCX/diagram generators). *Its `docs/Competitive Intelligence/` was the only copy of the Searchable and HubSpot teardowns until 2026-08-14; those are now versioned in the repo. What remains here is `.docx` conversions of tracked markdown — duplicates, not unique loss* |
| `~/Desktop/cleraeo-immersive/` | Separate Next.js experiment |
| `~/.claude/projects/*/` | **32 Claude Code session transcripts** (~228MB) — the real decision history → [[Session History]] |
| `~/.claude/projects/-Users-tejsuniverse-Applications-Chrome-Apps-localized/memory/` | Claude's persistent memory: design-system state, verification rule, chunk progress, costing rule, feature-plans rule |

> ⚠️ **None of the outside-repo material is under version control.** A disk failure loses the
> original PRDs, the competitive intelligence and every session transcript. Logged in [[Risks]].

## Precedence when sources disagree

1. **The code and the live database** — always win on "what does it do".
2. **`DECISION_LOG.md` FR-series** — wins on "what did we decide", overriding earlier docs.
3. **Feature READMEs + deep-dive docs** — win on mechanics and locked formulas.
4. **`UI_Fixes.md`** — wins on anything after 2026-07-26.
5. **`PROJECT_MEMORY.md` and the two retired master docs** — historical only; do not trust
   for current state.

Conflicts found so far are listed in [[Contradictions]] rather than silently resolved.

---
*Inventory taken 2026-08-05.*
