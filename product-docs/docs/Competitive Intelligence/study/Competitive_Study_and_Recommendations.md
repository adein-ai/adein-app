# Competitive Study & V1 Recommendations

Advisory only. Study of four AEO/GEO competitors (Menttion, Peec AI, Otterly, Sixthshop) run against ClerAEO's 105 locked V1 features. Nothing here edits the locked tracker or DECISION_LOG — every item is a proposal the founder decides on. Boundary: methods/patterns/pricing are learned; no verbatim code, copy, or design is lifted.

## 1. Executive Summary

Four competitors, four postures. **Menttion** is the broad horizontal platform (9+ engines, 58 connectors, services marketplace). **Peec AI** is the deepest measurement engine (Postgres+ClickHouse, query fan-outs, gap-score, agent analytics). **Otterly** is the clean mid-market GEO monitor with the most legible pricing (Lite $29 → Premium $489, per-engine add-ons). **Sixthshop** is the outlier — a *shopping*-visibility tool that does NOT sample live engines at all; it produces **simulated/modeled estimates** with disclaimers, trading fidelity for near-zero per-run cost.

Five things the study proves:
1. **Our architecture and core loop are validated by all four.** Define prompts → sample engines daily → parse mentions/citations → roll into visibility metrics → recommend → measure. Every competitor converged on this. Our fact-table + rollup spine is correct.
2. **We are missing a handful of table-stakes primitives every competitor ships** — Share of Voice, citation-source classification, and a raw-response evidence view. These are cheap and their absence would read as "incomplete" in a demo.
3. **Our differentiation (recommendation depth + honest attribution) is real** — competitors mostly ship generic rec lists and either skip lift measurement or fake it. Keep and market this.
4. **Real cost workarounds exist and are adoptable** — ClickHouse OLAP tier, structured-output-per-capability LLM calls, public-Shopify-feed (no OAuth), two-pass filtering, and (selectively) simulated previews for acquisition.
5. **Our higher tiers may be underpriced** — Otterly charges $189/$489 where we charge $149/$299 for comparable scope. Either a deliberate wedge or money left on the table; founder's call.

## 2. Competitor Profiles (condensed)

| Competitor | What it is | Engines | Pricing | Standout |
|---|---|---|---|---|
| Menttion | Broad AEO platform + agency + services | 9+ (ChatGPT, Claude, Copilot, DeepSeek, Gemini, AI Mode, AI Overviews, Grok, Perplexity) | Standard $29 base, per-engine add-ons, agency/white-label | 58 connectors, services marketplace, exposed cost formulas |
| Peec AI | Deep measurement engine (DTC) | ChatGPT, AI Overview, Perplexity active; Gemini/Copilot/AI Mode available; Claude/DeepSeek/Mistral/Qwen gated | Tiered on prompt quota (/50), engines, time-range, API | Postgres+ClickHouse split, Temporal, query fan-outs, gap-score, agent analytics (48-bot robots.txt), MCP server |
| Otterly | Clean mid-market GEO monitor | ChatGPT, AI Overview, Perplexity, Copilot incl.; AI Mode/Gemini/Claude paid add-ons | Lite $29 / Standard $189 / Premium $489; +100 prompts $99; annual −15% | Legible pricing, Looker Studio connector, MCP, query fan-out tool, agency partner program |
| Sixthshop | AI *shopping* visibility (simulated) | Modeled: ChatGPT Shopping, Gemini, Perplexity, Claude, Amazon Rufus, Google AI Overviews | Free (10 analyses/30d) → Stripe paid; usage shared across tools | SIMULATED estimates (no live sampling), public Shopify feed no-OAuth, structured-output-per-capability LLM calls, sandbox "fix & verify" uplift flow |

Data-quality flags: Menttion + Peec = deep first-hand teardowns. Otterly = strong (full pricing + metric defs). Sixthshop = deepest technical/schema detail but is an adjacent (shopping) category, so borrow its *engineering* patterns, not its product scope.

## 3. Capability Comparison Grid (ClerAEO vs field)

