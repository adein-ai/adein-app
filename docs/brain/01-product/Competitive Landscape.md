# Competitive Landscape

Each competitor was studied in depth — most through hands-on account access, screenshot
sweeps and multi-agent analysis. The source documents are versioned in
`product-docs/docs/Competitive Intelligence/` (see [[Source Register]]).

> **What this note is for.** It is not a copy of the teardowns. A finding belongs here only if
> it is a **dated baseline to re-measure**, a **method** that makes the audit repeatable, or a
> **verdict** that changes what we build. Findings already shipped against are listed as
> *consumed* with a pointer to the feature note — the code is the truth, and re-reading the
> rationale here would only invite re-deriving a decision already made. Their transient defects
> are not recorded at all: real on the day, worthless as a baseline.
>
> Full detail stays in the teardown files, which are dated and never overwritten — the value is
> in the series. The audit **prompts** are versioned alongside them so any pass can be re-run.
> The ClayHog section below is the worked example of this shape.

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

### Source files (versioned 2026-08-14)

Under `product-docs/docs/Competitive Intelligence/ClayHog/`:

| File | What it holds |
|---|---|
| `ClayHog_MASTER_Competitor_Teardown_2026-08-09.md` | Full Peec-format teardown: steal list (Tiers A/B/C with effort + cost), ignore list, pricing implications, free-GEO-audit anatomy |
| `ClayHog_UIUX_Teardown_2026-08-09.md` | Measured design tokens, layout numbers |
| `PROMPT_ClayHog_Teardown.md` · `PROMPT_ClayHog_UIUX_Pass.md` | **The prompts that produced the above** — this is what makes the audit repeatable |

Read the master teardown before acting on anything in this section. The detail is deliberately
**not** duplicated here; this note carries only what a future re-audit needs.

### Consumed — shipped 2026-08-10, do not re-derive

Four findings were acted on and now live in code. The *why* sits with each feature; the code is
the truth.

| Their gap | What we shipped | Note |
|---|---|---|
| No market/locale field; every query defaults `region:"us"` | Market question in onboarding Step 1 → `brand_profiles.metadata.market` | [[Onboarding]] |
| Competitor detection ~40% precise for India; ingredients listed as brands | `lib/brand-sanity.ts` + tests | [[Competitor Analysis]] |
| Honest thin-data copy, but the CTA is prose with no click target | Invisible-prompt callout **with** a route to Recommendations | [[Prompt Portfolio]] |
| Unnarrated waits | `NarratedLoading.tsx` | [[Prompt Portfolio]] |

Declined: formula tooltips. Still pending: branded 404. Tier B/C items not yet built — gap→create
bridge, outline generator — remain in the master teardown, not here.

### Live baseline — the numbers to re-measure

Everything below is a **dated measurement**, kept so a later pass can tell drift from noise.
Measured 2026-08-09 unless stated.

| What | Value at 2026-08-09 | Why it matters |
|---|---|---|
| Attribution | **Absent.** DOM scan for before/after/impact/attribution/uplift → **0 hits**. Loop ends at *publish*; only passive period-vs-previous drift | Our core moat. The single most important thing to re-check |
| Pricing | One credit slider: €29/10k → €129/45k → €299/100k, **all 5 models at every point**; Agency €599/250k; Enterprise. Public 3-tier page **stale** | The claim most likely to go out of date |
| Effective entry value | €29 ≈ **33 prompts**, and tracking **pauses** at zero credits | The real wedge vs our flat price |
| Maturity | ~7 months live, **31 changelog entries** | Ship-rate baseline |
| Reports + alerts | "Coming soon" | Re-check; likely to have shipped |
| Opening screen | Metric-first: "Dashboard" + ring gauges, no verdict sentence | Our Principle #1 differentiator |
| Default theme | Light shipped, dark described as hidden | We are dark-first |
| Reading width | `max-width: none` — cards balloon to **704px each at 2472px** | Our ultrawide cap, now measured |
| Chart colors | Hardcoded hex, bypassing their own `--chart-1..5` | We are stricter (standing rule #9) |
| Trial | **7-day, no card** vs our hard paywall | The one place they lead on strategy → [[Open Questions]] #5 |

*Deliberately dropped from this note: their transient defects as of 08-09 (placeholder rows, a
misspelt brand name, a leftover GeoNudge Brandbook string). Real at the time, worthless as a
baseline — they either get fixed or they do not, and either way it changes nothing we do.*

### How to re-audit

1. Re-run `PROMPT_ClayHog_Teardown.md` against a live trial; `PROMPT_ClayHog_UIUX_Pass.md` for
   the design pass. Both are written to be re-executable.
2. Diff the result against the **Live baseline** table above, not against the master teardown —
   the table is the comparison surface.
3. Only two outcomes justify editing this note: a **baseline value moved**, or **attribution
   appeared**. Attribution appearing is a strategy event, not a docs update — escalate it.
4. Write the new teardown as a new dated file beside the old one. Never overwrite: the value is
   in the series.

**Trigger a re-audit when** they announce reports/alerts shipping, pricing changes, or roughly
**every 3 months** — whichever comes first. Last audit: **2026-08-09**.

## On Menttion specifically

A former team member replicated the ClerAEO concept and shipped a copy assembled from
competitor UIs. No legal route was available (no access to our stack; access was revoked
immediately). Founder's position, recorded because it drives strategy: *focus on the product —
execution decides this.* The practical consequence is the parking-lot rule: protect focus,
don't chase their feature count.

---
*Sources: competitive-intelligence docs, `DECISION_LOG.md`, `docs/V2_Parking_Lot.md`,
session transcripts 2026-07-05 → 07-25. Curated 2026-08-05.*
