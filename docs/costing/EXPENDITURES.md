# ClerAEO — Feature Expenditures / Costing

One section per feature. Every build session adds rows to its feature's section and updates that
feature's subtotal AND the grand total at the bottom.

---

## Feature 1: Onboarding (signup → wizard → first scan → dashboard)

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-07-16 | 3-step AI wizard rebuild (Peec+Otterly best-of): quota system, 3 suggestion endpoints, persistence, wizard UI | 18–25 h | $0 (in-house) | ~$0.03–0.05 per onboarding (Haiku: profile + competitors; Sonnet: prompts) + first-scan cost (existing pipeline) |
| 2026-07-16 | Full-flow integration: kickoff-scan fix, dashboard polling, ?mode=signup | 3–4 h | $0 | none |
| 2026-07-16 | UX improvements: goal question, milestones, success summary, confidence badges, intent-grouped prompts, live scan progress, hero example, theme colors | 4–5 h | $0 | unchanged (confidence fields add negligible tokens) |

**Feature subtotal: 25–34 h build · $0 one-time · ~$0.03–0.05 per onboarding running**

---

## Feature 2: Competitor Analysis (SoV + Leaderboard + Gap Signal)

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-07-17 | Computation lib (SoV, leaderboard, W/W, gap signal, detected brands, name matching) + fixture verification | 3 h | $0 (in-house) | $0 — pure computation, no LLM calls |
| 2026-07-17 | 2 API routes (analysis GET, add-competitor POST) | 1.5 h | $0 | $0 |
| 2026-07-17 | Competitors page + nav + dashboard SoV column + position fix + View-all | 3.5 h | $0 | $0 |
| 2026-07-17 | Packaging (folder, README, PDF, costing) | 1 h | $0 | $0 |

**Feature subtotal: ~9 h build · $0 one-time · $0 running** (browser E2E pending the onboarding migration paste)

---

## Feature 3: Sources & Citations (Classification + Page Checks + Citation Gaps)

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-07-18 | Source-type classifier (rule-based, "Why?" tooltips) + fixture tests | 1.5 h | $0 (in-house) | $0 — deterministic rules |
| 2026-07-18 | Citation analysis lib (mix, health scores, PRD gap w/ retained values + ranking, executive insight) | 2.5 h | $0 | $0 — no LLM |
| 2026-07-18 | Page-check module + cache migration (reasons, alias rules, graceful degrade) | 2 h | $0 | ~free — max 8 HTTP fetches/page-load, 7-day cache |
| 2026-07-18 | API route + SourcesPanel + CitationsCard tags + nav unstub + CSS | 4 h | $0 | $0 |
| 2026-07-18 | Verification (fixtures 12/12 classifier, PRD semantics) + packaging | 1.5 h | $0 | $0 |

**Feature subtotal: ~11.5 h build · $0 one-time · $0 LLM running** (browser E2E deferred to end-of-chunks migration pass)

---

---

## Grand total (recalculate after every feature)

| | Build effort | One-time cost | Running cost |
|---|---|---|---|
| Onboarding | 25–34 h | $0 | ~$0.03–0.05 / onboarding |
| Competitor Analysis | ~9 h | $0 | $0 |
| Sources & Citations | ~11.5 h | $0 | $0 LLM (capped cached page fetches) |
| **TOTAL** | **45.5–54.5 h** | **$0** | **~$0.03–0.05 / onboarding** |

## Reference — per-brand running economics (from master spec)

| Tier | Revenue/mo | Cost/mo | Margin |
|---|---|---|---|
| Standard (1 brand) | $29 | $5.50 | 81% |
| Pro (1 brand) | $59 | $15 | 75% |
| Studio (5 brands) | $149 | $75 | 50% |
| Agency (10 brands) | $299 | $150 | 50% |