| Capability | ClerAEO V1 (locked) | Menttion | Peec | Otterly | Sixthshop | Delta |
|---|---|---|---|---|---|---|
| Visibility score | Composite 50/30/20, harmonic decay | Yes (mention 50 / citation 20 / pos) | Yes | Brand Coverage % | 0–100 sim score | Parity |
| Sampling | Real, 2×/day, 4 LLMs, Batch API | Real, 9+ | Real, daily | Real, daily | SIMULATED | We're real (good) |
| Share of Voice | Not explicit | Yes | Yes | Yes | — | GAP |
| Citation source classification | Extract only, no channel type | Domain types | Editorial/UGC/etc + custom | Domain category | Source type per citation | GAP |
| Raw-response evidence view | Per-prompt detail | Chat detail | Chat modal + citations | Responses drawer (verbatim) | Per-platform example | Ensure parity |
| Query fan-outs | Not scoped | Query Fanouts (early access) | 393/848 fanouts + tool | GEO fan-out tool | Placement matrix | GAP (defer) |
| Gap analysis | Citation Gap detector | Opportunity gaps | Dedicated /gaps + Gap score | Citations analysis | Coverage gaps | Parity-ish |
| GEO audit | 5-dim bulk scan + entity + llms.txt | Bulk scan 5-dim | — | Crawlability + Content + fan-out | Fix/uplift sandbox | Strong |
| robots.txt per-bot | Crawlability dimension only | Yes | 48-bot crawlability | Crawlability Checker | — | Small GAP |
| Sentiment | V1.5 | Yes | Yes | Yes (signed) | Yes (per platform) | GAP (defer, reconsider) |
| Recommendation depth | 8 rec types + brief generator | Rec cards | Earned/Owned/Impact | Suggested/To-Do/Archive | Keyword/fix recs | We're deeper (good) |
| Attribution / lift | "Visibility Trend Since You Shipped" | Weak | — | — | Verify-after-fix | We're better (good) |
| Prompt library | Per-brand | Per-workspace | Per-project | Shared across reports | Per-analysis | Agency GAP |
| Multi-brand / agency | account+brand, cross-brand sep | Agency mode | Org→Project | Agency partner + workspaces | Single-user | Parity |
| Integrations | GA4 (V1); GSC/Shopify (V1.5) | 58 connectors | Shopify+CSV, log sources | Looker, API, MCP | Shopify public feed | We're narrow (deliberate) |
| Outbound API/MCP | Not scoped V1 | — | REST + MCP | REST + MCP + Looker | REST | Defer |

## 4. Five-Lens Findings

### Lens A — Cost & efficiency
- A1 (Sixthshop): **Simulated/modeled estimates** replace live engine sampling entirely — near-zero per-run cost, at the price of fidelity + mandatory disclaimers. Not our core model (real sampling is our edge), but a viable engine for a *free instant preview* at acquisition.
- A2 (Sixthshop): **One structured-output LLM call per capability** (8 tasks → merged JSON blob). Clean, cacheable, cheaper than a monolithic prompt. Applies to our brief/insight generation.
- A3 (Peec): **Postgres for config + ClickHouse for the metric/citation fact tier.** Columnar OLAP makes time-series aggregation cheap at volume; ReplacingMergeTree + materialized views make metrics idempotent/auditable.
- A4 (Peec): **Temporal** for durable, rate-limit-aware orchestration of flaky multi-engine calls.
- A5 (Menttion): **Two-pass cheap→expensive filtering** cuts ~80% of LLM calls; Batch API for nightly runs (matches our locked FR-4).
- A6 (all): **Shopify via public product feed (`/products.json`), no OAuth.** Far cheaper/simpler than an OAuth app for our V1.5 Shopify integration.
- A7 (Otterly/Menttion): **Rate-limit recommendations on the cheap tier** (Otterly 3/week on Lite) — validates our Standard capped recommender exactly.

### Lens B — Feature depth
- B1: **Share of Voice** is universal and headline-level; we don't expose it. Pure SQL over our fact table.
- B2: **Citation-source channel classification** (Editorial / Review site / Reddit-UGC / YouTube / Marketplace / Own-site / Press) is in all four. For our wellness/skincare ICP this *is* the PR playbook — the citation mix tells a brand where to earn placements.
- B3: **Raw-response evidence layer** — every competitor lets the user open the verbatim AI answer with highlighted mentions + sources. It's the credibility layer; a metric with no visible evidence reads as a black box.
- B4: **Query fan-outs** — decomposing a prompt into the sub-queries engines actually run. Differentiated depth, but speculative ROI; defer.
- B5: **Sentiment** — universal; we deferred to V1.5. For reputation-sensitive wellness/skincare it matters more than average.
- B6: **Gap analysis as a dedicated ranked view with a "gap score"** (Peec) — we have the detector but should surface it as a first-class rankable list, not only as scorecards.

