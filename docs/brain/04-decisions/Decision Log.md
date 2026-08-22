# Decision Log

**The full log lives at `product-docs/docs/DECISION_LOG.md`** — 318 lines, every decision with
its rationale, organised as P-series (project), V-series (visibility), M-series (metrics),
LM/TV-series (matrix and topics), and FR-1…FR-13 (the cross-cutting changes after final review).

This note holds the decisions you'll actually need to recall, plus how to use the log.

## The FR series — read these first

The FR block came out of a 3-agent adversarial review on 2026-07-08 and **overrides earlier
decisions**. If an older document disagrees with an FR item, the FR item wins.

| # | Decision |
|---|---|
| **FR-1** | Two old master docs (`ClerAEO_V1_workflow.docx`, `Cleraeo Final stack.docx`) **retired** to `/docs/archive/` — they contradicted the deep-dives. The 11 deep-dives + the decision log are the sole source of truth. |
| **FR-2** | **V1 = 4 engines. Copilot dropped** (no API). V1.5 = 9 engines. Every "5 LLMs" reference should read "4 in V1". |
| **FR-3** | **Every tier holds ≥50–60% margin.** Old margin numbers were fiction — corrected in [[Cost Economics]]. |
| **FR-4** | 8 must-build cost optimizations — not optional. |
| **FR-5** | Attribution **demoted**, renamed "Visibility Trend Since You Shipped" → [[Tasks and Attribution]] |
| **FR-6** | Standard gets a **capped** recommender (3 opens/week, 3 rec types) → [[Pricing and Plans]] |
| **FR-7** | GA4 in V1; Shopify + Search Console V1.5. All optional, all free to us. |
| **FR-8** | Five formula bugs fixed (matrix single-cell, impact normalization, free-features query, freshness 14-day lag, schema/on-page dependency on audit) |
| **FR-9** | Product floor: billing, auth, domain verification — all now built ([[Launch Plan]]) |
| **FR-10** | Two decisions left open — see [[Open Questions]] |
| **FR-11** | Launch narrow to design partners → [[Launch Plan]] |
| **FR-12** | Narrow ICP is a **data** strategy; preserve structured samples forever → [[ICP and Positioning]] |
| **FR-13** | Honest timeline: narrow V1 = 6–8 weeks full-time |

## Marketing-site locks (2026-08-20)

| Decision | Rationale |
|---|---|
| cleraeoai.com = `cleraeo-lp-react`; `cleraeo-website` = backend only | One UI codebase in the new design; the audit API/leads/crawler files stay where they were built |
| Every route prerendered (SSG) | A GEO company's site must be readable without JS; client-rendered React would have hidden the articles from the very engines we sell into |
| Dark theme default | Founder call |
| Real vendor logos for engines | Founder call (nominative use, simple-icons, inlined for CSP) |
| Demo form off the homepage → `/demo` | Single homepage ask (the free scan); demo path stays one click away via the teal nav button |
| **Screenshot + explicit go before any push** | Founder rule; push = production deploy |

## Project-level locks (P-series)

ICP and positioning (P1–P2) → [[ICP and Positioning]] · pricing (P3–P8) → [[Pricing and Plans]] ·
stack (P9–P17) → [[System Architecture]] · multi-tenancy on every table (P18) ·
blank vertical templates at V1 (P19) · cost target (P20, superseded by FR-3).

## Metric locks

All V-series, M-series, LM-series and TV-series decisions are summarised where they're used:
[[Visibility Score]] (formula, sampling, confidence, position parsing, W/W thresholds,
matrix rules) and [[Competitor Analysis]] (SoV, name matching, tie sort).

## How to use the log

- **Before designing a feature** — check for related locked decisions.
- **When someone asks "why X?"** — the rationale column is the answer.
- **When revisiting** — mark the row `REVISITED [date] → new choice`. **Never delete.**
- **After each significant change** — add the new locked decisions to the file, and note it in
  [[Change History]].

## Decisions made after the log was last updated

The log's own header says it was last updated after the LLM Matrix + Topic deep-dive, so
everything from the section-rebuild era onward lives in `docs/UI_Fixes.md` instead. Notable ones
now captured in this vault:

- Cannibalization ships **verdicts only, no actions** — the operator acts alone ([[Cannibalization]])
- Per-page drill-down parked; written-interpretation paragraph rejected as redundant ([[GEO Audit]])
- Prompts are a **portfolio**, not a settings list; Swap Advisor ships free ([[Prompt Portfolio]])
- Pricing shown as "on request" on the public site ([[Marketing Site]])
- Team invites, per-seat billing and real integrations explicitly **not built** ([[Workspace Hub]])

> These should be folded back into `DECISION_LOG.md` so it stops drifting. Logged in [[Open Questions]].

---
*Curated 2026-08-05 from `product-docs/docs/DECISION_LOG.md` + `docs/UI_Fixes.md`.*
