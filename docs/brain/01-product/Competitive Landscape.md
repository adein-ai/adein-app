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
| **ClayHog** | €29 / €129 / €299 | Live since Jan 2026 (ex-GeoNudge), bootstrapped. Breadth: content creator + Storyblok publishing, crawler logs, domain authority, YouTube/Reddit, topic volume, MCP + API, multi-language, named agents (Hogbert/Globby/Sparky), unlimited seats, 7-day no-CC trial, strong /learn content engine | **No measurement step** — loop ends at "publish", never "did it work". **Claude gated to €299**. Reports + alerts still "coming soon". "No caps" is a credit meter that pauses tracking |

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

## On ClayHog specifically (added 2026-08-09)

The first competitor that is **both cheap and broad**, and the first whose entry tier makes our
Standard look thin on a spec sheet (their €29 claims uncapped prompts + unlimited seats; ours
is 20 prompts + 3 scorecard opens/week). They are ~7 months live with 31 shipped changelog
entries and a full GEO content engine (`/learn`, glossary, comparison posts, a "best GEO tools"
listicle ranking themselves #1, `llms.txt`, and "Ask AI about us" deep-links into all 5 engines).

They do **not** close the loop. Nothing on their site measures whether a shipped fix moved
visibility — 31 releases and no attribution. That is confirmation, not coincidence: measurement
is hard and unsexy, and it stays our moat.

Two exploitable gaps: their credit model makes spend unpredictable and *pauses tracking* when
exhausted; reports and alerts are still "coming soon" for them.

> ⚠️ **Retraction now FINAL (2026-08-09, founder screenshots):** the earlier "Claude costs €299
> on ClayHog and $29 on ours" claim is **false**. In-app pricing is one credit-slider plan
> (€29/10k → €129/45k → €299/100k) with **all 5 models including Claude at every price point**,
> plus Agency €599 (250k credits, client separation, Prospect Pens) and Enterprise. Their public
> 3-tier page is stale — that *mismatch* is quotable; the price claim is not. The real wedge:
> **€29 ≈ 33 prompts of tracking that pauses at zero credits, vs our flat price that never stops.**

### The master teardown (2026-08-09)

**`product-docs/docs/Competitive Intelligence/ClayHog/ClayHog_MASTER_Competitor_Teardown_2026-08-09.md`**
— full Peec-format teardown consolidating the site study, both in-app agent passes and 19 founder
screenshots. Contains the full steal list (Tiers A/B/C with effort + cost tags), ignore list,
pricing implications and the free-GEO-audit anatomy. Read that file before acting on anything in
this section; the UI/UX teardown file alongside it holds the measured design tokens.

**Confirmed from inside the product:**

- **No attribution.** DOM scan for before/after/impact/attribution/uplift → 0 hits. The loop ends
  at *publish*. Only passive period-vs-previous drift exists. Our moat holds.
- **Metric-first, not verdict-first.** Their dashboard opens with the word "Dashboard" and a wall
  of ring gauges — no sentence saying what is true. **Principle #1 stays ours.**
- **Light theme is their shipped default**; dark is described as hidden. Ours is dark-first.
- **`max-width: none`** — no reading-width cap. At 2472px their cards balloon to 704px each.
  Our ultrawide cap is a genuine advantage, now measured.
- **Charts use hardcoded hex, bypassing their own `--chart-1..5` tokens** — exactly what our
  standing rule #9 forbids. We are stricter than they are.
- **Region defaults to US**; the brand object has **no market/locale field** at all. For an Indian
  D2C brand every prompt ran as `region:"us"`.
- **Competitor detection ~40% precise** for India: missed Mamaearth, Plum, WOW, Foxtale, and listed
  *ingredients* as rival brands (Niacinamide→theordinary.com, Vitamin C→cerave.com).
- Visible rot: Domain Rank `—` on all 52 rows, Trend `—` on every brand, an empty Citation Trends
  chart, brand misspelt "Piligrim" on most screens, and a Brandbook placeholder still showing
  **"Riyad Bank / بنك الرياض"** left over from the GeoNudge era.

**Their genuine wins, worth stealing:** the thin-data callout (*"For this question you are
invisible. Build the content that puts you in the room."* — though its CTA is prose, not a button,
which is the improvement we make); the Content Opportunities → "Create →" gap-to-action bridge;
per-option visibility rings inside the prompt picker; and gating that paywalls article generation
while leaving the outline fully editable.

The one place they are genuinely ahead of us on strategy, not features: a **7-day no-CC trial**
against our hard paywall. See [[Open Questions]].

## On Menttion specifically

A former team member replicated the ClerAEO concept and shipped a copy assembled from
competitor UIs. No legal route was available (no access to our stack; access was revoked
immediately). Founder's position, recorded because it drives strategy: *focus on the product —
execution decides this.* The practical consequence is the parking-lot rule: protect focus,
don't chase their feature count.

---
*Sources: competitive-intelligence docs, `DECISION_LOG.md`, `docs/V2_Parking_Lot.md`,
session transcripts 2026-07-05 → 07-25. Curated 2026-08-05.*