### Lens C — Workflow & UX
- C1: **AI-suggested competitors + AI-suggested prompts at onboarding** (Peec, Otterly) — reduces cold-start friction; we have topic auto-suggest + competitor mining fallback, so parity is close.
- C2: **Shared prompt library reusable across brand reports** (Otterly) — big efficiency win for agencies running 10–20 brands (our ICP). Ours is per-brand.
- C3: **Prominent quota transparency** ("15/50", "0/100 this month") — makes capped tiers feel fair instead of punitive; cheap.
- C4: **Recommendations as a Suggested → To-Do → Archive board** — matches our scorecard-lifecycle + tasks; parity.
- C5: **Right-side slide-out drill-down drawers** preserve context vs full-page nav — good pattern to adopt in our UI build.

### Lens D — Technical workarounds
- D1: ClickHouse OLAP tier for metrics (Peec) — see A3.
- D2: Structured-output-per-capability LLM calls (Sixthshop) — see A2.
- D3: Store raw `answer_md` + recompute metrics idempotently (Peec) — auditable, lets us change formulas without re-sampling.
- D4: Public Shopify feed no-OAuth (all) — see A6.
- D5: MCP server + public REST API as a Pro+ outbound feature (Peec, Otterly) — agent/BI access; defer to V1.5+ but design for it.
- D6: Looker Studio connector (Otterly) — BI export for agency reporting; V1.5+.

### Lens E — Packaging & pricing
- E1: **Prompt quota is the universal metering unit** (Otterly 15/100/400, Peec /50). Ours (Standard tier prompt caps) aligns.
- E2: **Otterly price ladder: Lite $29 (15 prompts, 3 recs/wk) / Standard $189 (100) / Premium $489 (400)**; +100 prompts $99; per-engine add-ons (Gemini/AI Mode $59, Claude $109); annual −15%.
- E3: Our ladder (Standard $29 / Pro $59 / Studio $149 / Agency $299) matches at entry but **undercuts Otterly's mid/high tiers by ~2×.** Either a deliberate share-grab wedge or underpricing.
- E4: **Per-engine add-on revenue** (Menttion, Otterly) — a monetization path for our V1.5 9-LLM expansion without raising base price.
- E5: **Referral program** (Peec: friend 30% off, referrer ~$84–93) — cheap growth lever.
- E6: **Agency partner program** (Otterly, Menttion) — our Agency tier should carry white-label + shared prompt library to match.

## 5. Tagged Decisions (advisory)

| # | Decision | Tag | Timing | Source |
|---|---|---|---|---|
| D1 | Add Share of Voice metric | ADD | V1 | B1, all competitors |
| D2 | Add citation-source channel classification | ADD | V1 | B2, all |
| D3 | Ensure raw-response evidence view in per-prompt drill-down | ADD/IMPROVE | V1 | B3, all |
| D4 | Add robots.txt per-bot crawlability check + generator | ADD | V1 | Lens A/B, Peec+Otterly+Menttion |
| D5 | Prominent quota-transparency UI on capped tiers | ADD | V1 | C3, Otterly |
| D6 | Shared prompt library across brands (Agency tier) | ADD | V1 (Agency) / V1.5 | C2, Otterly |
| D7 | Pull a basic Sentiment read into V1 | IMPROVE | V1 (reconsider) | B5, all |
| D8 | Adopt ClickHouse OLAP tier for metric time-series | IMPROVE | V1 build | A3/D1, Peec |
| D9 | Structured-output-per-capability LLM calls | IMPROVE | V1 build | A2, Sixthshop |
| D10 | Store raw answer + idempotent metric recompute | IMPROVE | V1 build | D3, Peec |
| D11 | Shopify integration via public feed, no OAuth | IMPROVE | V1.5 | A6, all |
| D12 | Free instant "simulated preview" as acquisition hook | ADD | V1.5 | A1, Sixthshop |
| D13 | Gap analysis as a dedicated ranked view (gap score) | IMPROVE | V1.5 | B6, Peec |
| D14 | Keep real multi-engine sampling as differentiator | KEEP | V1 | A1 contrast |
| D15 | Keep recommendation depth (8 rec types + briefs) | KEEP | V1 | B, all |
| D16 | Keep honest attribution ("Trend Since You Shipped") | KEEP | V1 | Lens B, all |
| D17 | Keep 4-LLM bundle (no per-engine base pricing) | KEEP | V1 | E4 |
| D18 | Query fan-outs | DEFER | V1.5 | B4 |
| D19 | Agent analytics / server-log crawler tracking | CUT/DEFER | V2 | Lens B, Peec/Otterly |
| D20 | 58 connectors / services marketplace | CUT | — | Menttion, off-thesis |
| D21 | MCP server + public API + Looker connector | DEFER | V1.5+ | D5/D6 |
| D22 | Reprice Studio/Agency upward OR hold as wedge | RE-PRICE | founder call | E3 |
| D23 | Per-engine add-ons for V1.5 9-LLM expansion | RE-TIER | V1.5 | E4 |
| D24 | Referral program | ADD | V1.5 | E5 |

