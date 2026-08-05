# Competitive Landscape

Each competitor was studied in depth — most through hands-on account access, screenshot
sweeps and multi-agent analysis. The source documents live in
`~/Cleraeo AI/Competitive Intelligence/` and `product-docs/docs/Competitive Intelligence/`
(see [[Source Register]]).

## The field

| Competitor | Price | What they have | What they lack |
|---|---|---|---|
| **Profound** | $2,500+ | Hourly refresh, licensed prompt-volume panels, enterprise workflows | Price puts it out of our ICP's reach entirely |
| **Otterly** | $29 starter / $99 Pro | Cheap entry, clean UI | **Weekly** refresh at starter; per-engine add-on pricing trap; weak recommendations |
| **Peec AI** | $89+ | Strong onboarding, polished visibility UI | Enterprise-leaning; less actionable |
| **Semrush AI Toolkit** | $99 + $130 base = $229 | 289M+ prompt database | Bolted onto an SEO suite; expensive |
| **Goodie AI** | $99–$299 | Has an attribution loop — **probabilistic**, not per-rec | Not deterministic per recommendation — the exact gap we beat |
| **Listable Labs** | $15–$400 | Broad tier ladder | — |
| **Menttion** | — | Predictive "citation probability", 3 menu items per capability with proprietary names (Helix, Why They Win) | Built by a former teammate who copied the ClerAEO concept and competitors' UI. No attribution loop. |
| **Searchable** | Enterprise | YC-built, strong fix-list UX (grouped by rule) | Enterprise level — we take reference, not parity |

## What we took from each

- **Peec + Otterly** → the [[Onboarding]] flow is a deliberate best-of both, rebuilt for SME/D2C.
- **Otterly** → the "+N more detected brands" pattern in [[Competitor Analysis]].
- **Searchable** → the Site Health fix list that groups 127 findings into 12 rule-level fixes
  ([[GEO Audit]]).
- **Menttion** → a warning, not a template: they split one capability across three menu items
  to *sound* broad. Our answer is depth that sounds like breadth — a naming pass parked to
  post-launch in [[Deferred - V1.5 and V2]].
- **HubSpot** → contrast for [[Prompt Portfolio]]'s Swap Advisor: they suggest additions from
  paid volume data; we suggest upgrades from the user's own performance data, for free.

## Where we actually win

1. **The full loop.** See → recommend → ship → measure. Goodie has probabilistic attribution;
   nobody has deterministic per-recommendation measurement. This is the retention moat.
2. **Daily refresh at $29.** Otterly's starter is weekly.
3. **Per-LLM specific recommendations** ("Copilot pulls from Bing" style), not generic advice.
4. **Published methodology.** We show the formula behind every number. No competitor does.
5. **Free Swap Advisor** — prompt-portfolio optimisation without licensed volume data.

## Where we don't compete

Prompt-volume datasets (Profound/Semrush license panels; our [[Prompt Intelligence]] is
explicitly *not* volume-anchored at V1), hourly refresh, enterprise workflow tooling,
and feature-count parity with sales-led sidebars — **explicitly rejected** in the parking lot.

## On Menttion specifically

A former team member replicated the ClerAEO concept and shipped a copy assembled from
competitor UIs. No legal route was available (no access to our stack; access was revoked
immediately). Founder's position, recorded because it drives strategy: *focus on the product —
execution decides this.* The practical consequence is the parking-lot rule: protect focus,
don't chase their feature count.

---
*Sources: competitive-intelligence docs, `DECISION_LOG.md`, `docs/V2_Parking_Lot.md`,
session transcripts 2026-07-05 → 07-25. Curated 2026-08-05.*
