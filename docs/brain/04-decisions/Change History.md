# Change History

Newest first. The running detail lives in `docs/UI_Fixes.md`; this is the readable timeline.
**Add a dated entry here whenever substantial work lands** — see [[START-HERE]].

---

## 2026-08-05 — Knowledge vault created
This vault (`docs/brain/`) built from the repo, `product-docs/`, the external ClerAEO folders
and 32 Claude Code session transcripts. Verified all 27 migrations applied and both git remotes
reachable. Found and logged 9 [[Contradictions]].

## 2026-08-03 — Final fixes batch (commit `4f3fa9f`)
Live first-scan feed (transient `scan_live_events`, real answers replacing six fake stage
messages) · honest success screen · day-one baseline and stale-data banners · optional verify
step · ultrawide cap 1560px · **reason-everything**: score-breakdown strip fed by real headline
components, KPI formula tooltips, Day N/3 tooltips.
Adversarial: 7 confirmed findings, all fixed — including **HIGH** goal routing sending every
user away from the only tab that rendered the live feed. Round-2 agent died mid-run (API error);
its checklist was completed manually. → [[Onboarding]], [[Visibility Score]]

## 2026-08-02 — Onboarding upgrades (commit `027ab7c`)
Goal routing · skip-ahead fast lanes · public `/ai-readiness` lead magnet (no auth, zero LLM,
rate-limited) · **`safeFetch` rewritten with IP pinning** closing the DNS-rebinding TOCTOU for
every consumer, plus 3MB body caps and drip-feed timeouts. → [[Security Posture]], [[Marketing Site]]

## 2026-07-28 — Onboarding redesign
Same design system as the app (dark by default on shared tokens) · brand-mark orbit ring that
reports state · progressive, sticky disclosure · motion polish, all neutralised under
`prefers-reduced-motion`. 3 verification rounds; 10 + 21 findings then 9/9 PASS + 8 new.

## 2026-07-28 — Workspace hub rebuild
Brand identity + **alias editor** + domain-verification UI (the API existed with no UI
anywhere) · real team list · usage meters replacing static limits · honest integrations.
**Two HIGH security fixes** (domain-verification bypass, TOCTOU race) and a migration-ordering
bug caught in round 2. 17 + 38 findings → 8/8 PASS + 5 new. → [[Workspace Hub]]

## 2026-07-28 — Site Health, three rounds
Full treatment → restored-audit bug fix (issues never persisted; `geo_audits.issues` added with
null ≠ zero) → Searchable-style fix list grouping 127 findings into 12 rule-level fixes.
Plus cannibalization verdicts (verdict only, no actions, by decision). → [[GEO Audit]], [[Cannibalization]]

## 2026-07-28 — Prompt Portfolio + Swap Advisor
Prompts reframed as a 20-slot portfolio with A–D grades and the free Swap Advisor.
14 + 12 findings → round-2 8/8 PASS, zero open defects. → [[Prompt Portfolio]]

## 2026-07-27 (evening) — Recommendations / KSE
Detectors 9 and 10 (`citation_win`, `prompt_winback`) · This Week's Plan · Impact×Effort
quadrant · Proof section with ship-marker sparklines · **weekly-opens quota moved to
server-side enforcement with payload redaction**. → [[Recommendation Engine]]

## 2026-07-27 — Section pass (scheduled 06:10 IST run)
Sources · Opportunities · Tasks · Prompts · Site Health · Workspace, all to the section standard
(verdict strips, QuickTask, 8b widgets). Plus the **QuickTask system** and the Competitors,
Mentions and Traffic rebuilds. Two verification rounds each.

## 2026-07-26/27 — Design system v2 (Turn 8b) + backend fixes
Deployed the 8b visual system, tokenized ~110 legacy color literals, fixed the CSP-blocked
icon CDN. Backend: B1 competitor position/sentiment · B2 per-prompt score granularity ·
**B3 the headline/chip contradiction root cause** (llmCoverage counted all 5 roster platforms
while 2 were connected) · B4 daily KPI history. → [[Design System]]

## 2026-07-16 → 07-23 — The 10 build chunks
Onboarding (07-16) · Competitor Analysis (07-17) · Sources & Citations (07-18) ·
GEO Audit + Tasks/Attribution + Prompt Intelligence (07-19) · Recommendation Engine (07-20) ·
Brief Generator (07-21) · AI Insights + GA4 (07-22) · Billing + Entitlements (07-23).
Each: deep-dive doc → build → fixtures → adversarial review → README → costing entry.
~155–165 hours total. → [[Cost Economics]]

## 2026-07-08 — Final review (the FR series)
3-agent adversarial review of all 16 planning docs. Retired two contradictory master docs,
dropped Copilot from V1, corrected the fictional margins, demoted attribution, gave Standard a
capped recommender, and set the narrow-launch strategy. → [[Decision Log]]

## 2026-06-24 → 07-08 — Planning era
Competitive research (Profound, Otterly, Peec, Semrush, Goodie, Menttion, Searchable — most via
hands-on account access and screenshot sweeps), 11 cluster deep-dives, the 76-feature tracker,
the master engineering spec, and pricing/unit-economics work. → [[Competitive Landscape]]

---
*Sources: `docs/UI_Fixes.md`, git log, `docs/costing/EXPENDITURES.md`, session transcripts.*