## 6. ⭐ Must-Have V1 Feature Suggestions (study × pain points × ICP)

New features I judge should be in V1 — grounded in what all competitors ship, the real pain points of our ICP (D2C wellness/skincare brands + the agencies serving them, India-first), and low build cost. These are NOT in the current 105; each is cheap and closes a credibility or ICP-fit gap.

| # | Feature | Why must-have (study + pain + ICP) | Cost | Confidence |
|---|---|---|---|---|
| F1 | **Share of Voice metric** | Every competitor leads with it; a visibility tool without SoV reads as incomplete in a demo. Pure SQL over the fact table, zero LLM cost. | LOW | High |
| F2 | **Citation-source channel classification** (Editorial / Review / Reddit-UGC / YouTube / Marketplace / Press / Own-site) | For wellness/skincare, the citation MIX *is* the growth playbook — brands win by earning review-site, Reddit, and marketplace (Amazon/Nykaa) placements. Agencies need this to know where to work. Rule-based on domain; near-free. | LOW | High |
| F3 | **Raw AI-response evidence view** (verbatim answer + highlighted brand/competitor mentions + clickable sources) | The credibility layer every competitor ships. A wellness founder/agency won't trust a score they can't see the proof behind. We have per-prompt detail — this makes the raw response first-class. | LOW-MED | High |
| F4 | **Quota-transparency meters** ("18/50 prompts", "3/3 recs this week") | Our tiered/capped model needs the cap to feel fair, not punitive. Otterly's prominent meters are a conversion nudge, not just UX. Cheap. | LOW | High |
| F5 | **India-market localization** (India-first prompt sourcing, local citation sources like Nykaa/Amazon.in/Reddit-India, INR pricing) | Our ICP is India-first wellness/skincare. US-centric prompt discovery + USD-only pricing would fail the beachhead. Must support the launch market. | MED | High |
| F6 | **Basic Sentiment read** (positive / neutral / negative per mention) | Universal across competitors; disproportionately important for reputation-sensitive wellness/skincare (health-claim scrutiny). Currently V1.5 — recommend pulling a basic version to V1. | MED | Medium |
| F7 | **Shared prompt library across a brand's/agency's reports** | Agencies (our real buyer) run 10–20 brands and re-use the same prompt sets. Per-brand-only forces re-entry and burns the prompt quota. Otterly's shared library is a direct agency-efficiency win. | MED | Medium |

Rationale summary: **F1–F4 are cheap credibility/parity fixes** with no thesis conflict — they make V1 look like a complete, trustworthy tool. **F5 is ICP-critical** — India-first is the whole beachhead. **F6–F7 are higher-cost judgment calls** flagged for the founder (F6 is a V1.5→V1 pull; F7 is an Agency-tier efficiency play).

Timeline-gate check: F1–F4 pass the 6–8 week narrow-launch test easily (all LOW). F5 is non-negotiable for the launch market. F6/F7 default to "founder decides" — if either threatens the timeline, F6 stays V1.5 and F7 ships to Agency tier only.

## 7. Confirmed / Inferred / Recommendation / Open

Confirmed (from the four teardowns): route maps, feature surfaces, engine sets, metric definitions, and — for Otterly and Sixthshop — exact pricing and JSON schemas. Sixthshop's simulated-estimate model and per-capability structured-output pipeline are directly documented; Peec's Postgres+ClickHouse split is confirmed by observed `/clickhouse/get` endpoints.

Inferred: cross-competitor cost magnitudes (we see approaches, not their bills); that our higher tiers undercut Otterly (list-price comparison, not their unit economics).

Recommendation (ours, advisory): adopt F1–F5 into V1; treat F6/F7 as founder calls; adopt the ClickHouse/structured-output/idempotent-recompute engineering patterns; keep real sampling + rec depth + honest attribution as the differentiators; hold the narrow connector footprint.

Open questions for the founder: (1) SoV and source-classification into V1 — confirm? (2) Basic sentiment: V1 or hold at V1.5? (3) Shared prompt library: Agency-tier V1, or V1.5? (4) Pricing: raise Studio/Agency toward Otterly's $189/$489, or hold the low wedge deliberately? (5) India localization depth for V1 launch — which local citation sources matter most for wellness/skincare?
