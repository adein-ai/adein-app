# ClerAEO — Competitive Intelligence & V1 Delta PRD

## Master consolidated document

**Date:** 2026-07-21  
**Scope:** six competitors — Menttion · Peec AI · Otterly · Sixthshop · Searchable · HubSpot AEO  
**Verification:** four checks run against the live codebase 2026-07-21, `file:line` cited

> **Advisory only.** Does not edit `ClerAEO_Feature_Tracker.xlsx` or `DECISION_LOG.md`.  
> **Cost authority:** FR-3 / FR-4. Decision P20 and the $5.50 / 81%-margin figures are repudiated.

---

## Contents

- **PART 0** — PRD Freeze (governs all parts below): Knowledge Strategy Engine · Smart Dashboard · Navigation & IA
- **PART I** — The Competitive Study — six competitors, Lens A–G, decisions D1–D51
- **PART II** — Improvement & Optimization Study — cost model, gaps, phase placement
- **PART III** — Mined Candidates — Searchable (40 candidates with citations)
- **PART IV** — Final Consolidated Findings — all six competitors mined
- **PART V** — Approved Additions — founder-approved phase placements
- **PART VI** — V1 Delta PRD — the build specification
- **APPENDIX A** — De-duplication Baseline Index — 253 tracker rows, DECISION_LOG, cost baseline

**Reading order:** **PART 0 is the frozen scope and governs everything below it.** PART VI is the actionable build spec. PART IV is the evidence behind it. PARTS I–III and V are the working record; APPENDIX A is reference data.

> **Note on overlap:** these were written as separate passes, so findings recur across parts — each restatement carries the evidence available at that point. Where they differ, **the later part supersedes**: PART VI reflects the code verification and overrides earlier assumptions.


---



---

# PART 0 — PRD FREEZE (governs all parts below)

**Source:** `docs/PPRD freeze.docx` (founder-frozen, post GPT-5.6 review of all DeepDives)
**Status:** This is the final set of scoped changes to merge before engineering begins. After this, work is dry-runs and results-checking only.

> **How PART 0 relates to the rest of this document.** The freeze was written *before* the 2026-07-21 code verification in PART VI. Where the two touch the same area, treat PART 0 as the **scope authority** (what is in/out of V1) and PART VI as the **correctness authority** (what must be true for the frozen design to work). The founder has noted the scope freeze is **"not concrete — we will change later if required"**, so the P0 correctness fixes in §0.6 and PART VI §1 stand rather than being overridden by the freeze's "do not touch sampling" line.

## 0.1 The one architectural change — Knowledge Strategy Engine

Rename the internal **Recommendation Engine → Knowledge Strategy Engine**. The client UI may still say **"Recommendations."** The shift in intent: move from *"recommend a blog post"* to *"select the most valuable **knowledge asset** for a verified opportunity."*

**Final product intent:** ClerAEO should recommend the *right knowledge asset* to improve AI visibility — not merely suggest another article.

## 0.2 V1 knowledge assets — ship exactly these three

| Asset | Why it's in V1 | Example recommendation |
|---|---|---|
| **FAQ Hub** | Easy to produce, high AI-citation probability, relevant across industries | "Build a FAQ Hub covering the top unanswered customer questions." |
| **Comparison Page** | LLMs frequently use comparison content | "Create a comparison page: Pilgrim vs Minimalist." |
| **Original Case Study** | First-party evidence, materially harder to copy | "Publish a real outcome story: How Brand X improved AI visibility by 34%." |

**Roadmap only — do NOT build in V1:** research reports, benchmarks, datasets, calculators, quizzes, video/webinar/infographic/carousel assets, glossary, whitepaper, podcast, community strategy, founder story, certification/API/entity pages, timeline, knowledge feed, live dashboard. **Design the type system to accept these later; add none of them now.**

## 0.3 Output & data-model change

Replace **"Create Blog / Article"** output with a **"Recommended Knowledge Asset."**

- Data field: **`knowledge_asset_type`**, V1 values `faq` · `comparison` · `case_study` — **extensible without an engine rewrite.**
- **Rule + evidence driven — do not hardcode a fixed rule set.** Store each recommendation as: **trigger + recommended asset + evidence + confidence + expected impact.** This lets the engine evolve and later supports ML ranking (row 75) without a rewrite.
- Every recommendation surfaces: **Asset Type · Trigger · Evidence Type · Evidence · Confidence · Expected Impact · Difficulty / Time.**

**Evidence Type enum:** Missing Structured Information · First-party Evidence · Comparison Coverage · Entity Information · Community Consensus · Visual Content.

**Worked example:** Recommended Asset = Comparison Page · Trigger = low comparison coverage · Evidence Type = Comparison Coverage · Evidence = "competitors dominate comparison queries" · Confidence = 91% · Expected Impact = High · Difficulty/Time = Low / 1 day.

> **Reconciliation with the study:** this *strengthens* PART VI's evidence-floor rule (V1-9 / D42) — an evidence-typed, confidence-carrying record is exactly what a suppression threshold operates on. No conflict.

## 0.4 Operational-readiness additions (P0 / P1)

Add these as PRD sections before coding:

| Addition | Requirement |
|---|---|
| **System Flow Diagram** | One page: User → Workspace → Prompt Scheduler → LLM Sampling → Citation Extraction → Visibility Engine → Knowledge Strategy Engine → Tasks → Measurement → Dashboard |
| **Failure Behaviour** | For every external dependency (LLM timeout, partial sampling, citation-extraction failure, empty response, billing failure, queue failure) answer five questions: **Retry? Fallback? What does the user see? What log/event fires? Is the score affected?** |
| **Definition of Done** | Every module: backend + frontend + loading/empty/error state + analytics events + tests + **verified cost** |
| **Event Trigger Map** | Document event chains, e.g. Sampling Finished → Visibility Recalculated → Recommendation Refresh → Task Status Refresh → Analytics Event |
| **Versioning** | Version the Visibility Formula, Knowledge Strategy Engine, Prompt Discovery, Knowledge Assets, and Scoring |
| **Feature Dependency Matrix** | Sampling→Workspace · Citation→Sampling · Visibility→Citation · Knowledge Strategy→Visibility · Tasks→Knowledge Strategy · Measurement→Tasks |
| **Background Job Priority** | Critical: Sampling, Billing, Retries · Medium: Knowledge Strategy · Low: Cleanup, Analytics |
| **Data Retention Policy** | Define retention for AI responses, citations, logs, embeddings, snapshots, and deleted workspaces |

> **Cross-references into the study.** *Failure Behaviour* + *Background Job Priority* directly absorb PART VI §1 P0-3/P0-4 (the spend-guard holes and the dead concurrency pool) and PART VI's retry finding. *Versioning* is the same instinct as V1-4 `engine_set_version`. *Data Retention* must state the P0-2 decision — **raw answers are persisted** (D10 / FR-12), which the current code does not do.

## 0.5 Smart Dashboard — founder directive (NEW)

**The Dashboard should become the product's home, not a landing page.** After onboarding, the user should almost never need to click elsewhere. The dashboard surfaces the entire loop in place:

> **Visibility dropped → Recommendation available → Task created → Progress measured**

Only when the user clicks does it open the specific section. The section pages become drill-downs, not destinations.

**Why this fits the rest of the doc:**
- It is the **"answer-first landing view"** the study argued for (Improvement Study §4 / Searchable wedge) — one narrative and the current state of the loop, not a tab console.
- It leans directly on the **Event Trigger Map** (§0.4): each dashboard row is one link in that chain, rendered live.
- It reinforces the **drawers-over-navigation** decision (D30 / VF7) — detail opens over context, never a page change.
- **Scope note:** this is a *dashboard composition* change (surface existing signals in one feed), **not** the roadmap-only "live dashboard" knowledge-asset in §0.2. It composes signals the Visibility, Knowledge Strategy, Tasks and Measurement modules already produce — no new pipeline.

**Design constraint carried from the study:** the dashboard must degrade honestly on cold start (V11/V13 — "Collecting data…" for the first 3 days), so the loop shows *"measuring"* rather than an empty or misleading state during warm-up.

## 0.6 Scope freeze — do not change further for V1

Leave unchanged: **cost model · sampling strategy · visibility score · prompt discovery · billing · tasks · attribution · Brand Kit · pricing · dashboard structure · onboarding.**

> **The one carve-out (founder-confirmed).** "Do not touch sampling" means **do not add scope** to sampling. It does **not** waive PART VI §1's P0 correctness fixes — real-vs-simulated engines, raw-answer persistence, Batch API, and the spend-guard holes — because those make the *frozen* design actually work rather than changing it. The founder has flagged this area as revisable if required.

## 0.8 Navigation & Information Architecture (V1)

The concrete structure the Smart Dashboard directive (§0.5) resolves into. **Five sidebar items, tabbed hubs, detail in drawers.** Overview is the smart-dashboard home; Insights / Actions / Workspace are its drill-downs.

### Top bar

| Element | Behaviour |
|---|---|
| **Brand switcher** (left, next to logo) | Dropdown showing the current brand's name + avatar. Click → searchable list of the user's brands, each with its visibility score; **+ Add brand** at the bottom. Switching swaps all data workspace-wide and **persists across sessions**; deep-links keep the selected brand in context. **Single-brand accounts see a plain label** (no dropdown chrome) until a second brand exists. |
| **Brand limit** | Tied to plan — **Standard/Pro = 1 · Studio = 5 · Agency = 10.** At the limit, the **+ Add brand** row shows *"Upgrade to add more."* Agencies see brands **grouped by client.** |
| **Notifications bell · account menu** | Right side. Notifications is a **dropdown, not a page** — a **derived feed (no table):** new recommendations, scan completed, a task's visibility-trend result, and new prompt-discovery candidates, merged and time-sorted. Unread dot tracked by a per-workspace "last seen" timestamp; opening the panel marks seen. |

### Sidebar — 5 items

```
Overview
Insights
Actions
Workspace
──────────────
Cler Agent · Soon      (disabled placeholder)
```

### Inside each item (tabs at the top of the page)

**Overview** — no tabs; one dense home screen.
Sections: **Visibility score · Presence · Share of Voice · Needs attention (top 3 recommendations) · 7-day trend · AI-driven visits (GA4) · Recent activity.**
*This is the §0.5 loop rendered in place — "Visibility dropped → Recommendation available → Task created → Progress measured."*

**Insights** — *where you stand.* Opens on **Visibility.**

| Tab | Contents |
|---|---|
| **Visibility** | score · trend · per-LLM breakdown |
| **Competitors** | Share of Voice · radar · gaps |
| **Mentions** | raw AI-answer evidence — verbatim answer + highlighted mention + clickable sources |
| **Sources** | citation-channel classification · page checks · citation gaps |
| **Traffic** | GA4 "AI drove X visits" |

**Actions** — *what you do.* Opens on **Recommendations.**

| Tab | Contents |
|---|---|
| **Recommendations** | scorecards + generated brief per fix *(Knowledge Strategy Engine output — see §0.1/§0.3)* |
| **Tasks** | shipped work + "visibility trend since you shipped" proof |
| **Prompts** | sub-tabs **Tracked · Discover** |
| **Site Health** | sub-tabs **Audit · Issues** |

**Workspace** — *setup.*

| Tab | Contents |
|---|---|
| **Brand** | brand kit · aliases · domain verification |
| **Team** | single-seat in V1; invites/roles arrive with Studio & Agency |
| **Billing** | plan · quota meters |
| **Integrations** | GA4 · Reddit |

**Cler Agent** — greyed row with a **"Soon"** badge; not clickable. Reserved slot for an ask-your-data chat agent (**shell only in V1**).

### Removed / folded

| Old | New home |
|---|---|
| "AI Insights" page | merged into **Insights** |
| "Traffic" stub | becomes the **Traffic** tab in Insights |
| "Articles" | folded into the brief inside each **Recommendation** |
| "Agent" (old stub) | replaced by the reserved **Cler Agent** slot |
| Orbit launch-screen | **kept, rebuilt** to the 5 categories — five **concentric rings, one category per ring** (Overview innermost → Cler Agent outermost); Cler Agent node is a "Soon" disabled state. Mount/z-index fixed so it never overlays the dashboard. |

### Principles carried from the study

- **Sparse top-level pages are fine because detail opens in drawers, not new pages** — decision **D30 / VF7**.
- **Reserve the `Dashboard | Agent` mode-toggle shape but don't build Agent yet** — the reserved "Cler Agent · Soon" slot is exactly this (Searchable candidate #25).
- **Competitors and Prompts stay first-class**, never buried in settings — Competitors is an Insights tab, Prompts is an Actions tab.

> **Reconciliation notes.** (1) The brand switcher with per-brand visibility scores is the Peec/Searchable project-switcher pattern (Lens G / VF), and its **quota-gated + Add brand** row absorbs the quota-transparency decision (D5/F4). (2) Placing **Traffic (GA4)** as an Insights tab aligns with the study's GA4-not-Shopify direction (PART IV §4.2 / PART VI V1.5). (3) **Mentions** = the raw-response evidence view (D3/F3), which PART VI verified as URL-granular and buildable. (4) **Integrations = GA4 · Reddit only** confirms the narrow connector footprint (FR-7); Shopify catalogue is V1.5 and would join here later.

### V1 implementation status (built 2026-07-19)

The IA above is **implemented and verified live**. Nav model in `lib/dashboard-ui.ts` (`NAV_ITEMS` + `HUB_TABS`); hubs render via `TabStrip` + a `?section=&tab=` URL scheme in `DashboardPageInner.tsx`. New views: `OverviewPanel`, `MentionsPanel` (+ `/api/workspace/mentions`), `BrandPanel`, `IntegrationsPanel`, `TeamPanel`. Top bar: `BrandSwitcher` (real current brand; "Add brand" gated to Studio/Agency, since V1 is one workspace per user) + `NotificationBell` (+ `/api/workspace/notifications`, derived). Orbit rebuilt in `LaunchScreen.tsx`. `brandName` added to `/api/workspace/me`. Deferred to the UX phase: dense Overview redesign, spacing/type system, drawer-detail pattern, working multi-brand Add-brand, and building the Cler Agent behind its reserved slot.

## 0.9 Build sequence (founder direction)

Ship the **sidebar shell first** — the 5 items + brand switcher clickable — then collapse the existing pages into the tabbed hubs above. After the IA lands, the remaining work is the PART VI build spec and dry-runs. *(Done — see V1 implementation status above.)*

## 0.10 Freeze recommendation

After these changes, **freeze the PRD and begin implementation.** Further polishing yields diminishing returns. This update adds product-operating clarity and one future-proof knowledge-strategy change **without expanding V1 scope.**

---


<div></div>

---

# PART I — The Competitive Study — six competitors, Lens A–G, decisions D1–D51

---

## Competitive Study & V1 Recommendations

Advisory only. Study of six AEO/GEO competitors (Menttion, Peec AI, Otterly, Sixthshop, Searchable, HubSpot AEO) run against ClerAEO's 105 locked V1 features. Nothing here edits the locked tracker or DECISION_LOG — every item is a proposal the founder decides on. Boundary: methods/patterns/pricing are learned; no verbatim code, copy, or design is lifted.

### 1. Executive Summary

Six competitors, six postures. **Menttion** is the broad horizontal platform (9+ engines, 58 connectors, services marketplace). **Peec AI** is the deepest measurement engine (Postgres+ClickHouse, query fan-outs, gap-score, agent analytics). **Otterly** is the clean mid-market GEO monitor with the most legible pricing (Lite $29 → Premium $489, per-engine add-ons). **Sixthshop** is the outlier — a *shopping*-visibility tool that does NOT sample live engines at all; it produces **simulated/modeled estimates** with disclaimers, trading fidelity for near-zero per-run cost. **Searchable** is the enterprise ceiling — YC-founded, $125/$400/$999, metered on tracked prompts *and projects*, with an agency pitch-to-client motion built in; we cannot match its scale and do not intend to, but its **onboarding and visual/information design are the reference standard** for this study. **HubSpot AEO** is the platform incumbent — a Beta *feature inside a CRM*, not a product: charts run on HubSpot's generic reporting engine, its AI layer is prompt-templating over the existing Breeze Assistant, and its ICP/product taxonomies are inherited from a shared brand-identity object. Its advantage is **distribution and pre-existing data, not depth** — and notably it is tracking an **Indian D2C brand against Indian competitors**, i.e. our exact beachhead.

Six things the study proves:
1. **Our architecture and core loop are validated by all six.** Define prompts → sample engines daily → parse mentions/citations → roll into visibility metrics → recommend → measure. Every competitor converged on this. Our fact-table + rollup spine is correct.
2. **We are missing a handful of table-stakes primitives every competitor ships** — Share of Voice, citation-source classification, and a raw-response evidence view. These are cheap and their absence would read as "incomplete" in a demo.
3. **Our differentiation (recommendation depth + honest attribution) is real** — competitors mostly ship generic rec lists and either skip lift measurement or fake it. Keep and market this.
4. **Real cost workarounds exist and are adoptable** — ClickHouse OLAP tier, structured-output-per-capability LLM calls, public-Shopify-feed (no OAuth), two-pass filtering, and (selectively) simulated previews for acquisition.
5. **Our higher tiers may be underpriced** — Otterly charges $189/$489 where we charge $149/$299 for comparable scope. Either a deliberate wedge or money left on the table; founder's call.
6. **Visual & information design is a real, unclaimed axis of competition** — and until now this study had no lens for it. Searchable's UI communicates through charts, chips, favicons and *colour-annotated prose* rather than text blocks. It is also the only competitor whose **onboarding puts the paywall after the first report is already running**. Both are low-cost to adopt and directly serve the "more infographic, less content" goal. See new **Lens F**.

### 2. Competitor Profiles (condensed)

| Competitor | What it is | Engines | Pricing | Standout |
|---|---|---|---|---|
| Menttion | Broad AEO platform + agency + services | 9+ (ChatGPT, Claude, Copilot, DeepSeek, Gemini, AI Mode, AI Overviews, Grok, Perplexity) | Standard $29 base, per-engine add-ons, agency/white-label | 58 connectors, services marketplace, exposed cost formulas |
| Peec AI | Deep measurement engine (DTC) | ChatGPT, AI Overview, Perplexity active; Gemini/Copilot/AI Mode available; Claude/DeepSeek/Mistral/Qwen gated | Tiered on prompt quota (/50), engines, time-range, API | Postgres+ClickHouse split, Temporal, query fan-outs, gap-score, agent analytics (48-bot robots.txt), MCP server |
| Otterly | Clean mid-market GEO monitor | ChatGPT, AI Overview, Perplexity, Copilot incl.; AI Mode/Gemini/Claude paid add-ons | Lite $29 / Standard $189 / Premium $489; +100 prompts $99; annual −15% | Legible pricing, Looker Studio connector, MCP, query fan-out tool, agency partner program |
| Sixthshop | AI *shopping* visibility (simulated) | Modeled: ChatGPT Shopping, Gemini, Perplexity, Claude, Amazon Rufus, Google AI Overviews | Free (10 analyses/30d) → Stripe paid; usage shared across tools | SIMULATED estimates (no live sampling), public Shopify feed no-OAuth, structured-output-per-capability LLM calls, sandbox "fix & verify" uplift flow |
| Searchable | Enterprise AEO platform + agency pitch motion (YC) | 3 base platforms daily (ChatGPT, Perplexity, Google) + 6 paid add-ons | Pro $125 (100 prompts, 1 project) / Scale $400 (500, 10) / Enterprise $999 (1250, ∞); unlimited users + MCP + API on **all** tiers; white-label from Scale; yearly −20% | 6-step/~95s onboarding with **paywall after first report**; 13 fit-to-purpose chart forms; **colour-annotated narrative**; 756 prompts/82 topics run daily; 7,177-proposed backlog as upgrade lever; Projects\|Pitches with Convert-to-Client |
| HubSpot AEO | AEO as a Beta feature inside the CRM | ChatGPT, Gemini, Perplexity (3) | No separate price — bundled into HubSpot plans; trial capped at 25 prompts | CRM-native ICP / buyer-journey / product filters; 7-value channel + 12-value content taxonomies; recommendations as an assignable CRM object with saved views; `Create content` drafts into HubSpot CMS; built almost entirely on existing HubSpot infrastructure |

Data-quality flags: Menttion + Peec = deep first-hand teardowns. Otterly = strong (full pricing + metric defs). Sixthshop = deepest technical/schema detail but is an adjacent (shopping) category, so borrow its *engineering* patterns, not its product scope. **Searchable = video-only (two founder screen recordings), so UI/workflow/pricing are high-confidence but there is NO API or schema visibility — borrow its *design and onboarding* patterns, not its architecture.** Five of its ten sidebar destinations were never opened on camera. **HubSpot AEO = live logged-in inspection with the best API visibility of the set (Chirp RPC method names + reporting architecture) and the best recommendation-quality evidence, but browser access was revoked mid-investigation** — six areas are marked `[GAP]`, the load-bearing one being whether its ICP/buyer-journey segmentation is substantive or cosmetic. No screenshot library exists for it.

### 3. Capability Comparison Grid (ClerAEO vs field)

| Capability | ClerAEO V1 (locked) | Menttion | Peec | Otterly | Sixthshop | Searchable | HubSpot | Delta |
|---|---|---|---|---|---|---|---|---|
| Visibility score | Composite 50/30/20, harmonic decay | Yes (mention 50 / citation 20 / pos) | Yes | Brand Coverage % | 0–100 sim score | Visibility Score % + branded/unbranded toggle | Brand visibility % gauge | Parity |
| Sampling | Real, 2×/day, 4 LLMs, Batch API | Real, 9+ | Real, daily | Real, daily | SIMULATED | Real, **daily**, 3 base + 6 add-on | Real, **daily**, 3 engines | We're real (good) |
| Share of Voice | Not explicit | Yes | Yes | Yes | — | Yes (donut + Product SoV) | Yes (table, paginated) | **GAP** |
| Citation source classification | Extract only, no channel type | Domain types | Editorial/UGC/etc + custom | Domain category | Source type per citation | Owned/Earned/Social + 21 content types | **7 channel types** + 12 content types | **GAP** |
| Raw-response evidence view | Per-prompt detail | Chat detail | Chat modal + citations | Responses drawer (verbatim) | Per-platform example | **Drawer w/ inline brand highlighting + rail-as-legend** | Answers tab, inline citation domains, per-run | Ensure parity |
| Query fan-outs | Not scoped | Query Fanouts (early access) | 393/848 fanouts + tool | GEO fan-out tool | Placement matrix | Dedicated tab + in-drawer (incl. shopping variant) | — | GAP (defer) |
| Gap analysis | Citation Gap detector | Opportunity gaps | Dedicated /gaps + Gap score | Citations analysis | Coverage gaps | Show Gap Analysis + competitor-seeded generation | Brand/Competitors-mentioned columns | Parity-ish |
| GEO audit | 5-dim bulk scan + entity + llms.txt | Bulk scan 5-dim | — | Crawlability + Content + fan-out | Fix/uplift sandbox | Site Health + Issues (not observed) | — | Strong |
| robots.txt per-bot | Crawlability dimension only | Yes | 48-bot crawlability | Crawlability Checker | — | AI Crawlers tab (Beta, not opened) | — | Small GAP |
| Sentiment | V1.5 | Yes | Yes | Yes (signed) | Yes (per platform) | **Gauge + claims table + colour-annotated narrative** | Diverging gauge −100…+100 | **GAP (reconsider)** |
| Recommendation depth | 8 rec types + brief generator | Rec cards | Earned/Owned/Impact | Suggested/To-Do/Archive | Keyword/fix recs | Agent reports + Opportunities (not opened) | 3 types; **content recs provably templated** | We're deeper (good) |
| Attribution / lift | "Visibility Trend Since You Shipped" | Weak | — | — | Verify-after-fix | LLM Analytics (**still Beta**) | `Track URL` — manual paste, no baseline | We're better (good) |
| Prompt library | Per-brand | Per-workspace | Per-project | Shared across reports | Per-analysis | Per-project + **7,177-proposed backlog** | Per-portal, 25-prompt trial cap | Agency GAP |
| Multi-brand / agency | account+brand, cross-brand sep | Agency mode | Org→Project | Agency partner + workspaces | Single-user | **Projects \| Pitches + Convert-to-Client** | Portal = tenant; no agency motion | Parity |
| Integrations | GA4 (V1); GSC/Shopify (V1.5) | 58 connectors | Shopify+CSV, log sources | Looker, API, MCP | Shopify public feed | GSC (enriches prompt gen), MCP, API | **Inherited from CRM** — no external connectors | We're narrow (deliberate) |
| Outbound API/MCP | Not scoped V1 | — | REST + MCP | REST + MCP + Looker | REST | REST + MCP **on all tiers** | — | Defer |
| **Onboarding time-to-value** | Not measured | — | Kickoff-session nudge | AI-suggested prompts | Instant sim preview | **~95s, 6 steps, paywall AFTER first report** | `Learn AEO` checklist — sat at **0/11** on a 28-day account | **GAP (new)** |
| **Visual / information design** | Not assessed | Standard dashboard | Standard dashboard | Clean, legible | Utilitarian | **13 chart forms, chips-over-prose, colour-annotated narrative** | Standard HubSpot Canvas; 2 bespoke gauges | **GAP (new)** |

### 4. Five-Lens Findings

#### Lens A — Cost & efficiency
- A1 (Sixthshop): **Simulated/modeled estimates** replace live engine sampling entirely — near-zero per-run cost, at the price of fidelity + mandatory disclaimers. Not our core model (real sampling is our edge), but a viable engine for a *free instant preview* at acquisition.
- A2 (Sixthshop): **One structured-output LLM call per capability** (8 tasks → merged JSON blob). Clean, cacheable, cheaper than a monolithic prompt. Applies to our brief/insight generation.
- A3 (Peec): **Postgres for config + ClickHouse for the metric/citation fact tier.** Columnar OLAP makes time-series aggregation cheap at volume; ReplacingMergeTree + materialized views make metrics idempotent/auditable.
- A4 (Peec): **Temporal** for durable, rate-limit-aware orchestration of flaky multi-engine calls.
- A5 (Menttion): **Two-pass cheap→expensive filtering** cuts ~80% of LLM calls; Batch API for nightly runs (matches our locked FR-4).
- A6 (all): **Shopify via public product feed (`/products.json`), no OAuth.** Far cheaper/simpler than an OAuth app for our V1.5 Shopify integration.
- A7 (Otterly/Menttion): **Rate-limit recommendations on the cheap tier** (Otterly 3/week on Lite) — validates our Standard capped recommender exactly.

#### Lens B — Feature depth
- B1: **Share of Voice** is universal and headline-level; we don't expose it. Pure SQL over our fact table.
- B2: **Citation-source channel classification** (Editorial / Review site / Reddit-UGC / YouTube / Marketplace / Own-site / Press) is in all four. For our wellness/skincare ICP this *is* the PR playbook — the citation mix tells a brand where to earn placements.
- B3: **Raw-response evidence layer** — every competitor lets the user open the verbatim AI answer with highlighted mentions + sources. It's the credibility layer; a metric with no visible evidence reads as a black box.
- B4: **Query fan-outs** — decomposing a prompt into the sub-queries engines actually run. Differentiated depth, but speculative ROI; defer.
- B5: **Sentiment** — universal; we deferred to V1.5. For reputation-sensitive wellness/skincare it matters more than average.
- B6: **Gap analysis as a dedicated ranked view with a "gap score"** (Peec) — we have the detector but should surface it as a first-class rankable list, not only as scorecards.

#### Lens C — Workflow & UX
- C1: **AI-suggested competitors + AI-suggested prompts at onboarding** (Peec, Otterly) — reduces cold-start friction; we have topic auto-suggest + competitor mining fallback, so parity is close.
- C2: **Shared prompt library reusable across brand reports** (Otterly) — big efficiency win for agencies running 10–20 brands (our ICP). Ours is per-brand.
- C3: **Prominent quota transparency** ("15/50", "0/100 this month") — makes capped tiers feel fair instead of punitive; cheap.
- C4: **Recommendations as a Suggested → To-Do → Archive board** — matches our scorecard-lifecycle + tasks; parity.
- C5: **Right-side slide-out drill-down drawers** preserve context vs full-page nav — good pattern to adopt in our UI build.

#### Lens D — Technical workarounds
- D1: ClickHouse OLAP tier for metrics (Peec) — see A3.
- D2: Structured-output-per-capability LLM calls (Sixthshop) — see A2.
- D3: Store raw `answer_md` + recompute metrics idempotently (Peec) — auditable, lets us change formulas without re-sampling.
- D4: Public Shopify feed no-OAuth (all) — see A6.
- D5: MCP server + public REST API as a Pro+ outbound feature (Peec, Otterly) — agent/BI access; defer to V1.5+ but design for it.
- D6: Looker Studio connector (Otterly) — BI export for agency reporting; V1.5+.

#### Lens E — Packaging & pricing
- E1: **Prompt quota is the universal metering unit** (Otterly 15/100/400, Peec /50). Ours (Standard tier prompt caps) aligns.
- E2: **Otterly price ladder: Lite $29 (15 prompts, 3 recs/wk) / Standard $189 (100) / Premium $489 (400)**; +100 prompts $99; per-engine add-ons (Gemini/AI Mode $59, Claude $109); annual −15%.
- E3: Our ladder (Standard $29 / Pro $59 / Studio $149 / Agency $299) matches at entry but **undercuts Otterly's mid/high tiers by ~2×.** Either a deliberate share-grab wedge or underpricing.
- E4: **Per-engine add-on revenue** (Menttion, Otterly) — a monetization path for our V1.5 9-LLM expansion without raising base price.
- E5: **Referral program** (Peec: friend 30% off, referrer ~$84–93) — cheap growth lever.
- E6: **Agency partner program** (Otterly, Menttion) — our Agency tier should carry white-label + shared prompt library to match.
- E7 (Searchable): **Metered on tracked prompts AND projects** (100/1, 500/10, 1250/∞) with **unlimited users on every tier**. Seat-based pricing is dead in this category. Their $125 floor for a single project leaves the entire single-brand / solo-consultant band unserved — **a wedge they cannot close without cannibalising the $400 tier their business runs on.**
- E8 (Searchable): **MCP + public API on every tier including entry** — integrations are table-stakes signalling here, not a revenue line. Confirms D21 (defer) costs us no deals, but also that shipping it wins none.
- E9 (Searchable): **Cadence is an unexploited pricing axis.** They run 756 prompts *daily*. Weekly runs on a tight prompt set produce the same decisions at a fraction of the inference cost — sell cadence as the upgrade path, since it maps directly to our COGS.

#### Lens F — Visual & information design *(new lens — added with the Searchable study)*

The existing Lens A–E taxonomy had no slot for how a product *communicates*. This lens exists because the founder's stated goal is to make ClerAEO **"more infographically strong and less content,"** and because Searchable is the field's clearest reference for it. Findings are IDed `VF#` to avoid collision with the `F#` feature IDs in §6.

- **VF1 (Searchable): The colour-annotated narrative — the single highest-value pattern in this study.** Analyst prose where every evaluative phrase is inline-underlined green (strength) or red (weakness), with a two-item legend, a provenance date, source count, and a per-model selector — sitting above a filterable **Claims table containing the same records**. Squint and it is a two-colour density chart; read it and you get specific, quotable reasons. **One data structure, two presentations: prose for the executive, table for the analyst.** This is how to become "less content" *without deleting the content* — you make the content itself scannable. Implementation is a generation-prompt change (emit `{phrase, polarity, source, model}`) plus span rendering, not a new component.
- **VF2 (Searchable): Chips, badges and favicons replace sentences.** Status is never written out — `✓ Yes`/`✗ No`, `Positive`/`Negative`, `Owned`/`Earned`/`Social`. Identity is never spelled out — their Topic Rankings grid renders ranks #1–#10 using **only brand favicons**, own brand ringed green, so you read your competitive position across ten ranks without reading a single word. *A logo is recognised faster than a word is read.*
- **VF3 (Searchable): Three-tier status vocabulary, never binary** — `Leading`/`Competitive`/behind, `Critical`/`Developing`/healthy. A two-colour system codes every non-win as failure and users stop trusting it; **the amber tier is what makes the green mean something.**
- **VF4 (Searchable): One hero metric per panel, number set large and *outside* the chart**, with a signed+coloured delta beside it (and an en-dash, not `0.0%`, when flat). The chart never contains the answer — it contains the *shape* of the answer. A user who reads only the hero numbers has a complete status report.
- **VF5 (Searchable): Tint the numeric tables you already have.** Their Position Distribution and Topic Rankings are technically tables with background-tinted cells. **The cheapest possible upgrade from "table" to "visualization" — a CSS function, no chart library.** They used this twice specifically to *avoid* building more chart types. Ship the ramp legend with an explicit direction note when the scale is inverted ("Lower position is better").
- **VF6 (Searchable): Fit-to-purpose chart vocabulary, not one type reused** — 13 forms, each chosen because its geometry makes the specific comparison pre-attentive (funnel taper makes a starved stage self-evident; treemap encodes volume *and* performance in one mark). **For ClerAEO the lesson is the principle, not the count: build 4 forms in V1, prefer a tinted table for the 5th.**
- **VF7 (Searchable + Peec C5): Drawers over navigation.** Detail opens as an overlay with the parent dimmed behind, internal breadcrumb, deep-linkable URL. The information-design payoff is the real point: **because drill-down is free and context is never lost, top-level views are permitted to be sparse.** We cannot reach "less content" on the dashboard without a cheap place to put what we removed. Upgrades C5 from a UI nicety to an architectural decision to make *before* building screens.
- **VF8 (Searchable): Card subtitle = the metric's definition; card footer = the sample size.** Two lines of grey micro-copy per panel ("Where brands appear in AI responses"; "684 prompts · 15,720 responses"). In a category where metric names are not yet standardised, this **replaces a glossary and most "how is this calculated?" support** — and the sample size is what makes a small player's numbers credible.
- **VF9 (Searchable): Density inversion.** Near-empty onboarding (one question per screen, no app chrome, huge margins) → dense dashboards once the user is productive. **Maximum focus while deciding, maximum information while working.** The whitespace is affordable only because the system pre-did the work (auto-detected brand, suggested competitors).
- **VF10 (Searchable): Agent output as a structured analyst report, not a chat blob** — every load-bearing claim bolded so a skim of the bold alone carries the argument, followed immediately by priority-ranked tables, with process collapsed behind `Worked for 1m 49s`. *A wall of unbolded model output is exactly the "too much content" failure we're trying to escape.*
- **VF11 (counter-lesson — do better than Searchable):** (a) they use their **brand accent as their negative colour**, so a rising visibility line reads as alarming for one beat — pick a brand-independent hue for primary trend series; (b) their heatmaps encode magnitude **only in hue** on a red↔green ramp, the worst case for deuteranopia — add a saturation or weight step so the colour field is readable to everyone.
- **VF12 (Searchable): Paywall placement is information design too.** Six steps, ~95 seconds: URL → brand name (`Tab`-to-accept ghost suggestion) → reach A–E → scanning → competitors (8 suggested favicon chips, 3 required + 2 optional) → **"Running your first report" showing the user's own logo** → *then* the plan screen. Every step before the ask is a competence demonstration. **Also: `Continue` disabled-until-valid is their only validation UI — no inline errors, no red borders. That removes an entire class of error-state design work from V1.**

#### Lens G — Platform incumbency *(new lens — added with the HubSpot AEO study)*

Lens A–F assume a standalone competitor. HubSpot is a **platform incumbent shipping AEO as a feature**, which is a different threat model and needs its own slot.

- **G1: Their moat is distribution and inherited data, not depth.** ICPs and Products/Services auto-populate from HubSpot's shared `brand identity` object; the customer never enters them. **This is structural and uncopyable — we have no CRM to inherit from. Do not try.** The correct response is to compete where their constraint binds, and on brands not already on HubSpot (which, for India-first D2C wellness/skincare, is most of them).
- **G2: They built almost nothing, and that is the lesson.** Charts run on HubSpot's *generic* reporting/dataset engine; `See AI summary` is prompt-templating over the pre-existing Breeze Assistant; taxonomies are inherited. **The ClerAEO-scale analogue is to route every future qualitative surface through the already-built Brief Generator helper** rather than opening a new AI cost line — see the Improvement Study §7.
- **G3: Recommendation depth is our differentiator, now with proof rather than assertion.** Two separate pairs of HubSpot's net-new-content recommendations carry **byte-identical primary and secondary keyword sets** — keywords are generated per intent-cluster, not per item, and 16 recommendations collapsed to roughly 4 underlying clusters. FR-11 instructs leading with recommendation depth; this is the evidence for that claim.
- **G4: The highest-value half of their engine has no tooling.** Outreach was **11 of 16 recommendations and growing fastest**, was the best-evidenced type, and ships with no email draft, no contact lookup, no sequence handoff — in a product that owns a CRM one module away. **The clearest product opening in the whole study.**
- **G5: Their loop is theatre, which validates FR-5.** `Track URL` is a manual paste-back with no automatic attribution, against prompts sitting at 0% visibility — no baseline for a lift measurement to move against. Demoting our attribution to a leading indicator over a 60–90 day window is what keeps ours from becoming the same.
- **G6: A richer citation taxonomy is available for free.** 7 channel types (Affiliate, **Competitor**, **Peer**, Earned, Owned, Review Site, UGC) and 12 content types, with definitions leaked verbatim. `Competitor`-as-channel is a pure join against a table we already maintain — no classifier risk, no LLM, no running cost — and it converts the citation table into a competitive-displacement list.
- **G7: Evidence floors must suppress, not merely label.** HubSpot fires recommendations off 1–4 citations, rests one entirely on **n=1**, and shipped one whose stated evidence table rendered **zero rows**. Row 66 gives us confidence *tiers* — which would label that Low and ship it anyway. Since D15/FR-11 stake the product on recommendation depth, one visibly hollow scorecard costs more than the ten good ones beside it earn.
- **G8: India localisation moves from plausible to demonstrated (F5).** A **US publisher surfaced as an outreach target for an India-only brand** whose own Location filter had India enabled and the US greyed out. A live incumbent failure on our exact beachhead.
- **G9: "Being finished" is a real wedge.** Beta badge, raw enum leakage in the UI (`Owned_content`, unlocalised), a copy typo, blank table rows, a 13-vs-11 count mismatch, and evidence tables rendering zero rows — all in the incumbent's shipped product.

### 5. Tagged Decisions (advisory)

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
| D25 | **Paywall-after-value onboarding** (≤2 min, plan screen only after first report is running) | ADD | **V1 — week 1** | VF12, Searchable |
| D26 | **Colour-annotated narrative + backing claims table** for all qualitative output | ADD | V1 | VF1, Searchable |
| D27 | **Cell-tint all numeric grids** (one `cellTint()` helper, no new chart components) | IMPROVE | **V1 build — do first** | VF5, Searchable |
| D28 | **`<MetricPanel>` template** — hero number outside chart, delta chip, definitional subtitle, footer sample size | IMPROVE | V1 build | VF4/VF8, Searchable |
| D29 | **Favicons as identity anchors**; chips replace status sentences; three-tier vocabulary | IMPROVE | V1 | VF2/VF3, Searchable |
| D30 | **Drawers over navigation** — decide before building screens, not after | IMPROVE | **V1 build — architectural** | VF7, Searchable + Peec C5 |
| D31 | **Auto-detect brand + suggest competitors as favicon chips**; `Continue` disabled-until-valid as the only validation UI | ADD | V1 | VF12, Searchable |
| D32 | **Proposed-prompt backlog as a standing upgrade lever** (Selected/Deselected/Discard — nothing deleted) | ADD | V1 | Searchable §2.5 |
| D33 | Build **4 chart forms in V1**, not a full vocabulary; prefer a tinted table for the 5th | KEEP/CUT | V1 | VF6, Searchable |
| D34 | Nullable `workspace_id` on core tables now, so agency multi-tenancy is a migration not a rewrite | IMPROVE | V1 build | Searchable §4.7 |
| D35 | **Sell cadence (weekly → daily) as the upgrade axis**, not just prompt volume | RE-TIER | founder call | E9, Searchable |
| D36 | Consider a sub-$50 single-brand tier below Searchable's $125 floor | RE-PRICE | founder call | E7, Searchable |
| D37 | Server-log / AI-traffic ingestion — **still Beta even at Searchable's scale** | CUT/DEFER | V2 | Searchable §4.2 |
| D38 | Shopping / product-carousel visibility | CUT | — | Searchable §4.2, off-thesis unless ecom ICP |
| D39 | Agency Pitches / Convert-to-Client motion | DEFER | V1.5+ | Searchable §4.2 (but see D34) |
| D40 | **Add `Competitor` + `Affiliate` channel types** to the built citation classifier | ADD | **V1** | G6, HubSpot |
| D41 | **Per-recommendation thumbs up/down captured from day 1** — row 75 ML ranker is Parked-V2 "needs 3 months feedback data" and nothing collects it | ADD | **V1** | G3, HubSpot |
| D42 | **Evidence floor that suppresses sub-threshold recs**, not just labels them | ADD | **V1** | G7, HubSpot |
| D43 | **Citation Outreach rec type** (9th) — close the loop HubSpot leaves open | ADD | V1.5 (V1 if it rides row 110 unchanged) | G4, HubSpot |
| D44 | **`engine_set_version` on every sample** — FR-2's 4→9 transition otherwise breaks M12 + FR-5 comparisons | IMPROVE | **V1 build — architectural** | Improvement Study §4.3 |
| D45 | **Fix the `$2/workspace/mo` brief cap** — collides with 10-brand Agency at $3.50–5.00 | IMPROVE | **V1** | EXPENDITURES vs FR-3 |
| D46 | **Variance-adaptive per-prompt sampling cadence** — preserves P7's daily promise, est. −25–30% sampling | IMPROVE | V1.5 (instrument in V1) | Improvement Study §5 |
| D47 | **Intra-workspace prompt/sample dedup** — targets the sub-floor Studio/Agency tiers | IMPROVE | V1.5 — argue to pull forward | Improvement Study §5 |
| D48 | **Close D8 in favour of P12** — HubSpot runs AEO analytics on a generic reporting engine, no bespoke OLAP at incumbent scale | CUT | V1 build | G2, HubSpot |
| D49 | **Uphold LM10 (grayscale) — reverse D27 cell-tinting** — VF11b's accessibility lesson supports the locked decision | KEEP | V1 | Searchable VF11b |
| D50 | Do NOT adopt ICP / buyer-journey segmentation | CUT | — | G1, HubSpot `[GAP]` |
| D51 | Do NOT build a per-view AI summary surface — per-view LLM spend has no natural quota surface | CUT | — | G2, row 225 already V1.5 |

### 6. ⭐ Must-Have V1 Feature Suggestions (study × pain points × ICP)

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
| F8 | **Paywall-after-value onboarding (≤2 min)** — URL → auto-detected brand → reach → scan → suggested competitors → "your first report is running" → *then* plan | Searchable's is ~95s and ends with the user's own logo on a running-report card before any price is shown. For a pre-launch product with zero brand trust, this is the difference between a trial start and a bounce. **Almost entirely sequencing, not new capability** — and it forces the auto-detect work that also improves cold-start quality. | LOW | High |
| F9 | **Colour-annotated narrative + claims table** (strengths green, weaknesses red, inline, above a filterable table of the same records) | The founder's explicit goal is "more infographic, less content." This is the one pattern that delivers it *without deleting content* — the prose becomes skimmable as a two-colour density chart while staying quotable. Also makes an LLM summary read as evidence rather than filler, because the table underneath is the receipts. Pairs directly with F6 (sentiment). | LOW | High |

Rationale summary: **F1–F4 are cheap credibility/parity fixes** with no thesis conflict — they make V1 look like a complete, trustworthy tool. **F5 is ICP-critical** — India-first is the whole beachhead. **F6–F7 are higher-cost judgment calls** flagged for the founder (F6 is a V1.5→V1 pull; F7 is an Agency-tier efficiency play).

Timeline-gate check: F1–F4 pass the 6–8 week narrow-launch test easily (all LOW). F5 is non-negotiable for the launch market. F6/F7 default to "founder decides" — if either threatens the timeline, F6 stays V1.5 and F7 ships to Agency tier only.

### 7. Confirmed / Inferred / Recommendation / Open

> ⚠️ **`06_Competitive_Improvements.docx` is now STALE.** It is a DOCX rendering of this file from before the Searchable study. It does not contain the Searchable profile, the Searchable column in §3, Lens F (VF1–VF12), decisions D25–D39, or features F8–F9. Regenerate it from this file before circulating.

Confirmed (from the five teardowns): route maps, feature surfaces, engine sets, metric definitions, and — for Otterly and Sixthshop — exact pricing and JSON schemas. Sixthshop's simulated-estimate model and per-capability structured-output pipeline are directly documented; Peec's Postgres+ClickHouse split is confirmed by observed `/clickhouse/get` endpoints.

Inferred: cross-competitor cost magnitudes (we see approaches, not their bills); that our higher tiers undercut Otterly (list-price comparison, not their unit economics).

Recommendation (ours, advisory): adopt F1–F5 into V1; treat F6/F7 as founder calls; adopt the ClickHouse/structured-output/idempotent-recompute engineering patterns; keep real sampling + rec depth + honest attribution as the differentiators; hold the narrow connector footprint.

Open questions for the founder: (1) SoV and source-classification into V1 — confirm? (2) Basic sentiment: V1 or hold at V1.5? (3) Shared prompt library: Agency-tier V1, or V1.5? (4) Pricing: raise Studio/Agency toward Otterly's $189/$489, or hold the low wedge deliberately? (5) India localization depth for V1 launch — which local citation sources matter most for wellness/skincare? **(6) Do F8 (paywall-after-value onboarding) and F9 (colour-annotated narrative) go into V1? Both are LOW cost and directly serve the "infographic-strong" goal — recommendation is yes to both. (7) Is D27 (cell-tint all numeric grids) accepted as a week-one build task, given it improves every screen shipped after it? (8) D30 (drawers over navigation) must be decided *before* screens are built — retrofitting is expensive; confirm now. (9) Cadence-as-upgrade (D35) and a sub-$50 tier (D36) both target the band beneath Searchable's $125 floor — pursue, or stay upmarket?**

Searchable-specific unknowns that would change the above: whether their first report is actually complete at "Go to dashboard" (the whole paywall-after-value case rests on the first view being non-empty); what is inside their never-opened `Opportunities` (badge 36), `Content`, `Site Health`, `Issues` surfaces; and **whether the visual patterns in Lens F hold up at V1 data density — every screenshot came from a 756-prompt workspace, so heatmaps, treemaps and rankings should be mocked at ~40-prompt density before we commit to them.**


<div></div>

---

# PART II — Improvement & Optimization Study — cost model, gaps, phase placement

---

## ClerAEO — Improvement & Optimization Study

**Date:** 2026-07-20
**Sources mined:** Searchable teardown (754 lines) · HubSpot AEO teardown (515 lines)
**De-duplicated against:** `ClerAEO_Baseline_Index_2026-07-20.md` — all 253 tracker rows, DECISION_LOG (P/V/M/LM/TV + FR-1→FR-13), existing study D1–D39 / F1–F9 / Lens A–F, and EXPENDITURES.md actuals

> **Advisory only.** Nothing here edits `ClerAEO_Feature_Tracker.xlsx` or `DECISION_LOG.md`. Every rejection cites the row or decision ID that already covers it.
> **Cost authority: FR-3 / FR-4 only.** The old $5.50 / 81%-margin figures and decision **P20** are repudiated "fiction" and are cited nowhere except to name them as dead.
> **Phase rule:** V1 only if genuinely near-zero build cost (protects FR-13's 6–8 week narrow launch).

---

### 1. The number that governs everything

Cross-reading EXPENDITURES against FR-3 produces one figure that should frame every decision below:

> **All ten built features together cost ~$0.43–0.61 per brand per month. FR-3 puts post-optimization Pro COGS at ~$10–11.**
> **Features are 4–6% of COGS. Sampling and infrastructure are the other 94–96%.**

Build-up from EXPENDITURES actuals: briefs $0.35–0.50 + Prompt Intelligence $0.05–0.08 + GEO audit ~$0.03 + amortized onboarding ~$0.00. **Six of the ten features are $0 — fully deterministic.**

Two consequences:

1. **There is almost no fat left in the features.** The Brief Generator is already lazy, output-capped, truncation-guarded, ~90% input-cached (confirmed live) and hard-capped. Squeezing it further chases 4% of COGS.
2. **Every cost lever that matters attacks sampling volume.** FR-4's eight commitments all point there. Anything additional must too.

**Derived budget line:** Agency is $299 at ~$82 post-optimization (73%). The 50% floor puts the COGS ceiling at ~$149.50 — about **$67.50 of slack across 10 brands**. New recurring spend above **~$5/brand/month drives Agency to the floor**; **~$1/brand/month is the comfortable budget.** Briefs already consume ~10% of that.

---

### 2. Executive summary — the five things worth acting on

**1. Variance-adaptive sampling — the only large cost lever left, and it funds everything else.**
Track per-prompt result variance; prompts whose rank/mention set is unchanged over N days drop to alternate-day sampling, volatile prompts keep full cadence. **Invisible to the user — P7's advertised daily cadence is preserved.** If 50–60% of prompts are stable, sampling falls ~25–30%: Pro ~$10–11 → **~$7.50–8.25**, Agency ~$82 → **~$60**. This is additional to FR-4 (which cuts cadence uniformly *by tier*; this cuts it *per prompt, by measured variance*). *Magnitude estimated — the stability ratio is unmeasured in ClerAEO data.*

**2. Two live defects worth fixing before launch.**
- **The `$2/workspace/month` brief cap collides with Agency.** 10 brands × $0.35–0.50 = **$3.50–5.00 against a $2 cap.** The cap binds mid-month and briefs stop — on the tier paying $299. Not a saving; a silent product failure.
- **`engine_set_version` is unclaimed.** FR-2 takes V1's 4 engines to V1.5's 9. `llm_coverage` is 0.20 of the composite (V1), so the engine set changing silently shifts every score across the boundary — while M12 (14-day W/W) and FR-5 (60–90 day attribution) both compare across it. A column now; a history reset or a silent scoring discontinuity later. **This is the exact analogue of D34 and nobody has claimed it.**

**3. The `Unbranded` toggle — the strongest single new capability.**
A boolean excluding brand-name prompts, recomputing the hero number. On Searchable it moves **24.7% → 11.1%**. Deterministic (matches the alias JSON, row 6 / V7), no LLM call. The alias list is already locked V1. Shipping the *honest* number as a toggle is a positioning asset against every competitor quoting the flattering one — and it doubles as a cost-routing key (§4.3).

**4. A Citation Outreach rec type — close the loop HubSpot leaves open.**
HubSpot's Outreach recommendations were **11 of 16 and growing fastest**, were the best-evidenced half of their engine, and have **zero tooling** — in a product that owns a CRM with sequences one module away. Half the build is already V1: row 59 (Citation Gap detector) fires the trigger, row 110 supplies per-rec-type brief framing. For D2C wellness/skincare, "here is the listicle, here is the angle" *is* the job.

**5. Two conflicts resolved, one in your favour.**
- **D8 (ClickHouse) vs P12 (Postgres + pgvector) → close it for P12.** New evidence: HubSpot runs AEO analytics on their *generic* reporting engine with no bespoke OLAP tier, at incumbent scale. Saves an estimated **30–40 h** plus ongoing ops.
- **D27/VF5 cell-tinting vs LM10 (grayscale only) → LM10 was right.** The Searchable teardown's own accessibility lesson (VF11b — hue-only magnitude encoding is the worst case for deuteranopia) argues *for* LM10. **This corrects a recommendation in the earlier study.**

---

### 3. Your pricing scenario: Standard → 40, Pro → 80

Asked directly during this study; answered here because §1 changes the reading.

#### Derived cost model

FR-3 gives two grounded points (post-FR-4):

```
Standard: 15 prompts × 1 sample/day  → ~$4–5
Pro:      30 prompts × 2 samples/day → ~$10–11

F + (15 × 1)s =  4.50
F + (30 × 2)s = 10.50
→ s ≈ $0.133  per prompt, per daily sample, per month
→ F ≈ $2.50   fixed per brand/month
```

#### The scenario

| | Prompts | Sampling | New cost | Revenue | New margin | vs now |
|---|---|---|---|---|---|---|
| **Standard 15 → 40** | 40 | 1×/day | **~$7.85** | $29 | **~73%** | 84% → 73% ✅ |
| **Pro 30 → 80** | 80 | 2×/day | **~$23.85** | $59 | **~60%** | 81% → 60% ⚠️ |

**Standard at 40 is comfortable** — ~13 points above the floor. It also resolves a live discrepancy: `lib/plan.ts` already ships **Standard 20 / Pro 40**, contradicting P3/P4's 15/30. Going to 40 makes the code the intent rather than a bug.

**Pro at 80 lands exactly on the floor.** 60% is the *top* of FR-3's "50–60% minimum" — no headroom for a model price change or Perplexity's un-batchable flat fee moving. **Recommend 60–64 (≈$19, ≈68%) rather than 80.**

#### Three things that matter more than the arithmetic

**a) Without FR-4's optimizations, both are non-viable.** Same model on unoptimized figures (s≈$0.267, F≈$7): Standard@40 → ~$17.70 = **39%** ❌; Pro@80 → ~$49.70 = **16%** ❌. Raising caps makes FR-4 a **hard ship-blocker**.

**b) Variance-adaptive sampling (§2.1) can fund the increase.** A 25–30% sampling cut roughly offsets Standard 15→40. **Sequence it: ship the optimization, then raise the cap.** These are the same lever pointed in opposite directions.

**c) It compresses the ladder and may cannibalise Studio.**

| Tier | Prompts | Price | $/prompt |
|---|---|---|---|
| Pro @ 80 | 80 | $59 | **$0.74** |
| Studio | 5 × 30 = 150 | $149 | $0.99 |

Pro becomes better value per prompt than Studio. Fine if Studio sells on *brand count*; a problem if it sells on capacity. **Also check the raise doesn't propagate** — P5/P6 define Studio/Agency as 5 and 10 brands × 30 prompts; at 5×80 Studio breaks badly.

---

### 4. New capability gaps — with phase placement

#### 4.1 V1 (near-zero cost)

| # | Capability | Why | Cost | Source |
|---|---|---|---|---|
| 1 | **`Unbranded` toggle** on the headline metric | Honest-broker differentiator; alias list already V1 (row 6/V7) | LOW-MED, $0 running | Searchable |
| 2 | **`Competitor` + `Affiliate` channel types** | `Competitor` is a pure join against a table we already maintain — no classifier risk, no LLM. Converts the citation table into a competitive-displacement list. India D2C: affiliate/comparison directories are a distinct PR motion | LOW, $0 | HubSpot |
| 3 | **Per-recommendation thumbs up/down, from day 1** | Row 75 (ML ranking) is Parked-V2 with the stated reason "needs 3 months feedback data." **Nothing collects it.** One boolean in V1 is what makes V2 possible on schedule — and under FR-12 a narrow-ICP corpus of accepted-vs-rejected recs is exactly the moat a narrow ICP should produce | LOW, $0 | HubSpot |
| 4 | **Evidence floor that *suppresses*, not just labels** | HubSpot fires recs off 1–4 citations, rests one entirely on **n=1**, and shipped one whose evidence table rendered **zero rows**. Row 66 gives confidence *tiers* — it would label that Low and ship it anyway. Since D15/FR-11 stake the product on recommendation depth, one hollow scorecard costs more than ten good ones earn | LOW, $0 | HubSpot |
| 5 | **Forward-only change semantics + amber callout** | Becomes load-bearing the moment alias capture ships: users add aliases *after* data exists and expect a backfill we don't do. Without the note it reads as a bug in the core metric | LOW, $0 | HubSpot |
| 6 | **Run-schedule transparency** (`Last run` / `Next run` + raw-answer preview) | V4/V6 lock 2×/day at split 6am/6pm UTC — we're *more* frequent than most rivals and prove it nowhere. Freshness is free to display | LOW, $0 | HubSpot |
| 7 | **Alias capture as a collapsed disclosure in onboarding** | Row 6/V7 lock the alias column; nothing says *where it gets populated*. An empty alias list silently degrades brand detection (row 11/V14). India-market brands routinely have spelling variants | LOW, $0 | Searchable |
| 8 | **Per-URL influence strip + scraped page body in the drawer** | Both ingredients already on disk — Feature 3's citations + Feature 4's Playwright bodies, deduped per content hash (FR-4 #8). "This listicle drives 17 of your citations across 70 prompts" is what a brand forwards to its PR agency. Costs a read, not a pipeline | LOW, $0 | Searchable |
| 9 | **`Brand mentioned` + `Competitors mentioned` as citation columns** | Two booleans. Independently corroborated by both teardowns as *separate facts* — cheap now, expensive to retrofit if collapsed into one flag | LOW, $0 | Both |
| 10 | **Per-topic `active \| proposed` counts as a coverage gap** | A topic reading `0 \| 30` is an arithmetic gap — no detector, no LLM. Turns D32's backlog into an analytical surface for one `GROUP BY` | LOW, $0 | Searchable |
| 11 | **Run-level evidence pagination** (`Run 1 of N` + per-run mention chip) | V4 locks 2 samples/day — inter-sample variance *is* the story. "You appeared in 1 of 2 samples today" is materially different from a rolling average | LOW, $0 | HubSpot |
| 12 | **Strip LLM artifacts before storing generated text** | HubSpot ships product descriptions containing residual `[1][2][4]` citation markers. Feature 1 writes Haiku output straight into stored records; row 44/TV2 does the same for topics. **A live bug class in our exact code path**, and the first thing a new user reads | LOW, $0 | HubSpot |
| 13 | **Instrument week-4 / week-12 return rate** | AI-visibility tools risk "check once, panic, never return." FR-11's design-partner cohort is where this is cheap and decisive | LOW, $0 | Searchable |
| 14 | **Instrument scorecard actioned-rate** | HubSpot went 13 → 16 recs overnight with **New at 100%**. Rows 68/70/72 cap and expire the queue but nobody reads the rate. If archive-rate climbs while fixed-rate doesn't, the recommender is producing noise | LOW, $0 | HubSpot |

#### 4.2 V1.5

| Capability | Why deferred | Source |
|---|---|---|
| **Citation Outreach rec type** (9th type) | MED build — new rec type + framing entry + evidence schema. Marginal running cost (one more Sonnet brief on the lazy path). Per FR-6, Pro+ only. **Promote to V1 only if it rides row 110's framing table unchanged** | HubSpot |
| **Content type as a second orthogonal taxonomy** (12 values) | Feature 3 classifies the domain's *channel*; nothing classifies the page's *form*. The cross-tab makes a Content Gap rec specific. LOW-MED if rule-based; **not LOW if you reach for an LLM pass** | HubSpot |
| **Owned-domain citation rate vs competitors** | Distinct from SoV (mention-based). Answers "am I winning because engines read *me*, or because someone writes about me?" — which selects between an On-Page Rewrite and an Outreach rec | HubSpot |
| **Persistent setup-completion nudge** | Collection mechanism for deferred onboarding fields. **Design correction from HubSpot:** their `Learn AEO` sat at **0/11 on a 28-day-old account** — a generic education checklist gets ignored. Ours only earns its place if it tracks fields that visibly degrade a number the user cares about | Both |
| **Position Distribution — rank buckets, not a mean** | M5 reports Avg Position to one decimal over a skewed small sample. Distribution is the honest form, pure SQL. **Ship grayscale** per LM10 | Searchable |
| **Bulk CSV prompt import** | Agency-ICP friction: onboarding 5–15 brands one prompt at a time. Row 144 covers export, not import | HubSpot |
| **`Recommendations` count column on the prompts table** | Shows which prompts are *productive*. Different axis from row 215 | HubSpot |
| Global `⌘K`; saved-view strips; Head-to-Head with `Known for` chips | Each needs real indexing, persistence, or an LLM pass | Both |

#### 4.3 Architectural — decide now, cheap now / expensive later

| # | Decision | Why now |
|---|---|---|
| 1 | **`engine_set_version` on every sample** | FR-2's 4→9 engine transition silently shifts `llm_coverage` (0.20 of the composite). M12 and FR-5 both compare across the boundary. **Unclaimed; the direct analogue of D34** |
| 2 | **Alias-match decisions stored as forward-only facts** | If brand detection is recomputed against the *current* alias list, adding one alias retroactively rewrites history and corrupts every W/W and attribution comparison |
| 3 | **Mention and Citation as separate stored facts** | Both teardowns model them separately. Cheap if decided now, expensive to retrofit |
| 4 | **Citation facts at URL granularity, domain derived** | Per-URL influence (§4.1 #8) is impossible to build retroactively if facts land at domain granularity. ⚠️ **Could not determine current granularity from the docs — verify** |
| 5 | **Persist per-brand identity colour at competitor-add time** | If computed by index, adding one competitor reshuffles colours in every historical agency report |
| 6 | **`is_branded` stored at prompt-create** | Serves both the display toggle (§4.1 #1) and cost routing (§5.3) |

---

### 5. Cost & efficiency optimizations — additional to FR-4's eight

| # | Optimization | Mechanism | Est. saving | Build | Additional to FR-4? | Phase |
|---|---|---|---|---|---|---|
| 1 | **Variance-adaptive per-prompt cadence** | Stable prompts → alternate-day; volatile keep full cadence. **P7's daily promise preserved** | Pro $10–11 → **~$7.50–8.25**; Agency $82 → **~$60** *(est.)* | MED | **YES** — FR-4 #2/#3 cut by tier; this cuts per prompt by measured variance | V1.5 (measure in V1) |
| 2 | **Intra-workspace prompt/sample dedup** | Within one Studio/Agency workspace, one sample serves all brands in a vertical — mentions of every brand are extracted from the same response | Agency $82 → **~$60–66** *(est.)*, compounds with #1 | MED | **PARTIAL** — FR-4 defers *cross-customer* dedup; this is a strictly narrower single-tenant subset, so no data boundary is crossed. **Targets exactly the two tiers that break the floor** | V1.5 — argue to pull forward |
| 3 | **`is_branded` as a cost-routing key** | Branded prompts are near-deterministic and least informative → reduced cadence. Piggybacks the column §4.1 #1 already adds; marginal build ≈ 0 | ~10–15% of sampling *(est.)* | LOW | **YES** — FR-4 has no content-aware lever | V1 (store) / V1.5 (route) |
| 4 | ⚠️ **Verify one-response-many-brands extraction** | If sampling runs per-brand-per-prompt *including competitors*, competitor tracking multiplies sampling ~8×. If one response is parsed for all tracked brands, it's free | **Not a saving — a verification.** If the wasteful shape exists, correcting it is the largest single lever in this document | LOW to check | **YES** | **V1 — check this week** |
| 5 | **Brand Kit as the shared cached prefix for every generation call** | Route onboarding suggestions, topic auto-suggest (TV2) and prompt generation through the Brief Generator's confirmed ~90%-cached prefix instead of assembling context each time | ~$0.02–0.03/brand/mo. Real value is build-effort and consistency | LOW | **YES** — and does **not** violate FR-4 #7, which removes the caching claim from *sampling* math; this is *generation* | V1.5 |
| 6 | **Fix the `$2/workspace/month` brief cap** | Agency = 10 × $0.35–0.50 = **$3.50–5.00 vs a $2 cap** | **Correctness fix.** Per-brand raises Agency briefs to ~$5/mo — still ~6% of $82 COGS | LOW | **YES** | **V1** |
| 7 | **Restate P16's scope** | P16 isn't wrong, it's mis-scoped. Caching ON for generation; excluded from all sampling math | $0 | ZERO | Housekeeping on an authority conflict | V1 |

---

### 6. Build-effort reductions — an estimated 80–120 h

Anchored to observed EXPENDITURES rates (panels 3–4 h, API routes 1–1.5 h, libs 2.5–5 h, migrations 3–5 h). **Hours are estimated.**

| Subtraction | Evidence | Est. saved |
|---|---|---|
| **Close D8 in favour of P12 — no ClickHouse tier** | HubSpot runs AEO charts on their generic reporting engine, no bespoke OLAP, at incumbent scale | **30–40 h** + ongoing ops |
| **No agent/chat mode — reserve the shape only** | "A bad agent is worse than none… confident, wrong, unfalsifiable prose" on thin data | **20–30 h+** |
| **No ICP / buyer-journey segmentation dimension** | HubSpot: **5 of 6 ICPs and 4 of 5 products greyed for lack of data**; their own teardown marks it `[GAP] — do not adopt` | **10–15 h** |
| **Ship no settings surface** — brand, competitors, billing link only | Not one settings screen in 17 minutes of enterprise demo. Also pre-empts rows 84, 231, 194, 152, 77 | **8–12 h** + 5 deferred rows never argued about |
| **No per-view AI summary surface** | HubSpot explicitly: don't copy it — theirs is free only because Breeze already existed | **6–10 h** + avoids the §8.1 trap |
| **No location/geo UI — a country selector, not a map** | 3 of 4 locations greyed *in a live account*; row 16 already Parked V2 | **5–8 h** |
| **Extend the shared workspace-data loader to all routes** | Feature 5's loader took 1.5 h and refactored 2 routes | **1–2 h per new feature**, compounding |
| **Hold the 4 V1.5 rec types deferred** | HubSpot's 16 recs collapsed to ~4 clusters with byte-identical keyword sets — rec-type *count* without distinctness produces duplicate output | Removes the temptation |

---

### 7. Reuse-instead-of-build — the ClerAEO-scale analogue

HubSpot's central lesson is that they built almost nothing. Three answers at our scale:

| Would otherwise build | Already have | Why it works |
|---|---|---|
| **A metric store / OLAP tier (D8)** | Postgres + pgvector (P12) + the shared workspace-data loader | An incumbent with unlimited budget wrote dataset definitions over existing infrastructure rather than building a tier |
| **A new AI backend for every qualitative surface** — the colour-annotated narrative (VF1/D26/F9), "Why is this?" (row 225) | `generate-text` + prompt caching + 2K cache floor + output caps + truncation retry + cost cap + refund (Feature 6, built) | VF1 is a generation-prompt change emitting `{phrase, polarity, source, model}` plus span rendering. Routed through the built helper it inherits ~90%-cached economics ($0.009–0.02/call). **The study's highest-value pattern becomes near-free** |
| **Re-collecting brand context per feature** | The structured **Brand Kit** (Feature 6, built) | We have no CRM to inherit from — both teardowns say don't try. But we built our own shared brand-identity object and use it for exactly one consumer. Make it canonical |
| **A second crawl path for competitor scraping** | Self-hosted Playwright (row 98) + content-hash dedup (FR-4 #8) | Content already on disk; a read, not a pipeline |
| **An embedding budget for V1.5 clustering** | Vectors already computed per content hash | Rows 52 and 76 need a query, not a pipeline |

---

### 8. Cost traps to avoid

**8.1 Per-view LLM spend breaks the capping model.** Every current LLM cost is per-*artifact* — per brief, per audit, per discovery run — and each is therefore cappable, and capped. A `See AI summary` button is per-*view*: it scales with engagement, has no natural quota surface, and throttling it punishes your most engaged customers. **The trap is the cost shape, not the unit price.**

**8.2 ⚠️ The V1.5 9-LLM expansion does not fit inside current pricing.** Sampling is ~94–96% of COGS and roughly linear in engine count. Agency from 4 → 9 engines moves ~$82 toward **~$180+**, i.e. 73% → **~40%, below FR-3's floor.** FR-3's rule therefore *forces* the outcome: either per-engine add-ons (D23/E4, currently optional upside) become **mandatory pricing structure**, or V1.5 base prices rise. **This needs deciding before V1.5 scope is committed.** *Linearity assumption stated.*

**8.3 Corpus scale as a credibility play.** At our implied ~$0.35/prompt/month, Searchable's 756 prompts ≈ **$250–270/brand/month**. Covered as a positioning trap already; the arithmetic makes it non-negotiable.

**8.4 A reassuring counter-finding.** Searchable's Pro is 100 prompts at $125. At ~$0.35/prompt/month that's ~$35 COGS on $125 ≈ **72%** — the same band as FR-3's post-optimization tiers. **The wedge against them is pricing and packaging, not cost structure.** *Inferred; their engine count and sample frequency differ.*

---

### 9. Potential game-changers — with honest confidence

| Idea | What would have to be true | Confidence |
|---|---|---|
| **Citation Outreach as a closed loop** — detect the gap, generate the pitch angle, and (V2) hand to email | That D2C brands will act on a pitch angle without contact data. HubSpot proves the *demand* (11 of 16 recs) and proves nobody serves it | **Med-High.** Strongest candidate. Half the build already exists |
| **Variance-adaptive sampling as a structural cost advantage** | That 50–60% of prompts are genuinely stable week-to-week. **Unmeasured.** If true, it's a 25–30% COGS advantage that competitors running uniform daily cadence can't match without rebuilding | **Med.** Measure in V1 before betting on it |
| **The narrow-ICP feedback corpus (FR-12 + §4.1 #3)** | That accepted-vs-rejected recommendation labels for India D2C wellness accumulate fast enough to train a ranker nobody else can. Row 75 assumes this data exists; today nothing collects it | **Med.** Cheap to start, compounding, unprovable for months |
| **"40 prompts that matter, chosen from 400"** | That buyers value curation over volume. Already true in the product (Feature 10's 5-source composite + ≥0.90 semantic dedup); it's just not shown | **Med.** Converts an economic constraint into positioning |

---

### 10. Explicitly NOT recommended

| Don't | Why |
|---|---|
| **Copy the AI-summary / "Understand this chart" surface** | Free for HubSpot only because Breeze pre-existed. For us it's a new LLM cost line summarising a table the user can already read. Row 225 already holds it at V1.5; row 218 locks zero-net-new-LLM-cost for free features |
| **Adopt ICP / buyer-journey segmentation** | Marked `[GAP]` — unverified. Available evidence points cosmetic (5 of 6 ICPs greyed for lack of data). Their real advantage is *inheritance* from a shared CRM object — structural and uncopyable. Replicating means **asking**, which is the onboarding friction D25/F8/VF12 exist to avoid |
| **Cell-tint numeric grids (D27/VF5)** | **Conflicts with LM10 (grayscale only) — and LM10 is right.** VF11b's accessibility lesson supports the locked decision. Corrects the earlier study |
| **Free-form `Groups` as a second prompt tagging axis** | Conflicts with TV4 (one topic per prompt in V1). Row 53 defers multi-tagging to V1.5. Notably it was **empty** in HubSpot's own account |
| **Session replay** | Cost and privacy overhead pre-launch; worse for an India-first D2C ICP handling brand data |
| **Build all 13 chart forms** | D33's four + tinted tables is correct. Their variety is earned by data variety we don't have |
| **A big prompt corpus for credibility** | §8.3 arithmetic |

---

### 11. Decisions worth reopening — founder calls, not recommendations

| Decision | What's new | Framing |
|---|---|---|
| **P7** (daily, all tiers) | **Both** incumbents run daily and advertise it — Searchable promises nightly refresh *in onboarding, before payment*. This **weakens** the case for cadence-as-pricing (D35/E9) as a user-visible downgrade, and **strengthens** §5.1: decouple the advertised cadence from internal sampling frequency | Reframes a known-open item and changes its answer |
| **D8 vs P12** | HubSpot builds AEO analytics on a generic reporting engine, no OLAP tier | **Recommend closing for P12** |
| **FR-2 V1.5 (9 engines) vs FR-3 (floor)** | §8.2 shows direct conflict | **Decide before V1.5 scope is committed** |
| **LM8** (sparklines deferred) | New *cost* argument: a sparkline needs per-cell time-series storage; the 5-segment glyph needs **no time series at all** — it reads the volume band Feature 10 already computes | LM8's objection was complexity; the glyph is lower complexity *and* lower data cost |
| **P3/P4 prompt caps** | `lib/plan.ts` ships 20/40 against P3/P4's 15/30. §3 models 40/80 | Resolve the code-vs-doc discrepancy either way |
| **The `$2/workspace` brief cap** | Collides with 10-brand Agency | Arguably a bug, but it changes a shipped cap |
| **P16** (caching ON day 1) | FR-4 #7 and Feature 6's confirmed cache hit are both right, about different surfaces | Housekeeping; removes a standing ambiguity |

---

### 12. Confirmed / Inferred / Recommendation / Open

**Confirmed** — grounded in EXPENDITURES actuals, FR-3/FR-4, or direct competitor observation:
All ten per-feature build and running costs; six features at $0; 155–165 h total. Briefs $0.35–0.50/brand/mo with a $2/workspace cap; Prompt Intelligence $0.05–0.08; audit ~$0.028; onboarding $0.03–0.05. The Brief Generator's ~90% input caching (cache hit confirmed live). All tier COGS/margins from FR-3; all eight FR-4 commitments. **Derived, not assumed:** features = 4–6% of Pro COGS; the ~$5/brand/mo ceiling before Agency hits the floor; the $2-cap collision at 10 brands. Competitor facts: HubSpot's reporting-engine reuse, Breeze prompt-templating, brand-identity inheritance, daily cadence, greyed taxonomies, byte-identical keyword sets, 16-recs-to-4-clusters, `Learn AEO` at 0/11; Searchable's 24.7%→11.1% swing, 756/82/daily, full pricing table.

**Inferred / estimated** — explicitly not grounded:
Every saving magnitude in §5 items 1–3 — the stability ratio, intra-workspace overlap rate and branded-prompt share are **all unmeasured in ClerAEO data**. Mechanisms are sound; magnitudes are estimates. The near-linearity of sampling cost in engine count (§8.2) and prompt count (§3). The ~$0.35/prompt/month implied unit cost and the Searchable margin comparison (§8.4). All build-hour estimates in §6. The two-point-fit cost model in §3.

**Recommendation** — ClerAEO design choices, not competitor facts:
The V1/V1.5 phase placements in §4; the 60–64 Pro cap rather than 80; sequencing the sampling optimization *before* the cap raise; closing D8 for P12; upholding LM10.

**Open — needs resolving:**
1. ⚠️ **Is one response parsed for all tracked brands, or does sampling run per-competitor?** Highest-value unknown in this document. Resolve against the schema.
2. **Are citation facts stored at URL or domain granularity?** Determines whether §4.1 #8 is buildable.
3. **What is the real prompt-stability ratio?** Gates §5.1's entire saving.
4. **Is the ICP/buyer-journey segmentation substantive or cosmetic?** The HubSpot teardown's load-bearing `[GAP]` — needs ~15 min of live capture if browser access returns.
5. **Do Standard/Pro cap raises propagate to Studio/Agency?** At 5×80 Studio breaks.

---

*Advisory only. Does not edit the locked tracker or DECISION_LOG. Every rejection cites the covering row or decision ID. Cost claims use FR-3 / FR-4 exclusively; P20 and the repudiated margin table are cited nowhere except to name them as dead.*


<div></div>

---

# PART III — Mined Candidates — Searchable (40 candidates with citations)

---

## Searchable — Mined Candidates vs ClerAEO Locked Scope

**Date:** 2026-07-20 · **Status:** Advisory only — does not edit `ClerAEO_Feature_Tracker.xlsx` or `DECISION_LOG.md`
**Source mined:** `Searchable/Searchable_Competitor_Teardown_2026-07-20.md` (754 lines)
**De-duplicated against:** `study/ClerAEO_Baseline_Index_2026-07-20.md` — all 253 tracker rows, DECISION_LOG P/V/M/LM/TV + FR-1→FR-13, existing study D1–D39 / F1–F9 / Lens A–F incl. VF1–VF12, and the 10 built features in EXPENDITURES.md

**Result: 40 candidates — 27 genuinely new, 13 rejected with exact citations.**

> **Phase rule applied:** V1 only if genuinely near-zero build cost (protects FR-13's 6–8 week narrow launch). Anything with real build cost → V1.5 / V2.
> **Cost authority:** FR-3 / FR-4 only. The old $5.50 / 81%-margin figures and decision **P20** are repudiated "fiction" and are not cited anywhere below.

---

### Traps that shaped this analysis

1. **Tracker absence is NOT novelty.** Share of Voice, citation-source classification and quota meters appear nowhere in the 253 rows but are **already built** (EXPENDITURES features 2, 3, 5). Checking only the tracker would wrongly mark all three as new.
2. **ID collision.** Lens findings **D1–D6** ≠ tagged decisions **D1–D39**. They mean different things (Lens D3 = store raw answers; decision D3 = raw-response evidence view). All citations below are disambiguated.
3. **Two live conflicts** where the existing study contradicts a locked decision — see §Conflicts.

---

### New candidates (survived all four de-dup surfaces)

Sorted by impact-to-cost.

| # | Idea | Concretely | Why it matters for ClerAEO's ICP | Build | Running | Phase | Conf |
|---|---|---|---|---|---|---|---|
| 1 | **`Unbranded` toggle on the headline metric** | Boolean filter excluding prompts containing the brand name/alias, recomputing the hero visibility number. On Searchable it moves 24.7% → 11.1%. Deterministic — matches against the alias JSON (row 6 / V7). No LLM call. Store `is_branded` on the prompt row at create time. | The most credibility-building control in the teardown. A wellness brand tracking "best vitamin C serum India" alongside "is Minimalist good" has a flattered composite; the unbranded number predicts new-customer discovery. Honest-broker differentiator vs tools quoting the flattering figure. | LOW-MED | $0 | **V1** | High |
| 2 | **Density-validation gate before building any borrowed visual** | Every Searchable pattern was designed at 756 prompts / 82 topics / 15,720 responses. ClerAEO Standard is 15 prompts, Pro 30 (P3/P4). Mock the heatmap, rankings grid and treemap at 15- and 30-prompt density first. A 15×4 matrix under LM4's ≥50-samples-per-cell gate may render mostly `—`. | Protects D27 (cell-tinting, tagged "V1 build — do first") and D33 (four chart forms) from being built against a density they'll never see. Can only remove work. | **ZERO** (half a day of static mocks) | $0 | **V1 — before D27** | High |
| 3 | **Ship no settings surface; three controls only** | Change brand, change competitors, link to Stripe portal. Nothing else. Not one settings screen appeared in 17 minutes of enterprise demo. | A scope *deletion* against FR-13. Also pre-empts V1.5 rows 84 (per-user scorecard prefs) and 231 (insight subscription) by making their absence a stated design position. | **NEGATIVE** | $0 | **V1** | High |
| 4 | **Progress = the `Continue` button; thin top line; no step counter** | (a) `Continue` grey-until-valid as the *only* validation UI — no inline errors, no red borders; (b) thin top progress line with **no "Step 3 of 6"** (a counter makes 6 feel long, a mostly-full bar feels nearly done); (c) `Back` as plain text in fixed position. | (a) is in VF12; (b) and (c) are not. Together they delete the entire error-state design surface from onboarding. The built flow (Feature 1, 25–34h) absorbs them as CSS/copy. | LOW | $0 | **V1** | High |
| 5 | **Reconciliation KPI tile** | In a 4-tile KPI row the fourth tile isn't a fourth metric — it's the sum proving the first three reconcile (`Positive 20 / Neutral 5 / Negative 4 / Total 29 across 3 platforms`). | Pure trust mechanic, disproportionately valuable for a small vendor whose numbers a buyer has no reason to believe. Applies to SoV components (Feature 2), citation-class counts (Feature 3), the 5 detector counts feeding the Opportunity Store (row 64). | LOW | $0 | **V1** | High |
| 6 | **Per-topic `active \| proposed` counts as a quantified coverage gap** | Two numbers per topic in the rail. A topic reading `0 \| 30` is an arithmetic coverage gap — no detector, no scoring, no LLM. | Turns D32's already-accepted backlog into an analytical surface for free, and feeds Topic Visibility (rows 42–49, all V1) a gap signal costing one `GROUP BY`. For an agency running 5–15 wellness brands, "which topics have I never tracked" is the weekly question. | LOW | $0 | **V1** | High |
| 7 | **Cross-surface handoff buttons** | Every analytical panel carries an explicit route to the action surface: `Go to Prompt Research ↗`, `Show Gap Analysis`. Analysis never dead-ends on a number. | ClerAEO's entire thesis is analysis → recommendation → brief → task. Cheapest possible reinforcement of the differentiator FR-11 says to lead with. | LOW | $0 | **V1** | High |
| 8 | **Show the scraped page body in the source drawer** | When drilling a cited URL, render the stored crawl body alongside the metrics — read the exact editorial shaping the AI answer about you. | We already crawl with self-hosted Playwright (row 98) and store one crawl per content hash (FR-4 item 8). **The content is already on disk; this is a read.** Serves the "sources depth over breadth" wedge; natural companion to the D3 response-evidence view. | LOW | $0 | **V1** | Med-High |
| 9 | **Per-URL influence KPI strip with First/Last Seen** | Drilling one cited URL shows Source Type, Content Type, Sources 260, Citations 17, **Source Share 0.20%**, Prompts 70, **First Seen 7 days ago**, **Last Seen ~18 hours ago**. | Feature 3 (built) classifies sources but doesn't quantify per-URL influence or freshness. "This one Nykaa listicle drives 17 of your citations across 70 prompts" is the artifact a D2C brand forwards to its PR agency. First/Last Seen also feeds the Freshness/Decay detector (row 62). | LOW | $0 | **V1** | High |
| 10 | **Mention × Citation as a 2×2 quadrant filter** | Mention and Citation are separate join entities, proven by the filter options `Mentioned, Not Cited` and `Cited, Not Mentioned`. Ship the seven-state filter; the mixed quadrants are the diagnostic ones. | `Cited, Not Mentioned` = your page feeds the answer while a competitor gets named. A *distinct, actionable* failure mode mapping to an existing rec type (On-Page Rewrite, row 176). **Cheap if both facts are stored separately from day one; expensive to retrofit if collapsed into one flag.** | LOW **if decided now**, MED if retrofitted | $0 | **V1 — schema decision** | High |
| 11 | **Alias capture as a collapsed disclosure in onboarding** | `My brand has other names or spellings` sits collapsed under the brand-name field — aliases captured at the one moment the user is thinking about their brand name, without blocking the 95% who don't need it. | Row 6 / V7 lock the alias column but nothing says *where it gets populated*. Alias quality gates brand detection (row 11, V14, V1). **An empty alias list silently degrades the core metric**, and India-market brands routinely have spelling variants. Cheapest fix for the biggest V1 accuracy risk. | LOW | $0 | **V1** | High |
| 12 | **Keep the scan step slow on purpose** | Animated loader, no percentage, no log. *"The wait IS the value demonstration — never make this instant even if it could be."* | Counterintuitive and free. Onboarding already runs a scan (row 97; Feature 1 built) — a sequencing and animation decision, not a build. Reframes unavoidable latency as competence rather than apology. | LOW | $0 | **V1** | Med-High |
| 13 | **Instrument week-4 / week-12 return rate before building anything else** | AI-visibility tools risk "check once, panic, never return." Even Searchable's retention may rest on agency reporting cadence rather than genuine pull. | FR-11 launches narrow to design partners — exactly the cohort where a retention instrument is cheap and decisive. If a D2C marketer doesn't open ClerAEO in month 3, the weekly-cadence wedge (D35) has a ceiling nobody has proven through. **That changes pricing, not features.** | LOW | $0 | **V1** | High |
| 14 | **"40 prompts that matter, chosen from 400" as the positioning line** | Don't compete on corpus size. Compete on prompt *quality* and **make the selection visible** — show the funnel from candidates considered to prompts tracked. | Converts an economic constraint into a marketing asset, and it's already true: Prompt Intelligence (Feature 10, built) runs a 5-source composite and semantic-dedups at ≥0.90. The funnel exists; it's just not shown. Answers the "only 15 prompts?" objection against Searchable's 756. | LOW | $0 | **V1** | Med-High |
| 15 | **Speed-of-setup as a published, measurable claim** | 95 seconds to a running report is a benchmark we can beat and then advertise — measurable, demoable. | Zero build; a target plus a stopwatch on the flow already built. For a pre-launch product with no brand trust, a falsifiable speed claim is one of the few credible assertions available. | **ZERO** | $0 | **V1** | Med |
| 16 | **Answer-first landing view** | Default view is not a tab console but "here's what changed and what to do about it" — one narrative and three numbers. Searchable has 7 tabs plus 5 surfaces its founder never opened. | The "infographic not content" instinct *as IA*, doubling as positioning. Overlaps FR-11 partially, but FR-11 is about the onboarding moment; this is the standing weekly view. | LOW-MED | $0 | **V1 — decide with D30** | Med-High |
| 17 | **Chrome-first skeleton loaders** | Card chrome, titles, subtitles and footers render immediately; **only the data region is skeletonised**. Plus "Loading more… 4 of 3,880" rather than a spinner. | Our first session is structurally slow — V13 Low confidence <3 days, LM2 "Collecting…", warm-up over days 1–2. Rendering definitional chrome instantly means **the user learns what the metric is during the wait**. Turns cold-start into reading time. | LOW | $0 | **V1** | High |
| 18 | **Chart-type toggle in the panel header** | Two-icon header pair (donut ⇄ trend, bar ⇄ line) over one data source. | Lets us ship D33's four forms and still serve both readings without a fifth component. Makes a thin chart set feel deliberate rather than limited. | LOW | $0 | **V1** | Med |
| 19 | **Two-column asymmetry as a global rule** | Left = your trend. Right = the competitive ranking. Same every screen, learned once. | Costs nothing, makes a small surface feel systematic — same rationale as D28's `<MetricPanel>`. Slots into the built SoV + leaderboard pairing (Feature 2). | LOW | $0 | **V1** | Med |
| 20 | **Table scannability micro-kit** | (a) **No vertical ruling at all** — alignment does the column work; (b) **relative timestamps** (`16 hr. ago`); (c) **legends persist in sticky panel footers** so the key outlives the chart when it scrolls. | Pure CSS, applies to every table already built. (c) matters specifically because cell-tinting is worthless if the ramp legend scrolls off-screen. | LOW | $0 | **V1** | Med |
| 21 | **Persistent setup-completion nudge (`2/4 steps complete`)** | Per-workspace disclosure surviving past onboarding, tracking optional config the user skipped (aliases, GA4, competitors). | Onboarding deliberately defers work (aliases behind a disclosure, GA4 optional per FR-7, topic approval per TV2). **Something must bring the user back or the deferred fields stay empty forever and degrade accuracy.** This is the collection mechanism for #11. | LOW-MED | $0 | **V1.5** | Med |
| 22 | **Position Distribution — rank buckets, not a mean** | Brand × P1–P5+ grid showing the *spread*, with the mean demoted to a footnote. | We report Avg Position to one decimal (M5) with tie-averaging (M9) — a mean over a heavily-skewed small sample. Distribution is the honest form, pure SQL over stored samples. **Ship grayscale** — see Conflicts. | LOW | $0 | **V1.5** | Med |
| 23 | **Head-to-Head with `Known for` chip columns** | Two-segment bar (you 25% vs one competitor 11%) where each side gets a column beneath holding qualitative chips. The bar form is chosen *because* it leaves room for chips a donut wouldn't. | Strong artifact for the agency ICP — one screenshot answering "us vs them, and why". But `Known for` needs an LLM pass, landing it in sentiment territory. | MED | Non-zero — one Haiku call per brand per period (FR-4 item 4) | **V1.5** | Med |
| 24 | **Global `⌘K` search** | `Find anything…` on every screen. | Useful once we have prompts + topics + competitors + scorecards + briefs, but needs a real index that stays correct forever. Not a 6–8 week item. | MED | $0 | **V1.5** | Med |
| 25 | **Reserve the `Dashboard \| Agent` mode-toggle *shape*, leave the slot empty** | A two-segment pill above the nav that can swap the sidebar body. Borrow the shape so a second mode never requires a nav rewrite; do **not** build the second mode. | Same class as D30 (drawers) and D34 (nullable `workspace_id`) — an hour now vs a quarter later. The teardown is emphatic that a thin-data agent is worse than none: "confident, wrong, unfalsifiable prose." | LOW if decided now | $0 | **V1 — architectural** | Med |
| 26 | **Saved-view strip on worksheet tables** | Horizontal strip of named saved filter states (`All Prompts` + `＋`) above the table. | Real for agencies switching between 5–15 brands, but needs per-user persistence and a share/ownership story. | MED | $0 | **V1.5** | Low-Med |
| 27 | **Coarse 5-segment volume glyph instead of a sparkline** | Not a chart — a *typographic* mark. One cell, five segments, no axis, no number. | Routes **around** LM8's stated objection: LM8 / row 50 deferred cell sparklines to V1.5 for "visual complexity vs value". A 5-segment band has a fraction of the complexity and most of the signal. **Reopens a closed decision cheaply.** | LOW | $0 | V1.5 (or reopen LM8) | Med |

---

### Rejected — already covered (13)

| Idea | Covered by |
|---|---|
| Decision Journey funnel (TOFU/MOFU/BOFU) | Row 185 Intent/Funnel Balance rec (V1.5); **D33** cuts the funnel chart form from V1 |
| Hierarchical parent/child response rows | Row 51 per-prompt drill-down (V1.5); deferred as "sub-cell noise too high" |
| `+N` overflow counters on favicon clusters | **VF2** / decision **D29** |
| Missing data renders as `—` | Locked five times: **M6, M15, M16, M19, LM1** |
| Flat delta as en-dash not `0.0%` | **VF4** / **D28**; **M14 / M19** already lock ±5% threshold to `—` |
| Colour-annotated narrative + Claims table | **VF1**, **D26**, **F9** |
| `cellTint()` on numeric grids | **VF5**, **D27** — ⚠️ see Conflicts |
| Metering on tracked prompts + projects; unlimited users | **E1**, **E7** |
| Cadence (weekly vs daily) as pricing axis | **D35**, **E9**. Note **P7** locks daily on all tiers — reopening is a founder call governed by **FR-3** |
| Query Fanout as a top-level tab | **D18** DEFER V1.5, Lens **B4** |
| Agency Pitch → Convert-to-Client | **D39** DEFER V1.5+; **D34** already mandates nullable `workspace_id` |
| LLM Analytics / server-log AI traffic ingestion | **D19** and **D37**, both CUT/DEFER V2 |
| Shopping surface (products, ratings, vendor share) | **D38** CUT |

---

### ⚠️ Conflicts with locked decisions

**1. D27 / VF5 cell-tinting vs LM10 — and LM10 is right.**
The existing study recommends background-tinting numeric grids by magnitude. **LM10 locks grayscale only, no red/green**, and tracker rows 40 (V1 grayscale) / 55 (red-green, V1.5+) reflect that. Critically, **the Searchable teardown's own accessibility counter-lesson (VF11b)** — heatmaps encoding magnitude only in hue are the worst case for deuteranopia — **argues for LM10's position, not against it.** Recommendation: **keep LM10; ship grayscale.** Candidate #22 above should ship grayscale for the same reason.

**2. D8 ClickHouse vs P12 Postgres + pgvector.**
The existing study recommends a ClickHouse OLAP tier; **P12** locks Postgres + pgvector. Nothing in the Searchable teardown bears on this — no network traffic was observable — so this conflict is untouched by the present analysis and remains open.

---

### Top 5 worth fighting for

1. **The `Unbranded` toggle (#1).** The only candidate that changes a *number* rather than how a number looks, and it survived all four de-dup surfaces cleanly. Our composite score (mention_rate 0.50 + position_quality 0.30 + llm_coverage 0.20) is inflated by branded prompts exactly as Searchable's 24.7% was, and the alias list needed to detect them is already locked V1 (row 6 / V7). Shipping the honest number *as a toggle* is a positioning asset against every competitor quoting the flattering one.

2. **The density-validation gate (#2).** Cheapest thing here and the only one that protects other decisions. D27 and D33 were both converted from patterns observed at 756-prompt density. Standard tier is 15 prompts and LM4 won't print a number below 50 samples/cell. Half a day of static mocks before D27 gets built could save a week and will probably change the chart selection.

3. **Alias capture + the setup nudge (#11 + #21).** One mechanism in two halves. Brand detection in V1 is exact-match-plus-alias (V14, row 11) — an empty alias list silently degrades the core metric, and for India-market D2C brands with spelling variants that risk is above average. Capture aliases behind a collapsed disclosure at the one moment the user is thinking about their brand name, then a `2/4 steps complete` nudge brings them back for what they skipped.

4. **Ship no settings surface (#3) + the scannability micro-kit (#4, #17, #20).** The only *negative-cost* cluster. Disabled-until-valid `Continue` as the sole validation UI deletes the error-state design surface; chrome-first skeletons turn unavoidable cold-start latency into reading time rather than spinner time. Against FR-13's 6–8 weeks, subtraction beats addition.

5. **Per-URL influence strip + scraped source page in the drawer (#9 + #8).** "Sources depth over breadth" is the teardown's wedge #4, and Searchable's own founder called sources the most important surface in his product. **Both ingredients are already on disk** — Feature 3's citation classification and Feature 4's Playwright crawl bodies, deduped per content hash by FR-4 item 8. "This one listicle drives 17 of your citations across 70 prompts, last seen 18h ago — here's the exact paragraph" costs a read, not a pipeline.

---

*Advisory only. Nothing here edits the locked tracker or DECISION_LOG. Every rejection cites the row or decision ID already covering it. Cost claims use FR-3 / FR-4 exclusively.*


<div></div>

---

# PART IV — Final Consolidated Findings — all six competitors mined

---

## ClerAEO — Final Consolidated Findings

**Date:** 2026-07-21
**Scope:** All six competitors mined against ClerAEO's full locked scope — Menttion, Peec AI, Otterly, Sixthshop, Searchable, HubSpot AEO
**De-duplicated against:** `ClerAEO_Baseline_Index_2026-07-20.md` (253 tracker rows, DECISION_LOG P/V/M/LM/TV + FR-1→FR-13, D1–D51, F1–F9, Lens A–G, EXPENDITURES cost baseline)

> **Advisory only.** Does not edit `ClerAEO_Feature_Tracker.xlsx` or `DECISION_LOG.md`.
> **Cost authority:** FR-3 / FR-4 only. P20 and the $5.50/81% figures are repudiated.
> **Every competitor has now had a systematic gap + cost pass.** Earlier rounds covered only Searchable and HubSpot; Peec, Sixthshop, Otterly and Menttion have now been mined to the same standard.

---

### 1. The six findings that matter most

#### 1.1 ⚠️ Web search invocation is an unmodelled cost line — **check this week**
Menttion exposes a workspace-level **"live web search" toggle** as a first-class sampling parameter. **FR-4's eight commitments never mention search or tool invocation** — they cover batching, cadence, model routing, output caps, self-hosted crawling, the caching correction and content-hash dedup.

Sampling is 94–96% of COGS. A sampling call *with* web search enabled is a materially different cost **and a materially different answer** than one without. Both branches are bad if unexamined:
- Search **off** → our samples don't reflect what real users see
- Search **on** → there's a per-call fee line nobody has budgeted

**This is a verification, not a saving.** Same profile as the one-response-many-brands check, which turned out to dominate every modelled saving. Magnitude unknown — that *is* the finding.

#### 1.2 ✅ The one-response-many-brands question is effectively answered
**Two independent competitors demonstrably use the correct shape.** Menttion's spine is `answers` (one row per prompt × engine × run) with **`answer_brand_mentions` as an M:N join** — one answer fans out to N brand rows. Corroborated in-product by "cited in 24 of 62 answers", 8-brand ranking tables from a single run, and `/analytics/competitors/discovered`. Otterly's "More Detected Brands" toggle surfaces brands the customer never added — only possible if one response is parsed for all brands.

**Still verify our own schema** (30 min), but the external evidence is now unambiguous about what correct looks like. **Second-order payoff:** if we already have the M:N parse, auto-discovered competitors is a `GROUP BY`, not a feature — which contradicts the earlier "V1.5, don't pull forward" note.

#### 1.3 🇮🇳 Real India D2C citation data — corrects F5's guessed source list
Otterly's demo account is **a D2C India wellness brand** (The Health Factory) against real competitors (Yoga Bar, Slurrp Farm, The Whole Truth, True Elements, Protinex, SuperYou). **This is our exact ICP, market and vertical, observed.**

Top cited domains:

| Domain | Share |
|---|---|
| **instagram.com** | 7% (38) |
| own-domain | 6% (33) |
| **youtube.com** | 6% (32) |
| amazon.in | 3% (17) |
| timesofindia | 2% (11) |
| healthline | 2% (10) |
| bigbasket | 2% (9) |
| reddit.com | 2% (9) |

**F5 guesses the India source set as "Nykaa / Amazon.in / Reddit-India."** The data says: **Instagram and YouTube outrank Amazon**, BigBasket and TimesOfIndia are present, **and Nykaa doesn't crack the top 10.** F5 is flagged non-negotiable for launch — it should be retuned against observed data, not assumption. Reddit at 2% also quietly supports FR-11's "don't market Reddit monitoring at V1."

#### 1.4 🆕 `web_search_used` — the best new product signal found
Peec stores a flag per answer for whether the engine used **live web search** or answered from **training memory**. The data is already in the response payload we store — reading it is one nullable column, **zero LLM calls**.

**Why it changes recommendation quality:** these two answer types respond to entirely different actions. A retrieval-grounded answer moves when you change content — days. A parametric answer reflects training memory and moves with ubiquity and PR — months, if ever.

**Today the rec engine can't tell them apart**, so it will confidently emit On-Page Rewrite recs for prompts the engine answers from memory. Those are *unwinnable* — the customer does the work and nothing happens. It also answers "why didn't my fix work?" without a support ticket.

#### 1.5 💰 FR-3's margin floor has no runtime enforcement
Every cap we have governs an **artifact**: briefs ($2/workspace, row 115), Entity Check (monthly, row 91), bulk-scan URL caps (row 89), weekly scorecard opens (row 68). **Nothing caps the sampling loop** — 94–96% of COGS.

FR-3 explicitly names Perplexity's un-batchable $5/1k flat fee as the exposed price risk, and FR-4 #2 responds by cutting its cadence — but nothing stops an overrun between deploys.

**Two additions close this:**
- **Per-engine daily cost + rate budget in the scheduler.** On breach: skip the sample, mark the cell unavailable, alert. **LM3 already designed the degraded UI state** ("Data unavailable"), so the only new work is a counter and a check.
- **One rolling-30-day account-wide spend meter** (Sixthshop's shape). Rolling, not calendar — which also kills month-boundary burst gaming. Every per-feature cap can hold while total per-account COGS runs unbounded.

#### 1.6 🇮🇳 Razorpay may be the right India commerce integration, not Shopify
Menttion's commerce connectors include **Razorpay** alongside Shopify, WooCommerce and Stripe. FR-7 fixes Shopify as the V1.5 commerce integration — but **for an India-first D2C ICP, Razorpay is the dominant PSP and Shopify's share is materially lower** than US-centric assumptions imply. D20 cuts the 58-connector marketplace but never says *which single* commerce integration earns the one V1.5 slot. **Founder call.**

---

### 2. Verification checklist — do these before building anything

Four checks, all cheap, all capable of changing what gets built.

| # | Check | Why | Time |
|---|---|---|---|
| 1 | **Does one sampled response get parsed for all tracked brands?** | If sampling runs per-competitor, competitor tracking multiplies sampling ~8×. Two competitors prove the M:N shape is correct | 30 min |
| 2 | **Do our sampling calls invoke web search / tools, and at what cost?** | Unmodelled in FR-4; affects both cost and answer fidelity | ~2 h |
| 3 | **Are citation facts stored at URL or domain granularity?** | Determines whether per-URL influence is buildable without a migration | 30 min |
| 4 | **Is GA4 item-level ecommerce data available in our built integration?** | Gates the product-level revenue join (§4.2) | 1 h |

---

### 3. FINAL V1 LIST

#### 3.1 Already approved (unchanged)

| | Item | Build |
|---|---|---|
| A1 | Tag citations — `Competitor` + `Affiliate` channel types | LOW, $0 |
| A2 | Per-recommendation feedback — **now as an append-only event log, not a boolean** (see 3.2) | LOW, $0 |
| A3 | Evidence floor — suppress weak recs, don't just label | LOW, $0 |
| A4 | `engine_set_version` on every sample · **4 engines: ChatGPT, Claude, Perplexity, AI Overview** | LOW, $0 |
| A6 | Unbranded toggle (`is_branded`) | LOW-MED, $0 |
| A7 | Brand alias capture in onboarding + forward-only callout | LOW, $0 |

#### 3.2 New V1 additions — recommended

| # | Item | Why | Build |
|---|---|---|---|
| **N1** | **`web_search_used` flag on every sample** | §1.4. Stops the rec engine emitting unwinnable recommendations. Data already in the payload | LOW, $0 |
| **N2** | **Per-engine daily cost budget + runtime kill switch** | §1.5. FR-3's floor is unenforced on 94–96% of COGS. LM3's degraded state already designed | MED, $0 |
| **N3** | **One rolling-30-day account-wide spend ceiling** | §1.5. Per-feature caps don't sum to a ceiling | LOW-MED, $0 |
| **N4** | **`action_events` append-only log** *(upgrades A2)* | A mutable boolean records only the *final* state — you lose when it changed and from what. Row 75's ML ranker needs the transitions, not the endpoint. Cheap today, painful backfill later | MED (trivial now), $0 |
| **N5** | **Free competitor discovery from the existing corpus** | Displaces a paid path — Feature 10 pays $0.02–0.05/scrape for what a `GROUP BY` over stored mentions answers for free. Scrape only the residual | LOW, **negative cost** |
| **N6** | **Domain variations + include-all-subdomains** | A7 captures brand *name* aliases; nothing captures *domain* aliases. India D2C brands run brand.in + brand.com + shop./blog. subdomains. Unmatched domains silently undercount owned-citation rate — same failure shape as A7, one field over | LOW, $0 |
| **N7** | **Source-type override table + org-custom types** | The cheapest possible answer to **F5**. Feature 3 is deterministic rules, and rules misclassify with no user recourse. Lets agencies define India-specific source types without a deploy | MED, $0 |
| **N8** | **4-way bot-type taxonomy** (training / search / userQuery / other) | Upgrades built Feature 4 at near-zero cost. Blocking a *training* crawler is a defensible IP choice; blocking a *userQuery* bot kills live citations. Our parser currently can't tell the customer which blocks cost them money. The Peec teardown supplies the full 48-bot classification | LOW, $0 |
| **N9** | **URL → prompts discovery** | Highest ICP-value-to-effort ratio found. "Which tracked prompts does this page match, and which does it miss" is a **pgvector similarity query over embeddings already computed** (FR-4 #8 + row 133). Feeds Content Gap and On-Page Rewrite directly | LOW, ~$0 |
| **N10** | **Multiline textarea bulk entry** — *"every line = separate prompt"* | **Replaces the planned V1.5 CSV importer.** Delivers most of the agency bulk-entry value at a fraction of the build; agencies hold prompts in a spreadsheet column they paste | LOW, **deletes a build** |
| **N11** | **Golden-set regression fixtures on captured answers** | Freeze ~50 stored answers with expected extractions; run in CI. Brand detection (V14) and position parsing (M8) are the riskiest V1 code — without fixtures, every parser tweak pays sampling cost to validate. D10 already stores the corpus | LOW, $0 |
| **N12** | **Prompt text immutable after creation** | A rule, not a build. If editable, every W/W (M12) and attribution window (FR-5) silently compares two different questions. The prompt analogue of A7's forward-only alias semantics | ZERO |
| **N13** | **Store `intent` at prompt-create** | Rides A6's migration — marginal build ≈ 0. Row 185 (Intent/Funnel Balance, V1.5) needs the column to exist first. Same store-now-act-later pattern as A6 | LOW, ~$0 |
| **N14** | **Split site health into Technical SEO / AEO / GEO** | The sample *is* the argument: a site can be technically near-perfect and AEO-invisible. For a brand already paying an SEO agency that's the wedge — *"your SEO agency did its job; this is the part nobody is doing."* Row 87 already computes 5 dimensions; this is a re-grouping. **Grayscale per LM10** | LOW, $0 |
| **N15** | **Buy brand logos from a logo service; don't crawl favicons** | D29/VF2 accept favicons as identity anchors but nobody specified where the images come from. Self-crawling means a fetch path, storage, cache invalidation and broken-image states across 5–15 brands per workspace | LOW, ~$0 |
| **N16** | **Prev/Next traversal in the evidence drawer** | D3/F3 build the drawer; traversal is unspecified. Reviewing 20 answers currently means 20 open/close cycles | LOW, $0 |
| **N17** | **First-party proxied analytics endpoint** | The approved week-4/week-12 retention instrumentation is worthless if events are adblocked — and marketing-tool users block at above-average rates | LOW-MED, $0 |
| **N18** | **Retune the citation classifier against observed India data** | §1.3. F5 is non-negotiable for launch and its source list is currently a guess that the data contradicts | LOW, $0 |

#### 3.3 Named anti-patterns — write these down so nobody ships them

| Don't | Why |
|---|---|
| **Couple "save profile" to suggestion regeneration** | Peec does it. In our Feature 1 path that's Haiku + Sonnet fired by a UI action with **no quota surface** — the same unbounded-spend shape already rejected elsewhere |
| **Let customers set their own scan time** | A plausible, cheap-looking personalisation that **silently voids FR-4 item 1's 50% Batch API discount** — per-customer scan times fragment the nightly batch. V6 locks 6am/6pm UTC for exactly this reason |
| **Add a second tracked location** | Location is a **linear multiplier on the 94–96%**, same shape as the 4→9 engine problem. Two countries = +100% sampling on every tier, straight through FR-3's floor |
| **Ship D12's free public preview without an abuse gate** | A public, unauthenticated, LLM-backed endpoint is unbounded spend. Sixthshop gates every run behind email verification. **Ship the gate with D12 or don't ship D12** |
| **Publish customer content on our own domain** | Menttion's hosted feed farms citations to the *vendor's* domain — actively harmful to the customer's owned-citation rate |
| **Run a 3-day trial** | V13 sets High confidence at **≥7 days**; V10/V11 warm-up runs 3 days. A 3-day trial expires **before our core metric becomes trustworthy** — the user's entire trial is the cold-start screen. Menttion papers over this with sample data; that's the tell. **Any trial must be ≥7–14 days, or ship a sample-data mode** |

---

### 4. V1.5

#### 4.1 Recommended

| Item | Why |
|---|---|
| **Citation Outreach rec type** (9th) | Still the biggest product opening — HubSpot's Outreach recs were 11 of 16, best-evidenced, and ship with zero tooling |
| **Variance-adaptive sampling cadence** | Est. −25–30%; preserves P7's daily promise. Instrument in V1 |
| **Route on `is_branded` + `intent`** | Both columns stored in V1; route once variance data exists. **Overlaps variance-adaptive — don't double-count** |
| **Shopify catalogue via public `/products.json`** | Free, no OAuth. Feeds product-level prompt generation, category coverage gaps, price-band analysis, PDP copy for On-Page recs, and `updated_at` freshness |
| **GA4 item-level revenue join** | See §4.2 |
| **Meter the prompt pool, not brand count** | We currently constrain the agency ICP on a dimension that costs us almost nothing. Dissolves the Studio-cannibalisation problem. ⚠️ Not free — the derived model has a ~$2.50/brand fixed term, so this needs a soft ceiling |
| **Citation rate with a conditional denominator** | *"% of **mentioning** answers that cite your owned source."* Conditioning on mentioning answers is what makes it diagnostic — it separates "engines don't know me" from "engines know me but don't read my site," and that split selects between On-Page Rewrite and Citation Outreach |
| **Retrieval rate vs citation rate as separate metrics** + Min-N-competitor gap floor | Two failure modes, two rec types. The floor is A3's evidence discipline applied to gaps — one competitor citing a domain is noise, four is a PR target |
| **Channel axis on opportunities** | Agencies route work by *who executes it* — content vs dev vs PR vs community — not by which detector fired. A static `rec_type → channel` map; no detector, no LLM |
| **"Likely won" auto-close** | System-assigned state for gaps that closed without user action. Keeps the capped queue free of stale entries and protects the recommender from looking wrong when a gap closes externally |
| **Multi-resolution `metric_snapshots` rollup — in Postgres** | Pre-aggregation makes dashboard reads O(buckets). **Does not reopen D8** — this is the pattern without the second database |
| **Print stylesheet instead of a PDF pipeline** | Replaces three planned export builds (rows 125, 224, 144). A print sheet is a few hours and covers the real job: "send this to my agency" |
| **URL Tester on the robots parser** | Turns "your robots.txt has restrictions" into "this specific page is invisible to ChatGPT-User" |
| **History depth as a third metering axis** | Untouched packaging lever that is simultaneously a compute saving — cheap tiers read less data. Aligns with FR-12 (retain forever, *expose* by tier) and sidesteps cadence-as-visible-downgrade |
| **Per-report "notify me on new recommendations"** | One transactional email on one event — arguably cheaper than row 86's scheduled digest, and the cheapest return-visit driver |
| **Fix the `$2/workspace` brief cap** | Ship-blocker for Studio/Agency (10 brands × $0.40 = $4 vs a $2 cap) |
| **Intra-workspace prompt/sample dedup** | Arrives with multi-brand tiers. Agency ~$82 → ~$60–66 |

#### 4.2 The Shopify question, resolved

**What competitors actually do with Shopify: they pull the catalogue. None of them touch sales data.** Sixthshop uses the public feed only (*"No API keys or OAuth required"*); Peec and Searchable connect a store to track whether **individual products** appear in AI answers. It's a catalogue integration, not a commerce integration.

| What you want | Route | Cost |
|---|---|---|
| Product catalogue | Shopify public `/products.json` | **Free, no OAuth** |
| **Revenue attribution** | **GA4 — already built (Feature 7)** | **Free** |
| Revenue via Shopify | Admin API + `read_orders` | Partner app + OAuth + **Shopify review** |

**⚠️ FR-7 contains an error.** It lists *"Shopify revenue attribution — Free — customer connects own account."* Revenue is the one thing the public feed **cannot** provide, and `read_orders` is a protected customer-data scope requiring a reviewed Shopify app. **Recommend correcting FR-7 and dropping the OAuth path entirely.**

**The combination worth building:** Shopify catalogue (free) + GA4 item-level metrics (`itemName`, `itemRevenue`, `itemsPurchased` — free, already built) → *"Your Niacinamide Serum appears in 40% of relevant AI answers and generated ₹X from AI-referred sessions; your Retinol Serum appears in 4% and generated nothing."* **Product-level visibility joined to product-level revenue, no OAuth.** No competitor connects visibility to revenue at all.

⚠️ Depends on the merchant having GA4 ecommerce configured. Build a "not detected" state; treat as enrichment, not a core promise. **And stay correlational** — FR-5 already demoted causal attribution for good reason.

---

### 5. V2 / Never

**V2:** ML recommendation ranking (N4 unblocks it) · rec A/B testing · agency Pitches / Convert-to-Client · global `⌘K` · saved-view strips · forecasting.

**Never / cut:** ClickHouse or any second datastore (**D8 closed for P12** — Peec's own architecture validates the cut) · Temporal (P13: BullMQ) · server-log AI-crawler ingestion (**three independent competitors ship this as beta/early-access only — that consistency is the evidence**) · Shopping/product-carousel visibility as a product surface · agent/chat mode · settings surface beyond brand/competitors/billing · geo map · per-view AI summary · session replay · 58-connector marketplace.

---

### 6. Consolidated cost levers

| Lever | Est. saving | Additional to FR-4? | Phase |
|---|---|---|---|
| ⚠️ **Verify one-response-many-brands** | Potentially **~8×** on competitor tracking | YES | **Check now** |
| ⚠️ **Verify web-search invocation cost** | Unknown — that's the finding | **YES — absent from FR-4** | **Check now** |
| **Variance-adaptive cadence** | −25–30% (Pro $10–11 → $7.50–8.25) | YES | V1.5 |
| **Intra-workspace dedup** | Agency $82 → $60–66 | PARTIAL (narrower than FR-4's deferred cross-customer) | V1.5 |
| **Per-engine runtime budget + kill switch** | Bounds the bad case | YES | **V1** |
| **Rolling 30-day account ceiling** | Caps tail risk | YES | **V1** |
| **Free competitor discovery** | Displaces $0.02–0.05/scrape | YES | **V1** |
| **Textarea replaces CSV importer** | Deletes a V1.5 build | — | **V1** |
| **Print sheet replaces PDF pipeline** | Deletes three V1.5 builds | — | V1.5 |
| **Route qualitative surfaces through the built brief helper** | Avoids a new AI cost line entirely | YES | V1.5 |

**Scope subtraction identified across all passes: ~80–120 hours.**

---

### 7. Locked decisions that gain new inputs — founder calls

| Decision | What's new | Recommendation |
|---|---|---|
| **V2** (weights 50/30/20, revisit at 3 months) | Menttion independently landed on the **same 50/30/20 shape** but spends its 20% on **citation rate**, not engine coverage. `llm_coverage` at 0.20 is precisely what makes FR-2's 4→9 transition shift every score — **a citation-based third component has no engine-set boundary at all** | **Log as evidence for the scheduled revisit. Ship V1 on the locked formula** — changing the core metric mid-build is exactly the churn FR-13 can't absorb |
| **FR-7** (Shopify revenue "Free") | Factually wrong — revenue needs a reviewed app | **Correct it; use GA4** |
| **F5** (India source list) | Observed data contradicts the guess — Instagram/YouTube outrank Amazon; Nykaa absent from top 10 | **Retune against observed data** |
| **D25 / F8** (onboarding + paywall) | V13's ≥7-day confidence threshold means a 3-day trial expires before the metric is trustworthy | **Bound any trial to ≥7–14 days** |
| **P3–P6** (brand-count metering) | Sampling COGS is linear in prompts, near-flat in brands | Consider pool metering at V1.5 with a soft brand ceiling |
| **FR-7** (Shopify as *the* commerce integration) | Razorpay is India's dominant PSP | Founder call for the India-first ICP |
| **D18** (fan-outs deferred) | All 11 of Menttion's SEO connectors are tagged "POWERS Query Fanouts" — it's structurally a **paid third-party SERP dependency**, not an LLM trick | **Deferral now cost-justified, not just judgement** |
| **P16** (caching ON day 1) | Mis-scoped — caching works on generation, not short sampling prompts | Restate scope |

---

### 8. My recommendation on sequencing

1. **Run the four verifications in §2 first.** Two of them can change what gets built, and one could dominate every modelled saving. Roughly a day of work total.
2. **Ship the V1 list in §3, prioritising the free signals** — N1 (`web_search_used`), N5 (free competitor discovery) and N10 (textarea) each either add a signal at zero cost or delete a planned build.
3. **Add the two spend ceilings (N2, N3) before opening any trial**, because FR-3's floor is currently unenforced at runtime.
4. **Instrument variance and cross-brand overlap in V1** so the V1.5 cost levers can be sized against real data rather than my estimates.
5. **Retune the citation classifier against the observed India data (N18)** — F5 is non-negotiable for launch and currently rests on a guess the data contradicts.
6. **Write the anti-patterns in §3.3 into the spec**, not just this document. Three of them are cheap-looking features that would each quietly break something locked.

---

### 9. Confirmed / Inferred / Open

**Confirmed:** all competitor observations (Menttion's M:N answer model, exposed metric formulas and connector tags; Otterly's India account data, pricing, quota architecture; Peec's `features[]`, scheduler design, override tables, 48-bot taxonomy; Sixthshop's public-feed usage and spend-meter shape; Searchable and HubSpot as previously documented). All ClerAEO cost figures from EXPENDITURES and FR-3/FR-4.

**Inferred / estimated:** all saving magnitudes (variance-adaptive %, intra-workspace overlap, branded share) — **unmeasured in ClerAEO data**; mechanisms sound, magnitudes estimated. Build-hour figures anchored to observed EXPENDITURES rates but not to scoped plans. The Shopify field-level breakdown is from platform knowledge, not the source documents — **worth 15 minutes verifying against current Shopify docs.**

**Open:** the four verifications in §2 · whether GA4 item-level data is reliably available in customer accounts · whether HubSpot's ICP/buyer-journey segmentation is substantive (still `[GAP]`, needs browser access) · Razorpay vs Shopify for the India ICP.

---

*Advisory only. Every rejection across all four mining passes cites the covering row or decision ID. Cost claims use FR-3 / FR-4 exclusively.*


<div></div>

---

# PART V — Approved Additions — founder-approved phase placements

---

## ClerAEO — Approved Additions from the Competitive Study

**Date:** 2026-07-21
**Status:** Founder-approved phase placements arising from the six-competitor study
**Derived from:** `ClerAEO_Improvement_and_Optimization_Study_2026-07-20.md`, `Competitive_Study_and_Recommendations.md` (D40–D51, Lens G), `Searchable_Mined_Candidates_2026-07-20.md`

> **Boundary:** this is a decision record, not an edit. `ClerAEO_Feature_Tracker.xlsx` and `DECISION_LOG.md` remain unmodified — promote these into the tracker when you're ready.
> **Cost authority:** FR-3 / FR-4 only.

---

### A. APPROVED FOR V1

Eight items (A1–A7 plus the A4b clarification). All are near-zero build cost. The two open engine questions are now resolved: **V1 runs 4 engines — ChatGPT, Claude, Perplexity, AI Overview.** Copilot deferred to V1.5; Shopify is an integration, not an engine.

#### A1. Tag citations by channel type ✅
**What:** extend the built citation classifier with two new labels — **`Competitor`** (the cited domain belongs to a tracked competitor) and **`Affiliate`** (comparison / directory / deal sites).
**Why cheap:** `Competitor` is a **pure join** against the competitor table you already maintain. No classifier, no LLM call, no running cost — matches Feature 3's existing $0 profile.
**Why valuable:** converts the citation table into a competitive-displacement list. Enables *"this article cites two of your competitors and never mentions you"* — an action, not a statistic.
**Source:** HubSpot runs a 7-value channel taxonomy (Affiliate · Competitor · Peer · Earned · Owned · Review Site · UGC) with definitions captured verbatim. Study ref **D40 / Lens G6**.
**Build:** LOW · **Running:** $0

#### A2. Per-recommendation thumbs up / down ✅
**What:** one boolean (plus optional reason) on every scorecard.
**Why it matters more than it looks:** tracker **row 75** (ML-based recommendation ranking) is Parked-V2 with the stated reason *"needs 3 months feedback data"* — **and nothing in the product currently collects it.** The clock hasn't started. Same dependency on **row 192** (rec A/B testing).
**Strategic weight:** under **FR-12**'s data-moat thesis, a narrow-ICP corpus of accepted-vs-rejected recommendations for India D2C wellness is precisely the asset a narrow ICP is supposed to produce.
**Source:** HubSpot captures feedback in three places. Study ref **D41**.
**Build:** LOW · **Running:** $0

#### A3. Evidence floor — suppress weak recommendations, don't just label them ✅
**What:** below N supporting observations, a recommendation is **not emitted** — it parks in a "watching" bucket. Also assert that any rendered evidence table has rows, and that stated counts match rendered counts.
**Why:** HubSpot fires recommendations off 1–4 citations, rests one entirely on **n=1**, and shipped one whose stated-evidence table rendered **zero rows**. Tracker **row 66** gives confidence *tiers* — which would label that "Low" and ship it anyway. Suppression is a different control from labelling.
**Stakes:** **D15** and **FR-11** both stake the product on recommendation depth. One visibly hollow scorecard costs more than the ten good ones beside it earn.
**Source:** Study ref **D42 / Lens G7**.
**Build:** LOW · **Running:** $0

#### A4. Record the engine set on every sample ✅ RESOLVED
**Engine list for V1 — CONFIRMED:** **ChatGPT · Claude · Perplexity · AI Overview** — 4 engines.
**Copilot: REMOVED from V1** (returns in V1.5). Consistent with **FR-2**, which dropped it for having no API. **Shopify removed from the engine list** — it is not an AI engine; see below.

**What to build:** store `engine_set_version` on every stored sample.
**Why:** `llm_coverage` is 0.20 of the composite visibility score. When the engine list changes — and it will, at V1.5's 4→9 transition — **every score shifts** for reasons unrelated to customer performance, while **M12** (14-day W/W) and **FR-5** (60–90 day attribution) both compare across that boundary. One column now; a history reset later. Direct analogue of **D34**.
**Cost note:** holding at 4 engines protects the margin. Sampling is ~94–96% of COGS and roughly linear in engine count, so each added engine is ~+25% sampling cost against FR-3's 50–60% floor. **Adding Copilot in V1 would have partly cancelled the variance-adaptive saving before it was built.**
**Source:** Study ref **D44**.
**Build:** LOW · **Running:** $0

#### A4b. Shopify integration — clarified, stays V1.5 ⚠️ IMPORTANT DISTINCTION
Shopify is an **integration**, not a tracked engine. It remains at **V1.5 per FR-7**. But the plan to "track it cheaply and show sales-revenue outcomes" splits into two very different builds, and only one of them is cheap:

| What you want | How you get it | Cost | Reality |
|---|---|---|---|
| **Product catalogue** — titles, variants, prices, collections | Public `/products.json` feed | **Free, no OAuth** | Confirmed cheap. This is the pattern from the Sixthshop teardown and **FR-4 item 6 / A6** |
| **Sales & revenue data** — orders, conversions, attributed revenue | Shopify **Admin API**, authenticated | **OAuth app + scopes + review + token management** | **Not free and not small.** A different build class entirely |

**Implication for the "visibility → revenue" story:** connecting AI visibility to actual sales is a *revenue-attribution* claim, and **FR-5 already demoted attribution to a leading indicator over a 60–90 day window precisely because causal claims here don't hold up.** The HubSpot teardown reinforced this — their `Track URL` is a manual paste-back with no baseline, which the study called theatre.

**Recommendation:** ship the **free catalogue feed** at V1.5 to enrich product-level prompt coverage. Treat **revenue attribution as a separate, later decision** — it needs the OAuth build *and* it runs into FR-5's honesty constraint. Do not market it as proof of revenue impact.

#### A5. Brief-generator cap — RESOLVED BY SCOPE ✅
**Original finding:** the `$2/workspace/month` brief cap collides with a 10-brand Agency plan (10 × $0.35–0.50 = **$3.50–5.00**), so briefs would stop mid-month on the $299 tier.
**Resolution:** **V1 ships Standard + Pro only.** Both are single-brand (≈$0.35–0.50/mo against a $2 cap), so the cap holds comfortably. **No V1 action required.**
**Carried forward:** this becomes a **ship-blocker for Studio/Agency** — fix the cap (per-brand, not per-workspace) before those tiers launch.
**Source:** EXPENDITURES Feature 6 vs FR-3. Study ref **D45** → re-phased to V1.5.

#### A6. "Exclude brand-name searches" toggle ✅
**What:** a toggle that hides prompts containing the brand name or its aliases and recomputes the headline visibility number. Deterministic — matches the alias JSON (**row 6 / V7**), no LLM call.
**Why:** on Searchable this moves the headline from **24.7% → 11.1%**. The second number is the truthful one — how often you appear when someone *isn't* already searching for you, which is the entire point of the product. Every competitor quotes the flattering figure.
**Bonus:** the same `is_branded` flag doubles as a **cost-routing key** later (branded prompts are near-deterministic and least informative → reduced sampling cadence). Store it now, route on it in V1.5.
**Source:** Searchable candidate #1.
**Build:** LOW-MED · **Running:** $0

#### A7. Capture brand spellings during onboarding ✅
**What:** a collapsed `My brand has other names or spellings` disclosure beneath the brand-name field in onboarding. Optional, doesn't block the fast path.
**Why:** **row 6 / V7** lock the alias column but **nothing in the product ever populates it.** Brand detection in V1 is exact-match-plus-alias (**V14 / row 11**) — an empty alias list silently degrades the core metric and the customer sees a wrong score. India-market D2C brands routinely have spelling variants, so this bites harder than average here.
**Pair with:** a **forward-only amber callout** — alias edits apply from the next scheduled run, history is not retro-recomputed. Without it, users will add aliases and expect a backfill that doesn't happen, and read it as a bug in the core metric.
**Source:** Searchable candidates #11 + HubSpot forward-only semantics.
**Build:** LOW · **Running:** $0

---

### B. DEFERRED TO V1.5

| Item | What | Why deferred |
|---|---|---|
| **Citation Outreach rec type** (9th) | For a third-party URL cited in your category that names competitors but not you, emit a scorecard whose brief is a **pitch angle** — domain, citation frequency, competitors named, brand attribute to lead with | **The single biggest product opening found.** HubSpot's Outreach recs were 11 of 16 and growing fastest, were their best-evidenced type, and ship with **zero tooling**. Half the build already exists (row 59 fires the trigger, row 110 supplies per-type brief framing). MED build → V1.5. **Promote to V1 only if it rides row 110 unchanged.** Ref D43 / Lens G4 |
| **Fix the `$2/workspace` brief cap** | Make it per-brand | Ship-blocker for Studio/Agency, not for V1's Standard+Pro. Ref D45 |
| **Variance-adaptive sampling cadence** | Stable prompts drop to alternate-day; volatile keep full cadence. **P7's advertised daily promise is preserved** | Est. **−25–30% sampling cost** (Pro ~$10–11 → ~$7.50–8.25). Needs ~2 weeks of variance logging first — **instrument in V1**. Ref D46 |
| **Route on `is_branded`** | Branded prompts → reduced cadence | Store the flag in V1 (A6); route on it once variance data exists. Overlaps with the above — don't double-count the saving |
| **Content type as a second taxonomy** | 12 values (Blog, Comparison, How-to, Listicle, Product…) classified on the **URL**, crossed against channel type on the **domain** | Makes a Content Gap rec specific: *"you have no comparison page in a category where comparisons are 40% of citations."* LOW-MED if rule-based; **not LOW if you reach for an LLM pass** |
| **Owned-domain citation rate vs competitors** | What share of cited URLs are *your* domain, benchmarked against each competitor | Answers "am I winning because engines read *me*, or because someone writes about me?" — selects between an On-Page Rewrite and an Outreach rec |
| **Persistent setup-completion nudge** | Brings users back to finish deferred onboarding fields (aliases, GA4) | **Design correction from HubSpot:** their `Learn AEO` checklist sat at **0/11 on a 28-day-old account**. A generic education checklist gets ignored — ours must track fields that visibly degrade a number the user cares about |
| **Position Distribution — rank buckets** | Show the *spread* of positions, mean demoted to a footnote | M5 reports Avg Position over a skewed small sample. **Ship grayscale** per LM10 |
| **Bulk CSV prompt import** | Upload + example file | Agency-ICP friction (onboarding 5–15 brands one prompt at a time). Row 144 covers export, not import |
| **Intra-workspace prompt/sample dedup** | One sample serves all brands in a workspace sharing a prompt | Only fires for multi-brand tiers — arrives with Studio/Agency. Est. Agency ~$82 → ~$60–66. Ref D47 |
| **Copilot + remaining engines** | Per FR-2's original plan | See A4 conflict — if Copilot moves to V1, this line changes |

---

### C. DEFERRED TO V2 / PARKED

| Item | Why |
|---|---|
| **ML-based recommendation ranking** (row 75) | Already Parked-V2. **A2 unblocks it** by starting feedback collection now |
| **Recommendation A/B testing** (row 192) | Same dependency as above |
| **Agency Pitches / Convert-to-Client** | Needs multi-tenancy, expiry jobs, entitlement tiering. **D34** already mandates a nullable `workspace_id` so it stays a migration, not a rewrite. Ref D39 |
| **Server-log / AI-crawler traffic ingestion** | *"A second company."* Still Beta even at HubSpot's scale. Ref D19 / D37 |
| **Shopping / product-carousel visibility** | Highest build cost per addressable customer unless ecommerce becomes the ICP. Ref D38 |
| **Global `⌘K` search** | Needs a real index that stays correct forever |
| **Saved-view strips** | Needs per-user persistence + a sharing model |

---

### D. EXPLICITLY NOT BUILDING

| Don't | Why | Ref |
|---|---|---|
| **ClickHouse / separate OLAP tier** | HubSpot runs AEO analytics on their **generic reporting engine** — no bespoke tier, at incumbent scale. Closes the long-open D8-vs-P12 conflict in **P12's** favour. Saves ~30–40 h + ongoing ops | D48 / Lens G2 |
| **Cell-tinted heatmaps (red/green)** | **Conflicts with LM10 (grayscale only) — and LM10 is right.** The accessibility finding in the Searchable teardown (hue-only magnitude encoding fails for deuteranopia) supports the locked decision. **This reverses an earlier recommendation of mine (D27)** | D49 |
| **ICP / buyer-journey segmentation** | HubSpot's is unverified and looks cosmetic — **5 of 6 ICPs and 4 of 5 products were greyed out for lack of data.** Their real advantage is *inheritance* from a shared CRM object, which is structural and uncopyable. Replicating means **asking**, which is the onboarding friction we're trying to remove | D50 / Lens G1 |
| **Per-view AI summary ("Understand this chart")** | Free for HubSpot only because Breeze pre-existed. For us it's a new LLM cost line summarising a table the user can already read — and **per-view spend has no natural quota surface**, so throttling it punishes your most engaged customers | D51 |
| **Agent / chat mode** | *"A bad agent is worse than none"* on thin data. Reserve the UI shape; don't build the mode. Saves 20–30 h | Searchable §4.7 |
| **Settings surface beyond brand / competitors / billing** | Not one settings screen appeared in 17 minutes of enterprise demo. Saves 8–12 h and pre-empts five V1.5 tracker rows | Searchable §4.7 |
| **Geo map** | 3 of 4 locations greyed out even in HubSpot's live account. Ship a country selector. Saves 5–8 h | Row 16 already Parked V2 |

---

### E. OPEN — needs a decision or a check

| # | Item | Why it matters |
|---|---|---|
| 1 | ✅ **RESOLVED — Copilot removed from V1**, 4 engines held, consistent with FR-2 | Protects the margin floor and preserves the variance-adaptive saving |
| 2 | ✅ **RESOLVED — Shopify is an integration, not an engine**; stays V1.5. Catalogue feed free, revenue data needs OAuth (see A4b) | Revenue attribution also collides with FR-5 — separate decision |
| 3 | ⚠️ **Does one sampled response get parsed for all tracked brands?** | If sampling runs per-competitor instead, competitor tracking multiplies sampling **~8×**. **A 30-minute schema check that could outweigh every cost lever in this document** |
| 4 | **Are citation facts stored at URL or domain granularity?** | Determines whether the per-URL influence view is buildable without a migration |
| 5 | **Prompt-cap raise** (Standard→40, Pro→60–64) | Modelled: Standard 40 ≈ 73% margin ✅; Pro 80 ≈ 60% (on the floor) ⚠️. Sequence *after* variance-adaptive sampling, which roughly funds it |
| 6 | **Do the four earlier competitors need re-mining?** | Menttion, Peec, Otterly and Sixthshop were analysed *before* the de-duplication baseline existed — see §F |

---

### F. Coverage gap in the study itself

**Honest limitation.** The rigorous method — mining a teardown against all 253 tracker rows, every DECISION_LOG entry, FR-1→FR-13 and the real cost baseline, then placing each survivor in V1/V1.5/V2 — has only been applied to **Searchable** and **HubSpot AEO**.

The four earlier competitors (**Menttion, Peec AI, Otterly, Sixthshop**) were studied *before* `ClerAEO_Baseline_Index_2026-07-20.md` existed. They produced D1–D24 and F1–F7, but were not systematically de-duplicated against the tracker, and no cost-lever pass was run over them at all.

**Likely consequences:** ideas already covered may have been re-proposed as new; genuinely new ideas may have been missed; and Peec and Sixthshop in particular — the two most technically detailed teardowns — were never mined for cost or architecture savings, which is where the largest wins have come from in this round.

**Recommendation:** a re-mining pass over those four, using the same baseline. Roughly **20 minutes** of agent time, and the two richest technical teardowns in the corpus have never had a cost pass.

---

*Advisory only. Does not edit the locked tracker or DECISION_LOG. Cost claims use FR-3 / FR-4 exclusively.*


<div></div>

---

# PART VI — V1 Delta PRD — the build specification

---

## ClerAEO V1 — Delta PRD

**Date:** 2026-07-21
**Type:** Change specification, not a full product PRD
**Supersedes:** nothing. **Complements:** the 11 `*_DeepDive.docx`, the 11 `Feature Plans/*_V1.pdf`, `ClerAEO_V1_EngineeringSpec.pdf`, and `DECISION_LOG.md`

---

### 0. How to use this document

Depth already exists — 11 feature DeepDives and 11 approved Feature Plans carry it. **This document only specifies what changes** as a result of the six-competitor study and the codebase verification of 2026-07-21. Where a feature already has a plan, this doc names the delta and points at that plan.

**Evidence base:**
- Six competitor teardowns, all mined against the full locked scope (`ClerAEO_Final_Consolidated_Findings_2026-07-21.md`)
- **Four verifications run against the live codebase** — findings below are code-confirmed with `file:line` citations, not inferred

**Boundary:** advisory. Promoting these into `ClerAEO_Feature_Tracker.xlsx` and `DECISION_LOG.md` is a separate, deliberate act.

**Cost authority:** FR-3 / FR-4. Decision **P20** and the $5.50 / 81%-margin figures are repudiated and appear nowhere.

---

### 1. P0 — Correctness fixes. Nothing else ships first.

These are not improvements. They are defects between what the docs claim and what the code does, and two of them invalidate the product's stated differentiator.

#### P0-1 · Wire real engines *(owner: founder — in progress)*

**Current state, code-confirmed:**

| Engine | Status | Evidence |
|---|---|---|
| ChatGPT | Real — OpenAI `/v1/chat/completions`, `gpt-4.1-mini` | `lib/openai.ts:124-139` |
| Claude | Real — Anthropic `/v1/messages`, `claude-sonnet-4-6` | `lib/anthropic.ts:122-136` |
| Perplexity · Gemini · Copilot | **Not wired** | `lib/platforms.ts:31-32` |

The sampling system prompt begins **"You simulate how ${platformLabel} answers real user discovery questions"** (`lib/llm/analysis.ts:17`). No `tools`, `tool_choice` or web-search config exists on either provider.

**Why P0:** the capability grid claims *"Sampling: Real, 2×/day, 4 LLMs"* against Sixthshop's *"SIMULATED"*, delta **"We're real (good)."** **D14** locks real multi-engine sampling as the differentiator; **FR-11** says lead with it. Asking Claude to role-play Gemini is structurally what the study identified as a competitor's weakness.

**Downstream consequence:** `cited_urls` (`lib/llm/analysis.ts:50-52`) are **model-recalled, not observed**. Every citation-dependent feature — source classification, gap detection, the influence strip, Outreach recs — inherits that uncertainty until this is fixed.

**Acceptance:** each enabled engine issues a real request to that engine's own surface; citations are observed from the response, not recalled; no engine is simulated by another. **Until then, do not market multi-engine coverage.**

#### P0-2 · Persist raw answers

**Current state:** `lib/visibility/adapters.ts:12` concatenates `answerSummary` + `evidence` and discards the rest. No `answers` table exists.

**Contradicts:** **D10 / Lens D3** (store raw answers, recompute idempotently) and **FR-12** (preserve structured sample data forever — the stated data moat).

**Consequence:** history can never be re-parsed. Adding a brand, fixing the parser, or changing the formula cannot be applied retroactively. The corpus that was supposed to be the moat is not being kept.

**Spec:** add `answers` — one row per (prompt × engine × run), storing raw response text plus `engine_set_version` (see V1-4). Add `answer_brand_mentions` as an M:N join. Keep `visibility_samples` as a derived view; this is additive, not a rewrite.

**Reference shape:** Menttion's `answers` + `answer_brand_mentions` (03_Integrations). Two competitors independently use it.

#### P0-3 · Close the spend-guard holes

Three code-confirmed gaps, all in `lib/visibility/`:

| Gap | Evidence | Fix |
|---|---|---|
| Budget checked **once, before the loop** — a workspace at 4,499 of 4,500 can overshoot by an entire run | `collector.ts:57-60` | Check inside the loop |
| **Retries are billable but uncounted** — only successful rows count toward budget | `anthropic.ts:121-149` vs `sample-store.ts:187-192` | Count attempts, not successes |
| **No global ceiling across workspaces** | `collector.ts:195-206` | Add a rolling-30-day account-wide cap |

**Why P0:** FR-3's 50–60% margin floor is currently a spreadsheet commitment with **no runtime enforcement on 94–96% of COGS.**

#### P0-4 · Fix the dead concurrency pool

`runWithConcurrency` exists (`lib/llm/analysis.ts:74-93`) but `collector.ts:124-129` passes single-element arrays, so `Math.min(limit, items.length)` always resolves to **1 worker**. 50 prompts × 2 engines × 2 runs = **200 sequential round-trips.**

Doesn't raise per-call cost — **will hit serverless timeouts before the budget cap.** Pass real batches.

#### P0-5 · Resolve the duplicate mirror trees

`insights-ga4/`, `sources-citations/`, `geo-audit/` mirror `lib/` + `app/api/` but are **not in the Next.js build** (non-Next route filenames, never registered). Two have drifted and the mirror is now **less safe than live code**: `sources-citations/lib/page-check.ts:34` uses raw `fetch`; live `lib/page-check.ts:34` uses `safeFetch` with SSRF protection.

**Editing a mirror is a silent no-op.** Delete them or mark them clearly. Also a stale worktree at `.claude/worktrees/goofy-raman-33163a/`.

---

### 2. V1 additions

All confirmed near-zero build cost. Where a feature plan exists, the delta is named; depth lives there.

#### 2.1 Free signals — add data, cost nothing

| ID | Addition | Spec (essential only) | Feature area |
|---|---|---|---|
| **V1-1** | **Channel types `Competitor` + `Affiliate`** | Extend the built classifier. `Competitor` = cited domain matches a tracked competitor domain — a **join, not a classifier**, zero LLM. `Affiliate` = comparison/directory/deal sites, rule-based | Sources & Citations |
| **V1-2** | **Per-URL influence strip** | ✅ **Code-verified as a half-day read.** `visibility_samples.cited_urls` stores full URLs (`20260702120000…sql:26`); `buildSourceRows()` already emits `count`, `platforms`, `uniquePromptCount` (`lib/citation-analysis.ts:82-140`). **Delta:** add min/max `sampledAt` to the existing reducer for first/last-seen. No migration | Sources & Citations |
| **V1-3** | **Free competitor discovery from corpus** | Rank suggestions by in-corpus mention frequency before scraping. **Displaces a paid path** — Feature 10 pays $0.02–0.05/scrape for what a `GROUP BY` over `competitor_names` answers free. Scrape only the residual | Prompt Intelligence |
| **V1-4** | **`engine_set_version` on every sample** | `llm_coverage` is 0.20 of the composite. When the engine set changes, every score shifts for non-performance reasons — while M12 (14-day W/W) and FR-5 (60–90d) compare across the boundary. One column | Visibility |
| **V1-5** | **`is_branded` + `intent` at prompt-create** | One migration, two columns. `is_branded` powers the Unbranded toggle (V1-8) now and cadence routing later; `intent` is required before row 185 (Intent/Funnel Balance, V1.5) can exist | Prompt Intelligence |
| **V1-6** | **4-way bot-type taxonomy** | Add `bot_type` ∈ training / search / userQuery / other to the built 16-bot parser. Blocking a *training* crawler is a defensible IP choice; blocking a *userQuery* bot kills live citations. Our parser currently can't tell the customer which blocks cost them money. Static lookup | GEO Audit |
| **V1-7** | **Domain variations + include-all-subdomains** | A7 captures brand *name* aliases; nothing captures *domain* aliases. India D2C brands run brand.in + brand.com + shop./blog. Unmatched domains silently undercount owned-citation rate | Onboarding |

#### 2.2 Trust and honesty

| ID | Addition | Spec |
|---|---|---|
| **V1-8** | **Unbranded toggle** | Hide prompts matching brand name/aliases, recompute the headline. Deterministic, no LLM. Reference: Searchable moves 24.7% → 11.1%. **The unbranded number is the honest one** — it measures discovery, not recall |
| **V1-9** | **Evidence floor that suppresses** | Below N supporting observations, do **not** emit — park in "watching". Row 66's confidence *tiers* would label a thin rec "Low" and ship it anyway. Also assert: never render an evidence table with zero rows; stated counts must match rendered counts |
| **V1-10** | **Brand alias capture in onboarding** | Collapsed `My brand has other names or spellings` under the brand-name field. Row 6/V7 lock the column; nothing populates it. An empty alias list silently degrades V14 brand detection |
| **V1-11** | **Forward-only change semantics** | Amber callout: alias/competitor edits apply from the **next scheduled run**; history is not retro-recomputed. Without it, users expect a backfill and read its absence as a bug |
| **V1-12** | **Prompt text immutable after creation** | A validation rule. Editable text means every M12 W/W and FR-5 window silently compares two different questions. Topic and location stay mutable; text changes = archive + create new |
| **V1-13** | **Run-schedule transparency** | Show `Last run` / `Next run` with real timestamps. V4/V6 lock 2×/day at split 6am/6pm UTC — we're more frequent than most rivals and prove it nowhere |
| **V1-14** | **Split site health into Technical SEO / AEO / GEO** | Re-grouping of numbers row 87 already computes. The wedge for a brand already paying an SEO agency: *"your SEO agency did its job; this is the part nobody is doing."* **Grayscale per LM10** |

#### 2.3 Data capture that unblocks later work

| ID | Addition | Why now |
|---|---|---|
| **V1-15** | **`action_events` append-only log** | Row 75 (ML ranking) is Parked-V2 gated on "3 months feedback data" and **nothing collects it.** A mutable status column records only the final state — the transitions are the asset under FR-12. Cheap today, painful backfill later |
| **V1-16** | **Per-recommendation feedback** | Thumbs up/down + optional reason, written as `action_events` rows |
| **V1-17** | **Retention instrumentation** | Week-4 and week-12 return rate, via a **first-party proxied endpoint** — marketing-tool users adblock at above-average rates |
| **V1-18** | **Variance + overlap logging** | Log per-prompt result variance and cross-brand prompt overlap. **Does nothing in V1** — it produces the two numbers that size the V1.5 cost levers. Needs ~2 weeks of calendar time, so it must start with V1 |

#### 2.4 Build subtractions — ship less

| ID | Instead of | Do this | Saves |
|---|---|---|---|
| **V1-19** | CSV prompt importer *(currently V1.5)* | **Split a textarea on newlines** — "every line = separate prompt". Agencies hold prompts in a spreadsheet column they paste | Deletes a V1.5 build |
| **V1-20** | Favicon crawling | **Logo service keyed by domain**, `/favicon.ico` fallback, 30-day cache | Fetch path, storage, cache invalidation, broken-image states |
| **V1-21** | Settings surface | **Brand · competitors · billing link. Nothing else.** Not one settings screen appeared in 17 minutes of enterprise demo | 8–12 h + pre-empts 5 V1.5 rows |
| **V1-22** | Geo map | **Country selector.** 3 of 4 locations were greyed out even in a live competitor account | 5–8 h |

#### 2.5 Cost work

| ID | Addition | Detail |
|---|---|---|
| **V1-23** | **Batch API on sampling** | **FR-4 item 1, unimplemented** (zero hits for `batches`). Sampling is offline cron with no latency requirement — qualifies cleanly. **50% discount, uncaptured** |
| **V1-24** | **Per-engine daily cost + rate budget** | On breach: skip the sample, mark the cell unavailable, alert. **LM3 already designed the degraded state** ("Data unavailable") — the new work is a counter and a check |
| **V1-25** | **Per-engine runtime kill switch** | Stop sampling one engine without a deploy. FR-3 names Perplexity's un-batchable flat fee as the exposed price risk; today the only lever is a code deploy |

#### 2.6 Market fit

| ID | Addition | Detail |
|---|---|---|
| **V1-26** | **Retune the citation classifier against observed India data** | **F5 is non-negotiable for launch and its source list is a guess the data contradicts.** Observed, from a D2C India wellness brand vs Yoga Bar / Slurrp Farm / The Whole Truth: **instagram.com 7% · own-domain 6% · youtube.com 6% · amazon.in 3% · timesofindia 2% · healthline 2% · bigbasket 2% · reddit.com 2%.** F5 guesses "Nykaa / Amazon.in / Reddit-India" — **Instagram and YouTube outrank Amazon, and Nykaa is absent from the top 10** |
| **V1-27** | **Source-type override table + org-custom types** | Rules misclassify and the user has no recourse. The cheapest possible F5 answer: agencies define India-specific source types without a deploy |

#### 2.7 Constraints on existing V1 scope

| ID | Constraint | Reason |
|---|---|---|
| **V1-28** | **Trial must run ≥7–14 days** | V13 sets High confidence at ≥7 days; V10/V11 warm-up runs 3 days. A shorter trial expires **before the core metric becomes trustworthy** — the user's whole trial is the cold-start screen |
| **V1-29** | **Exactly one tracked location per brand** | Location is a **linear multiplier on the 94–96%**. Two countries = +100% sampling on every tier, straight through FR-3's floor |
| **V1-30** | **Engine count held at 4** | Each added engine is ~+25% sampling cost. The V1.5 4→9 expansion drives Agency to ~40% margin — below floor (see §5) |

---

### 3. V1.5

Deferred with reason. Depth belongs in feature plans when scheduled.

| Item | Note |
|---|---|
| **Citation Outreach rec type** (9th) | **The biggest product opening found.** HubSpot's Outreach recs were 11 of 16, growing fastest, best-evidenced — and ship with **zero tooling**. Row 59 fires the trigger, row 110 supplies framing. Promote to V1 only if it rides row 110 unchanged |
| **Variance-adaptive sampling cadence** | Est. **−25–30%**; preserves P7's daily promise. Sized by V1-18's logging |
| **Shopify catalogue via public `/products.json`** | Free, no OAuth. Feeds product-level prompts, category gaps, price bands, PDP copy, `updated_at` freshness |
| **GA4 item-level revenue join** | ✅ **Code-verified: existing service-account `analytics.readonly` auth suffices** (`lib/ga4.ts:3-5, 77`). One extra `runReport` body, **~1 day**. Replaces the **entirely unbuilt** Shopify OAuth path (§6) |
| **Citation rate with a conditional denominator** | *"% of **mentioning** answers that cite your owned source."* Separates "engines don't know me" from "engines know me but don't read my site" — which selects between On-Page Rewrite and Outreach |
| **Channel axis on opportunities** | Agencies route by *who executes* — content / dev / PR / community — not by which detector fired. A static `rec_type → channel` map |
| **"Likely won" auto-close** | System-assigned state for gaps that closed without user action. Keeps the capped queue clean and stops the recommender looking wrong |
| **Print stylesheet, not a PDF pipeline** | Replaces rows 125, 224, 144 |
| **Intra-workspace prompt/sample dedup** | Agency ~$82 → ~$60–66. Arrives with multi-brand tiers |
| **Fix the `$2/workspace` brief cap** | Ship-blocker for Studio/Agency (10 brands × $0.40 = $4 vs a $2 cap). Not a V1 issue — V1 is Standard + Pro, both single-brand |
| **Meter the prompt pool, not brand count** | Sampling COGS is linear in prompts, near-flat in brands. ⚠️ Not free — the model has a ~$2.50/brand fixed term, so needs a soft ceiling |
| **URL Tester on the robots parser** | *"This specific page is invisible to ChatGPT-User"* |
| **History depth as a metering axis** | Packaging lever that is simultaneously a compute saving |

---

### 4. Explicitly not building

| Don't | Reason |
|---|---|
| **ClickHouse / any second datastore** | **D8 closed for P12.** HubSpot runs AEO analytics on a *generic* reporting engine at incumbent scale; Peec's own architecture validates the cut |
| **Agent / chat mode** | "A bad agent is worse than none" on thin data. Reserve the UI shape only |
| **ICP / buyer-journey segmentation** | HubSpot's is unverified and looks cosmetic — 5 of 6 ICPs greyed for lack of data. Their advantage is *inheritance* from a CRM, which is uncopyable |
| **Per-view AI summary** | Free for HubSpot only because Breeze pre-existed. Per-*view* spend has **no natural quota surface** |
| **Server-log AI-crawler ingestion** | Three independent competitors ship this as beta/early-access only. That consistency is the evidence |
| **Shopping / product-carousel surface** | Highest build cost per addressable customer |
| **Session replay** | Cost + privacy, worse for an India-first D2C ICP |
| **Cell-tinted red/green heatmaps** | **LM10 grayscale stands.** The accessibility finding (hue-only magnitude fails deuteranopia) supports the lock — this reverses an earlier study recommendation |
| **Customer-settable scan time** | Fragments the nightly batch and **silently voids FR-4 item 1's 50% discount.** V6 locks 6am/6pm UTC for this reason |
| **Coupling "save profile" to LLM regeneration** | Haiku + Sonnet fired by a UI action with no quota surface |
| **Publishing customer content on our domain** | Farms citations to *our* domain — actively harmful to the customer's owned-citation rate |
| **A public preview without an abuse gate** | Unauthenticated LLM-backed endpoints are unbounded spend. Ship the gate with it or not at all |

---

### 5. Cost model & guardrails

**The governing fact:** ten built features cost **~$0.43–0.61/brand/month** against post-optimization Pro COGS of **~$10–11**. **Features are 4–6% of spend; sampling is 94–96%.** Every lever attacks sampling.

**Committed (FR-4):** Batch API · Perplexity 1×/day · Standard 1×/day · Haiku for classification · ~400-token cap *(✅ verified: `MAX_TOKENS_PER_PROMPT = 400`, `lib/config.ts:5`)* · self-hosted crawling *(⚠️ **unbuilt — no Playwright installed**)* · caching excluded from sampling math *(✅ verified)* · content-hash dedup *(⚠️ **unbuilt — no hash column exists**)*.

**Additional levers**

| Lever | Saving | Phase |
|---|---|---|
| Batch API *(FR-4 #1, unimplemented)* | **50%** on batchable engines | **V1** |
| Variance-adaptive cadence | −25–30% | V1.5 |
| Intra-workspace dedup | Agency $82 → $60–66 | V1.5 |
| Free competitor discovery | Displaces $0.02–0.05/scrape | **V1** |
| Route new AI surfaces through the built brief helper | Avoids a new cost line | V1.5 |

**⚠️ Structural conflict to resolve before V1.5 scope is committed:** the 4→9 engine expansion moves Agency from ~$82 toward **~$180+** — 73% → **~40%, below FR-3's floor.** Either per-engine add-ons (D23/E4) become **mandatory pricing structure**, or V1.5 base prices rise.

**Prompt-cap guidance** (derived model: `s ≈ $0.133`/prompt/daily-sample/month, `F ≈ $2.50` fixed):

| | Cost | Margin |
|---|---|---|
| Standard 15 → **40** | ~$7.85 | **~73%** ✅ |
| Pro 30 → **60–64** | ~$19 | **~68%** ✅ |
| Pro 30 → 80 | ~$23.85 | ~60% ⚠️ on the floor |

**Sequence the optimization before the cap raise** — variance-adaptive sampling roughly funds Standard 15→40.

---

### 6. Corrections to existing documentation

| Doc | Correction |
|---|---|
| **FR-7** | Lists *"Shopify revenue attribution — Free — customer connects own account."* **Wrong.** Revenue requires Shopify Admin API + protected `read_orders` scope + a reviewed Partner app. The public feed gives catalogue only. **Use GA4 — already built, code-verified reachable.** FR-7 is entirely unbuilt, so nothing is sunk |
| **F5** | India source list is a guess the observed data contradicts (V1-26) |
| **P16** | Mis-scoped. Caching works on generation, not short sampling prompts — FR-4 item 7 already corrects the math; restate P16's scope to match |
| **FR-4 item 6 & 8** | Describe self-hosted Playwright crawling and content-hash dedup as commitments. **Neither is built** — no Playwright/Puppeteer/Cheerio in `package.json`, no hash column in any migration |
| **`product-docs/scripts/generate_docx.js:147`** | Describes Playwright as "existing — reuse." **False against the codebase** |
| **`lib/plan.ts`** | Ships Standard 20 / Pro 40, contradicting P3/P4's 15/30. Resolve either way |
| **V2** (weights 50/30/20) | Menttion independently landed on the same shape but spends its 20% on **citation rate**, not engine coverage — which has no engine-set boundary. **Log as evidence for V2's scheduled 3-month revisit; ship V1 on the locked formula** |

---

### 7. Open items

| # | Item | Type |
|---|---|---|
| 1 | **Engine wiring** — Perplexity/Gemini/Copilot | Founder, in progress |
| 2 | **Razorpay vs Shopify** as the India commerce integration | Founder call — Razorpay is India's dominant PSP |
| 3 | **Does the customer's GA4 have ecommerce tagging?** Gates V1.5's revenue join. Build a "not detected" state; ship a precheck query | Build |
| 4 | HubSpot's ICP/buyer-journey segmentation — substantive or cosmetic? | Still `[GAP]`; needs browser access |
| 5 | Prompt-cap raise + pool metering | Founder call |

---

### 8. Definition of done for V1

- [ ] **P0-1** No engine is simulated by another; citations are observed
- [ ] **P0-2** Raw answers persisted; history re-parseable
- [ ] **P0-3** Spend guard enforced inside the loop, retries counted, global ceiling exists
- [ ] **P0-4** Sampling runs concurrently; no serverless timeout at 200+ samples
- [ ] **P0-5** Mirror trees removed or clearly marked
- [ ] All §2 items shipped, or explicitly deferred with a reason recorded
- [ ] **Batch API live** — the 50% discount is captured
- [ ] Variance + overlap logging running for ≥2 weeks before any V1.5 cost lever is sized
- [ ] §4 anti-patterns written into the engineering spec, not just this document
- [ ] §6 corrections applied to `DECISION_LOG.md`

---

*Advisory. Does not edit the locked tracker or DECISION_LOG. Code claims are `file:line`-verified as of 2026-07-21; cost claims use FR-3 / FR-4 exclusively.*


<div></div>

---

# APPENDIX A — De-duplication Baseline Index — 253 tracker rows, DECISION_LOG, cost baseline

---

## ClerAEO De-duplication Baseline Index

*Internal working artifact. Generated 2026-07-20 from four sources, read-only. No source file was modified.*

**Sources indexed**
1. `/Users/tejsuniverse/Claude Code/ClerAEO/docs/Competitive Intelligence/ClerAEO_Feature_Tracker.xlsx` — sheet `V1 Feature Tracker`, 253 feature rows, 12 category blocks
2. `/Users/tejsuniverse/Claude Code/ClerAEO/docs/DECISION_LOG.md` — 318 lines
3. `/Users/tejsuniverse/Claude Code/ClerAEO/docs/Competitive Intelligence/study/Competitive_Study_and_Recommendations.md` — 190 lines
4. `/Users/tejsuniverse/Claude Code/ClerAEO/Codes/theAEO/docs/costing/EXPENDITURES.md` — 174 lines

---

### 0. How to use this index

Before recording any competitor-derived idea as NEW, test it against sections 1–4 in this order: (1) search the 253-row feature table in §1 — if the idea appears there under any status (`V1`, `V1.5`, `Parked`, etc.) it is already tracked and the only open question is timing, not novelty; (2) check §2 for a locked decision — the P/V/M/LM/TV series decisions and the FR-1..FR-13 cross-cutting rules bind scope, and the V1.5/V2 deferral tables list ideas already considered and explicitly postponed; (3) check §3 — the existing competitive study already proposed D1–D39 and F1–F9 against the same five competitors, so an idea matching one of those is a duplicate of prior analysis, not a new finding; (4) check §4 before making any cost or margin claim. An idea is genuinely NEW only if it survives all four. When reporting an idea as already-covered, cite the specific row number or ID (e.g. "tracker row 41", "D18", "FR-6"), never a vague gesture at a section. Where an idea is covered but at a *different status* than proposed (e.g. proposed for V1, tracked as `Parked (V2)`), report it as **covered-with-status-conflict** rather than NEW.

**Status vocabulary in §1** (counts across all 253 rows): `V1` 105 · `V1 (ship-blocker)` 3 · `V1.5` 79 · `V1.5 (Forum Monitor)` 3 · `V1.5+` 8 · `Parked` 12 · `Parked (V2)` 40 · `Parked (V1.5)` 1 · `Parked (V1.5+)` 2. The 105 `V1` rows are the "105 locked V1 features" the competitive study refers to.

---

### 1. Feature Tracker — all 253 rows

Category blocks, in sheet order: Cluster 1 Visibility · Cluster 2 Metrics (Mention Count, Position, W/W Change) · Cluster 3 LLM Matrix + Topic Visibility · Cluster 4 Recommendation Engine Core · Cluster 5 GEO Audit + Cannibalization Detector · Cluster 6 Brief Generator + Brand Kit · Cluster 7 Prompt Discovery + Competitor Mining · Cluster 8 Attribution ("Visibility Trend Since You Shipped") + Tasks Workflow · Cluster 9 Rec Types (12 total: 8 V1 + 4 V1.5) · Cluster 10 Forum Monitor (Reddit + Quora) · Cluster 11 Free Features (AI Insights Tab) · Cross-cutting / project-level items.

| # | Feature | Status | Cluster |
|---|---|---|---|
| 1 | Visibility composite score | V1 | CLUSTER 1 — VISIBILITY |
| 2 | Harmonic position decay | V1 | CLUSTER 1 — VISIBILITY |
| 3 | 2-samples/day sampling | V1 | CLUSTER 1 — VISIBILITY |
| 4 | 7-day rolling / 30-day toggle window | V1 | CLUSTER 1 — VISIBILITY |
| 5 | Split 6am/6pm UTC sampling | V1 | CLUSTER 1 — VISIBILITY |
| 6 | Brand alias list (JSON) | V1 | CLUSTER 1 — VISIBILITY |
| 7 | New-prompt warm-up sampling | V1 | CLUSTER 1 — VISIBILITY |
| 8 | Cold-start badge for new competitors | V1 | CLUSTER 1 — VISIBILITY |
| 9 | "I don't know" response handling | V1 | CLUSTER 1 — VISIBILITY |
| 10 | Confidence indicator (Low/Medium/High) | V1 | CLUSTER 1 — VISIBILITY |
| 11 | Brand detection: exact match + alias list | V1 | CLUSTER 1 — VISIBILITY |
| 12 | Rule-based position parsing | V1 | CLUSTER 1 — VISIBILITY |
| 13 | Sentiment tracking on mentions | V1.5 | CLUSTER 1 — VISIBILITY |
| 14 | Query volume weighting | V1.5 | CLUSTER 1 — VISIBILITY |
| 15 | Fuzzy brand matching | V1.5 | CLUSTER 1 — VISIBILITY |
| 16 | Multi-language / multi-geo prompts | Parked (V2) | CLUSTER 1 — VISIBILITY |
| 17 | Per-LLM position normalization | V1.5 | CLUSTER 1 — VISIBILITY |
| 18 | Industry baseline benchmarks | Parked (V2) | CLUSTER 1 — VISIBILITY |
| 19 | Mention Count metric | V1 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 20 | Multi-mention-per-response dedup | V1 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 21 | Per-LLM mention breakdown (hover) | V1 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 22 | Avg Position metric | V1 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 23 | Position tie-handling | V1 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 24 | Position >10 outlier logging | V1 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 25 | W/W Change metric | V1 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 26 | W/W minimum-data gate (14 days) | V1 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 27 | W/W display threshold (±5%) | V1 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 28 | W/W divide-by-zero guard | V1 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 29 | Per-component W/W breakdown (hover) | V1 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 30 | Median position (alt to mean) | V1.5 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 31 | 30/90-day change views | V1.5 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 32 | Sentiment-weighted mentions | V1.5 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 33 | Volume-weighted metrics | V1.5 | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 34 | Trend forecasting (predicted next week) | Parked (V2) | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 35 | Alerting on significant changes | Parked (V2) | CLUSTER 2 — METRICS (MENTION COUNT, POSITION, W/W CHANGE) |
| 36 | LLM Matrix grid | V1 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 37 | LLM Matrix empty-cell states | V1 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 38 | Minimum sample size gate (≥50/cell) | V1 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 39 | Biggest-gap highlight | V1 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 40 | Grayscale-only cell heat-shading | V1 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 41 | Single-LLM cell formula fix (0.625/0.375) | V1 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 42 | Topic Visibility view | V1 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 43 | Customer-defined topics (manual) | V1 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 44 | Topic auto-suggest at onboarding | V1 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 45 | Minimum prompts per topic (≥3) | V1 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 46 | Untagged prompt bucket | V1 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 47 | Topic sort toggle (best/worst first) | V1 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 48 | Competitor topic comparison (hover) | V1 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 49 | Topic × LLM cross-filter | V1 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 50 | Cell trend micro-sparklines | V1.5 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 51 | Per-prompt drill-down inside a cell | V1.5 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 52 | Auto-clustered topics (no customer input) | V1.5 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 53 | Multi-tag prompts (multiple topics) | V1.5 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 54 | Topic × LLM combined heat-map | V1.5 | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 55 | Red/green heat coloring | V1.5+ | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 56 | 6th+ LLM columns (Meta AI, Grok, etc.) | Parked (V2) | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 57 | Historical topic performance timeline | Parked (V2) | CLUSTER 3 — LLM MATRIX + TOPIC VISIBILITY |
| 58 | Gap Detector (5 detection types) | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 59 | Citation Gap detector | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 60 | LLM-Matrix Gap detector | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 61 | Topic Gap detector | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 62 | Freshness/Decay detector | V1.5 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 63 | Cannibalization detector (trigger logic) | V1.5 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 64 | Opportunity Store (dedup, score, rank) | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 65 | Impact score formula (normalized) | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 66 | Confidence tiers (Low/Med/High) | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 67 | Scorecard grid UI | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 68 | Tier-based weekly open limits | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 69 | Hidden scorecards UX (blur + upgrade CTA) | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 70 | Critical override (impact ≥80 bypasses limit) | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 71 | Scorecard lifecycle / Fixed button | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 72 | 30-day auto-archive | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 73 | Conflict resolver | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 74 | Cross-brand separation (Agency tier) | V1 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 75 | ML-based ranking (replaces impact formula) | Parked (V2) | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 76 | Semantic clustering of related opportunities | Parked (V2) | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 77 | User-configurable detection thresholds | Parked (V2) | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 78 | Custom detector types (customer SQL rules) | Parked (V2) | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 79 | Cross-account benchmarking | Parked (V2) | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 80 | Real-time push notifications for critical gaps | Parked (V2) | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 81 | Bulk scorecard actions | V1.5 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 82 | Scorecard sort/filter controls | V1.5 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 83 | Scorecard search | V1.5 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 84 | Per-user scorecard preferences | V1.5 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 85 | External scorecard sharing (agency → client) | V1.5 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 86 | Weekly summary email of new scorecards | V1.5 | CLUSTER 4 — RECOMMENDATION ENGINE CORE (GAP DETECTOR, OPPORTUNITY STORE, SCORECARDS) |
| 87 | Bulk Scan (5 dimensions) | V1 | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 88 | URL selection strategy (sitemap + cited URLs) | V1 | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 89 | Per-tier bulk scan URL caps | V1 | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 90 | Entity Check (LLM-based dimension) | V1 | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 91 | Entity Check monthly cap + prioritization | V1 | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 92 | llms.txt Generator | V1 | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 93 | llms.txt staleness indicator | V1 | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 94 | Cannibalization Detector | V1 | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 95 | Cannibalization minimum content length (300 words) | V1.5 | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 96 | Cannibalization recommendation options (Consolidate/Differentiate/Dismiss) | V1.5 | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 97 | On-demand audit trigger + onboarding auto-run | V1 | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 98 | Self-hosted Playwright crawling | V1 | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 99 | Automatic weekly/daily audit scheduling | Parked (V1.5+) | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 100 | Uncapped Entity Check | Parked | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 101 | AI-polished llms.txt descriptions | Parked | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 102 | Automatic 301 redirect execution | Parked | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 103 | Cross-brand cannibalization detection (Agency) | Parked | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 104 | Historical audit score trending | Parked | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 105 | Automated llms.txt upload to customer server | V1.5+ | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 106 | Entity Check quota rollover | Parked | CLUSTER 5 — GEO AUDIT + CANNIBALIZATION DETECTOR |
| 107 | Brand Kit (free-text input) | V1 | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 108 | Brand Kit + boilerplate concatenation | V1 | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 109 | Brief Generator (Sonnet, lazy generation) | V1 | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 110 | Rec-type-specific user-prompt framing | V1 | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 111 | Output token caps (500 / 800 for schema) | V1 | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 112 | Truncation guard + auto-retry | V1 | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 113 | Regenerate button (1/week per brief) | V1 | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 114 | Failure handling + weekly-open refund | V1 | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 115 | Cost cap enforcement before generation | V1 | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 116 | Prompt injection protection (delimiters) | V1 | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 117 | Read-only briefs (no in-app editing) | V1 | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 118 | Structured Brand Kit form (fields, not free text) | Parked | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 119 | Auto-detection of hallucinated brand names | Parked | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 120 | Multiple Brand Kits per brand (personas) | Parked | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 121 | Brand Kit vertical templates | V1.5 | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 122 | Opus routing for hard briefs | Parked | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 123 | Brief tone A/B testing per rec type | Parked (V2) | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 124 | Multi-language briefs | Parked (V2) | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 125 | Brief export formats (PDF, Notion, Google Docs) | V1.5 | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 126 | Guided regeneration ("make it shorter") | V1.5 | CLUSTER 6 — BRIEF GENERATOR + BRAND KIT |
| 127 | 5-source signal composite | V1 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 128 | Google Volume anchor (50% weight) | V1 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 129 | Google Autocomplete signal | V1 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 130 | Google Trends signal | V1 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 131 | Reddit discussion signal + subreddit rec | V1 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 132 | LLM (Haiku) brainstorm expansion | V1 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 133 | Semantic dedup (embeddings, ≥0.90 similarity) | V1 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 134 | Competitor Citation Reverse-Lookup | V1 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 135 | Competitor Site Scraping (on-demand) | V1 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 136 | Competitor mining fallback (no competitors added) | V1 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 137 | Weekly discovery run (jittered) | V1 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 138 | Manual approval per candidate | V1 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 139 | Keywords Everywhere API integration | V1.5 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 140 | Multi-market / multi-locale discovery | V1.5 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 141 | Full Reddit rec type (own scorecard + attribution) | V1.5 (Forum Monitor) | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 142 | Quora as second discussion source | V1.5 (Forum Monitor) | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 143 | Guided brainstorm regeneration | V1.5 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 144 | Prompt candidate export (CSV/PDF) | V1.5 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 145 | Ahrefs/SEMrush integration | Parked | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 146 | Real absolute LLM query volumes | Parked | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 147 | Auto-add discovered prompts (skip approval) | Parked (V2) | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 148 | Prompt candidate filtering/search UI | V1.5+ | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 149 | Historical discovery run history | V1.5+ | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 150 | Cross-account competitor benchmarking | Parked (V2) | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 151 | Automated competitor discovery from scratch | V1.5+ | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 152 | Custom discovery cadence | V1.5 | CLUSTER 7 — PROMPT DISCOVERY + COMPETITOR MINING |
| 153 | Tasks Workflow (4-state lifecycle) | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 154 | Task deadline (optional, default 30 days) | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 155 | Task notes field | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 156 | Un-ship window (24 hours) | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 157 | Task expiration (90 days + 7-day grace) | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 158 | "Visibility Trend Since You Shipped" (Attribution Tracker, demoted) | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 159 | 60-90 day default measurement window (was 28-day) | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 160 | Day-28 "early signal" interim readout | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 161 | Leading-indicator framing (not causal claim) | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 162 | Confidence flags (low sample completeness / tier change) | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 163 | No-change threshold (<5% = "no measurable change") | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 164 | Multi-prompt aggregate + drill-down | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 165 | Cumulative lift dashboard (across all tasks) | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 166 | Mid-window snapshots (day 7/14/21) | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 167 | Auto-verification of shipped work | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 168 | Weekly email digest of attribution results | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 169 | Statistical confidence intervals on lift | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 170 | Citation-rate attribution (2nd metric) | V1.5 | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 171 | Bulk task actions | Parked (V1.5+) | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 172 | Reversing measured (terminal) tasks | Parked (V1.5) | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 173 | Task delegation/assignment to teammates | Parked (V2) | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 174 | Task templates | Parked (V2) | CLUSTER 8 — ATTRIBUTION ("VISIBILITY TREND SINCE YOU SHIPPED") + TASKS WORKFLOW |
| 175 | Content Gap rec | V1 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 176 | On-Page Rewrite rec | V1 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 177 | Schema Fix rec | V1 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 178 | Freshness/Decay rec | V1 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 179 | Per-LLM Platform-Specific rec | V1 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 180 | Prompt Recommendation rec | V1 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 181 | Cannibalization Fix rec | V1 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 182 | Competitor Prompt Mining rec | V1 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 183 | Reddit/Quora Engage rec (full standalone) | V1.5 (Forum Monitor) | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 184 | Win-Adjacent Expansion rec | V1.5 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 185 | Intent/Funnel Balance rec | V1.5 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 186 | Negative Prompt Recommendation rec | V1.5 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 187 | Uniform impact-based ranking (no rec-type hierarchy) | V1 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 188 | Conflict priority (Cannibalization > On-Page Rewrite) | V1 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 189 | Feature-flag guards for V1.5 rec types | V1 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 190 | Custom rec types (customer-defined triggers) | Parked (V2) | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 191 | Bulk brief regeneration | V1.5 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 192 | Rec type A/B testing | Parked (V2) | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 193 | Cross-rec-type attribution comparison | V1.5+ | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 194 | Per-customer rec type disabling | V1.5 | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 195 | Rec type dependency chains | Parked (V2) | CLUSTER 9 — REC TYPES (12 TOTAL: 8 V1 + 4 V1.5) |
| 196 | Continuous Reddit + Quora monitoring | V1.5 | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 197 | Two-tier thread detection (Tier A/B) | V1.5 | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 198 | Two-pass filter architecture | V1.5 | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 199 | Sentiment + brand-safety filter | V1.5 | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 200 | Risk Level indicator (Low/Med/High) | V1.5 | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 201 | Engagement briefs (angle + talking points, no scripted text) | V1.5 | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 202 | Snapshot-and-diff attribution | V1.5 | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 203 | Cross-customer thread cap (max 3/week) | V1.5 | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 204 | Vertical-aware source weighting | V1.5 | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 205 | Additional forum sources (HN, Stack Exchange) | Parked (V2) | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 206 | Real-time/viral thread monitoring | Parked (V2) | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 207 | Reddit account linking for verified authorship | Parked (V2) | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 208 | Multi-language forum monitoring | Parked (V2) | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 209 | ML-based tier classification | Parked (V2) | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 210 | Full comment draft generation (opt-in, disclosed) | Parked (V2) | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 211 | Customer engagement history tracking | Parked (V2) | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 212 | Cross-thread narrative arc detection | Parked (V2) | CLUSTER 10 — FORUM MONITOR (REDDIT + QUORA) |
| 213 | AI Insights tab (dedicated section) | V1 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 214 | Competitor Weakness Radar | V1 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 215 | Prompt Performance Ranking | V1 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 216 | LLM Ranking Card | V1 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 217 | Progressive disclosure / unlock messaging | V1 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 218 | Zero-net-new-LLM-cost design | V1 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 219 | Google Analytics (GA4) integration | V1 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 220 | AI Insights Weekly Digest | V1.5 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 221 | Category Baseline Comparison | V1.5 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 222 | Attribution Success Streak | V1.5 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 223 | Insights personalization (by role) | V1.5 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 224 | Insights export (PDF/CSV) | V1.5 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 225 | "Why is this?" AI explanations | V1.5 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 226 | Full custom insight builder | Parked (V2) | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 227 | Real-time insight alerts (e.g. Slack push) | Parked (V2) | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 228 | ML-based anomaly detection | Parked (V2) | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 229 | Insights sharing / white-label for agencies | Parked (V2) | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 230 | Historical insight trending | V1.5+ | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 231 | Insight subscription (pick which insights to see) | V1.5+ | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 232 | Shopify revenue attribution | V1.5 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 233 | Google Search Console integration | V1.5 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 234 | GSC video/social property data pull | V1.5 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 235 | Video/Reel Optimization rec type | V1.5 | CLUSTER 11 — FREE FEATURES (AI INSIGHTS TAB) |
| 236 | LLM engine count: 4 in V1 | V1 | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 237 | Copilot support | V1.5 | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 238 | 9-LLM expansion (Grok, DeepSeek, AI Overviews, AI Mode, + Copilot) | V1.5 | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 239 | Standard tier capped recommender | V1 | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 240 | Per-LLM recs, competitor mining, cannibalization, freshness as Pro+ exclusives | V1.5 | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 241 | Billing (Stripe subscriptions) | V1 (ship-blocker) | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 242 | Auth / user management | V1 (ship-blocker) | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 243 | Domain ownership verification | V1 (ship-blocker) | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 244 | White-label for agencies | V1.5 | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 245 | Free public GEO Audit tool | V1.5 | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 246 | DataForSEO integration | V1.5 | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 247 | Public API access | Parked (V2) | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 248 | Ahrefs/SEMrush integration (project-wide) | Parked (V2) | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 249 | Mobile UX polish | Parked (V2) | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 250 | Multi-language UI | Parked (V2) | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 251 | Agentic auto-execution | Parked (V2) | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 252 | No-code workflow builder | Parked (V2) | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |
| 253 | CMS auto-publish (WordPress, etc.) | Parked (V2) | CROSS-CUTTING / PROJECT-LEVEL ITEMS (FROM DECISION_LOG.MD — NOT CLUSTER-SPECIFIC) |

---

### 2. DECISION_LOG

Source: `/Users/tejsuniverse/Claude Code/ClerAEO/docs/DECISION_LOG.md`. Note the log's own "Open Decisions" section states **none currently open** at cluster level; clusters not yet deep-dived are: Recent Citations, Competitors panel, Recommendation Core, Audit System, Prompt Intelligence, Brief Generation, Attribution Loop, Forum Signals, Foundations, Engineering Standards. Two decisions remain open at project level — see FR-10.

#### 2a. Decisions by series (ID → locked choice)

**Project-level (P1–P20)**

| # | Locked choice |
|---|---|
| P1 | ICP = D2C brands + D2C agencies managing 5–15 brands |
| P2 | Positioning = "Profound features. Otterly Starter pricing." |
| P3 | Pricing Standard = $29/mo, 1 brand, 15 prompts, no recommender *(superseded on the recommender point by FR-6)* |
| P4 | Pricing Pro = $59/mo, 1 brand, 30 prompts, recommender included |
| P5 | Pricing Studio = $149/mo, 5 brands, 30 prompts |
| P6 | Pricing Agency = $299/mo, 10 brands, 30 prompts |
| P7 | Refresh rate = daily, all tiers |
| P8 | LLM engines tracked = 5 (ChatGPT, Perplexity, Gemini, Claude, Copilot), bundled *(superseded by FR-2: V1 = 4, Copilot dropped)* |
| P9 | Frontend = Next.js + React + TypeScript + Tailwind |
| P10 | Backend API = Node.js + TypeScript |
| P11 | Recommender service = Python + FastAPI (separate microservice) |
| P12 | Database = PostgreSQL + pgvector (no separate vector DB at V1) |
| P13 | Job orchestration = BullMQ (Redis-backed) |
| P14 | Crawler = Playwright (existing, reuse) |
| P15 | LLM routing = Haiku 4.5 (simple) → Sonnet 4.6 (default) → Opus 4.8 (YMYL only) |
| P16 | Prompt caching = ON from day 1 *(the claimed 40% saving is repudiated by FR-4 item 7)* |
| P17 | Batch API = use for nightly runs (50% off async) |
| P18 | Multi-tenancy = `account_id` + `brand_id` on every new table, row-level |
| P19 | Vertical templates = blank at V1, customize live for first 5 clients |
| P20 | Cost target = ~$5.50/brand Standard, ~$15/brand Pro, 68–81% margins *(**REPUDIATED** by FR-3 — see §4c)* |

**Cluster 1 — Visibility (V1–V15)**

| # | Locked choice |
|---|---|
| V1 | Visibility formula = composite `(mention_rate × 0.50) + (position_quality × 0.30) + (llm_coverage × 0.20)` |
| V2 | Weights = Option A 50/30/20; revisit after 3 months |
| V3 | Position decay = harmonic, `position_score(p) = 100 / p` |
| V4 | Sample count = 2 per (prompt × LLM × day) |
| V5 | Aggregation window = 7-day rolling default, 30-day toggle |
| V6 | Sample timing = split 6am + 6pm UTC |
| V7 | Brand alias storage = JSON column on accounts table |
| V8 | Sentiment tracking = **deferred to V1.5** |
| V9 | Query volume weighting = deferred to V1.5 (DataForSEO) |
| V10 | New-prompt warm-up = 3 samples days 1–2, then 2/day |
| V11 | Cold-start for new competitors = "Collecting data…" badge, first 3 days |
| V12 | "I don't know" responses = excluded from denominator, tracked as indeterminate rate |
| V13 | Confidence indicator = Low (<3 days) / Medium (3–6) / High (≥7) |
| V14 | Brand detection = exact match + alias list in V1; fuzzy in V1.5 |
| V15 | Position parsing = rule-based in V1; LLM-assisted for ambiguous in V1.5 |

**Cluster 2 — Metrics (M1–M19)**

| # | Locked choice |
|---|---|
| M1 | Mention count display = raw integer |
| M2 | Multi-mention in one response = count as 1 |
| M3 | Time window = 7-day rolling (30-day toggle) |
| M4 | Per-LLM breakdown = shown on hover |
| M5 | Position display = 1 decimal place |
| M6 | Position when 0 mentions = "—" (em dash) |
| M7 | Multi-mention same response = best (lowest) position wins |
| M8 | Essay-format parsing = order of first mention |
| M9 | Tied recommendations = average position to all tied brands |
| M10 | Position > 10 = include but log for engineering review |
| M11 | Brand not mentioned = excluded from position calculation |
| M12 | W/W baseline window = previous 7 days (days 8–14 ago) |
| M13 | Minimum data for W/W = 14 days |
| M14 | W/W display threshold = show number only if \|change\| ≥ 5% |
| M15 | Divide-by-zero (prev = 0) = show "—" |
| M16 | Insufficient data = "—" in Change column, no badge |
| M17 | Per-component breakdown = on hover (mention/position/coverage deltas) |
| M18 | Arrow direction = ↑ positive, ↓ negative |
| M19 | Values below threshold = "—", not "flat" or 0% |

**Cluster 3a — LLM Matrix (LM1–LM10)**

| # | Locked choice |
|---|---|
| LM1 | Empty cell, never appeared = "—" |
| LM2 | Empty cell, warm-up < 3 days = "Collecting…" with grey background |
| LM3 | Empty cell, LLM API failure = grey cell + tooltip "Data unavailable" |
| LM4 | Minimum sample size to show a number = ≥ 50 samples per cell |
| LM5 | Brand row sort = by overall visibility ↓, user brand marked "YOU" |
| LM6 | LLM column sort = fixed alphabetical (ChatGPT, Claude, Copilot, Gemini, Perplexity) |
| LM7 | W/W change per cell = on hover only |
| LM8 | Cell trend micro-sparkline = **deferred to V1.5** |
| LM9 | Biggest-gap highlight = bold border on lowest cell in your row, only if gap ≥ 15 points |
| LM10 | Cell coloring = subtle grayscale only, no red/green |

**Cluster 3b — Topic Visibility (TV1–TV10)**

| # | Locked choice |
|---|---|
| TV1 | Who defines topics = customer manual at V1; auto-clustering V1.5 |
| TV2 | Auto-suggest at onboarding = yes, Claude offers groupings, customer approves each |
| TV3 | Minimum prompts per topic = ≥ 3 to display |
| TV4 | Prompt-topic relationship = one topic per prompt in V1; multi-tag V1.5 |
| TV5 | Untagged prompts = bucket at bottom, grey styling, "(Not yet grouped)" |
| TV6 | Sort order default = score DESCENDING, with ascending toggle |
| TV7 | Competitor topic comparison = on hover in V1, only if ≥ 3 shared prompts in that topic |
| TV8 | Topic W/W change = on hover only |
| TV9 | Topic renaming = display only; data keyed on immutable `topic_id` |
| TV10 | Topic × LLM cross-filter = available in V1, flagged "(low confidence)" if < 50 samples |

#### 2b. Deferred to V1.5 (19 items)

| Feature | From cluster | Reason |
|---|---|---|
| Sentiment analysis | Visibility | Not core; adds complexity |
| Query volume weighting | Visibility | Needs DataForSEO ($0.50/brand) |
| Fuzzy brand matching | Visibility | Alias list covers 90% |
| Multi-language / geographic | Visibility | V1 = one market per brand |
| Per-LLM position normalization | Visibility | Wait for real variance data |
| LLM-assisted position classification | Metrics (Position) | Rule-based works for 90% of cases |
| Median position (instead of mean) | Metrics (Position) | Only if outliers become common |
| 30-day / 90-day change display | Metrics (W/W Change) | 7-day sufficient for launch |
| Volume-weighted metrics | Metrics | Needs DataForSEO |
| Buy-intent visibility feature | Metrics / Visibility | Wait for customer demand signal |
| Cell trend sparklines | LLM Matrix | Visual complexity vs value |
| Per-prompt drill-down inside cell | LLM Matrix | Sub-cell noise too high |
| Auto-clustered topics | Topic Visibility | V1 keeps customer in control |
| Multi-tag prompts (multiple topics) | Topic Visibility | Data model change; wait for demand |
| Topic × LLM combined heat-map | Topic Visibility | Compound-filter noise too high |
| Red/green heat coloring | LLM Matrix | Accessibility + minimalism |
| DataForSEO integration | Project-wide | ~$50/mo total, add after 10+ paying customers |
| Free public GEO Audit tool | Project-wide | Lead-gen after V1 launch |
| White-label for agencies | Project-wide | 3-day build; add when first agency asks |

#### 2c. Deferred to V2 (14 items)

| Feature | Reason |
|---|---|
| CMS auto-publish (WordPress, etc.) | Not core to recommendations |
| Agentic auto-execution | Wait for V1 usage data |
| No-code workflow builder | Profound's enterprise feature |
| ML ranker (replaces hand-tuned scoring) | Needs 3 months feedback data |
| YouTube monitoring | Reddit + Quora sufficient |
| Multi-language UI | English-only V1 |
| Mobile UX polish | Web-first |
| Public API access | Not V1 priority |
| Ahrefs/SEMrush integration | $500+/mo, only if enterprise asks |
| Industry baseline benchmarks | Needs 6+ months cross-customer data |
| Trend forecasting | Needs ML |
| Alerting on significant changes | Needs notification infra |
| Adding 6th LLM (Meta AI, Grok) | LLM Matrix expansion; enterprise ask |
| Historical topic performance timeline | Needs longer data horizon |

#### 2d. FR-1 through FR-13 — cross-cutting changes after final review (2026-07-08), reproduced in full

*These are the GLOBAL changes from the 3-agent Opus final review + founder decisions. Cluster-specific changes live at the bottom of each cluster's deep-dive doc under "Changes After Final Review." This section holds only the project-wide ones.*

**FR-1. Two old master docs RETIRED**
`ClerAEO_V1_workflow.docx` and `Cleraeo Final stack.docx` are moved to `/docs/archive/` — they contradicted the deep-dives on scope, cost, cadence, build order. The 11 deep-dive docs + this DECISION_LOG are now the sole source of truth. See `archive/README.md`.

**FR-2. LLM count: V1 = 4 LLMs (Copilot DROPPED), V1.5 = 9 LLMs**
- **V1**: ChatGPT, Perplexity, Gemini, Claude (all have APIs).
- **Copilot dropped from V1** — no API, requires scraping (biggest reliability + cost risk). Returns in V1.5.
- **V1.5 = 9 engines**: the above + Copilot, Grok, DeepSeek, Google AI Overviews, Google AI Mode.
- Every "5 LLMs" reference in the deep-dives now reads "4 in V1."

**FR-3. Pricing & margin floor rule**
- **Rule: every tier holds a 50-60% margin MINIMUM.** Willing to raise prices to hold it.
- Honest costs corrected (the old $5.50/81% numbers were fiction):

| Tier | Revenue | Real cost UNOPTIMIZED | Cost AFTER optimizations | Margin after opt |
|---|---|---|---|---|
| Standard (1×15, 1 sample/day) | $29 | ~$11 (62%) | ~$4-5 | ~84% |
| Pro (1×30, 2 samples/day) | $59 | ~$22-24 (59%) | ~$10-11 | ~81% |
| Studio (5 brands) | $149 | ~$110-120 (⚠️ 20-33%) | ~$47 | ~68% |
| Agency (10 brands) | $299 | ~$220-240 (⚠️ 20-36%) | ~$82 | ~73% |

- **CRITICAL**: the good margins only exist AFTER the cost optimizations are built. Ship without them and Studio/Agency run near break-even. Optimizations are must-build, not nice-to-have.

**FR-4. Must-build cost optimizations (locked)**
1. **Batch API on ChatGPT/Gemini/Claude sampling** — 50% off, ~$6.50/brand saved (Pro).
2. **Perplexity 1 sample/day, not 2** — its $5/1k flat fee is undiscountable/un-batchable; frequency is the only lever. ~$4.50/brand saved.
3. **Standard tier 1 sample/day** (display-heavy, capped recommender). ~$5/brand saved.
4. **Route internal classification to Haiku 4.5** (briefs stay Sonnet).
5. **Cap sampling output ~400 tokens** + truncation-retry guard.
6. **Self-host Playwright** for GEO Audit crawling; paid scraping (Bright Data) ONLY for Copilot in V1.5.
7. **Remove the "40% caching savings"** from all cost math — it does ~nothing on short sampling prompts.
8. **Single crawl + single embedding per content hash** (dedup across GEO Audit, Cannibalization, Prompt Discovery).
- **Cross-customer sample dedup → V1.5** (mainly an Agency/Studio benefit; painful retrofit noted but acceptable).

**FR-5. Attribution DEMOTED (not removed)**
- Renamed "Attribution Tracker" → **"Visibility Trend Since You Shipped."**
- Window widened 28 → **60-90 days**; day-28 = interim "early signal," not final verdict.
- Reframed as **leading indicator**, not causal claim ("here's how visibility moved after you shipped").
- Data collection unchanged (cheap). Full detail in Attribution_DeepDive §13.

**FR-6. Standard tier gets a CAPPED recommender (contradiction resolved)**
- Standard HAS a recommender, capped: **3 scorecard opens/week**, only **3 rec types** (Content gap, On-page rewrite, Schema fix).
- Per-LLM recs, competitor mining, cannibalization, freshness = **Pro+ only** (upgrade drivers).

**FR-7. Integrations**

| Integration | Tier | Value | Cost to us |
|---|---|---|---|
| Google Analytics (GA4) | **V1** | "AI drove X traffic" | Free |
| Shopify revenue attribution | V1.5 | "AI drove $X sales" | Free |
| Google Search Console | V1.5 | Real query data + **cost optimizer** (replaces paid volume API) | Free |

- All are OPTIONAL, free to us (customer connects own account). Only GSC reduces our cost. None reduce LLM sampling cost.

**FR-8. New bugs fixed (beyond Final_Fixes)**
1. **LLM Matrix single-cell formula** — was degenerate (capped at 84). Re-normalized to 0.625/0.375. Fix ALL worked examples before any demo. (MatrixTopic §C.1)
2. **Impact score formula** — no normalization, "most prompts wins." Added 0-1 query_factor. (RecEngineCore §12.1)
3. **FreeFeatures queries** averaged a nonexistent visibility column. Rewritten to compute from components. (FreeFeatures §13.1)
4. **Freshness rec** can't fire for 14 days (needs W/W) — documented. (RecTypes §12)
5. **Schema-fix + On-page-rewrite** depend on GEO Audit → onboarding auto-runs first audit. (GEOAudit §13.1)

**FR-9. PRODUCT FLOOR — confirm these exist or scope them (SHIP-BLOCKERS)**
Absent from all 16 docs. A paid multi-tier SaaS cannot launch without them:
- **Billing** (Stripe subscriptions) — recommend Stripe hosted checkout, don't build custom.
- **Auth / user management** — recommend Supabase or Clerk (also gives multi-tenancy/RLS nearly free).
- **Domain ownership verification** — before crawling/auditing a customer's site.
**ACTION: confirm these already exist in the current dashboard, or add ~1-2 weeks to build.**

**FR-10. Still-OPEN decisions (NOT locked — need founder/eng input)**
- **Prompt surface count** (Prompt Discovery §8.1) — how many candidates to show. Decide with engineer.
- **Google Ads MCC account owner + timeline** (Prompt Discovery §14.2) — critical-path external dependency, no owner. Start this week.

**FR-11. Launch strategy (from adversarial review)**
- **Launch NARROW to design partners**, not public self-serve. Frame: "your data improves over 2 weeks."
- **Lead with the real edge**: daily 4-LLM tracking + per-LLM specific recs ("Copilot pulls from Bing" style). Hard to copy.
- **Do NOT market**: Reddit monitoring (V1.5) or attribution-as-proof (demoted). Two of four claimed moats aren't real at V1.
- **Front-load day-1 value**: make GEO Audit + Competitor Weakness Radar the onboarding centerpiece so the first session isn't an empty "Collecting…" screen (the trial-churn window).

**FR-12. Data moat strategy (long-term, deliberate)**
- **Narrow ICP is a DATA strategy, not just go-to-market.** 100 customers in one vertical = a longitudinal AEO dataset nobody else has; 100 spread across verticals = weak data.
- **Preserve structured sample data FOREVER** (raw text 90 days, extracted structured data indefinitely). This accumulated dataset is the real long-term moat — enables Category Baseline (V1.5), trend prediction (Year 1-2), and eventual forecasting (Year 2+).
- Storage is cheap: managed Postgres $25-50/mo handles hundreds of brands.

**FR-13. Honest timeline**
- **Narrow useful V1** (sampling + scoring + dashboard + gap detector + scorecards + briefs + GEO Audit): **6-8 weeks**, 1 engineer + founder full-time, buying infrastructure (Supabase/Clerk/Stripe) not building it.
- **Full V1 as specced**: 3-4 months realistic. Semi-full-time: 5-6 months.
- Coding tools help ~30-40% (boilerplate/CRUD), NOT the hard parts (scrapers, LLM tuning, multi-tenant edge cases).

---

### 3. Existing competitive study

Source: `.../study/Competitive_Study_and_Recommendations.md`. Advisory only — studies five competitors (**Menttion, Peec AI, Otterly, Sixthshop, Searchable**) against the 105 locked V1 features. **An idea matching any ID below is a duplicate of prior analysis, not a new finding.**

> ⚠️ The study itself flags `06_Competitive_Improvements.docx` as **STALE** — it predates the Searchable study and lacks the Searchable profile, Lens F (VF1–VF12), D25–D39, and F8–F9. Do not treat that DOCX as the current study.

#### 3a. Tagged decisions D1–D39

| # | Decision | Tag | Timing |
|---|---|---|---|
| D1 | Add Share of Voice metric | ADD | V1 |
| D2 | Add citation-source channel classification | ADD | V1 |
| D3 | Ensure raw-response evidence view in per-prompt drill-down | ADD/IMPROVE | V1 |
| D4 | Add robots.txt per-bot crawlability check + generator | ADD | V1 |
| D5 | Prominent quota-transparency UI on capped tiers | ADD | V1 |
| D6 | Shared prompt library across brands (Agency tier) | ADD | V1 (Agency) / V1.5 |
| D7 | Pull a basic Sentiment read into V1 | IMPROVE | V1 (reconsider) |
| D8 | Adopt ClickHouse OLAP tier for metric time-series | IMPROVE | V1 build |
| D9 | Structured-output-per-capability LLM calls | IMPROVE | V1 build |
| D10 | Store raw answer + idempotent metric recompute | IMPROVE | V1 build |
| D11 | Shopify integration via public feed, no OAuth | IMPROVE | V1.5 |
| D12 | Free instant "simulated preview" as acquisition hook | ADD | V1.5 |
| D13 | Gap analysis as a dedicated ranked view (gap score) | IMPROVE | V1.5 |
| D14 | Keep real multi-engine sampling as differentiator | KEEP | V1 |
| D15 | Keep recommendation depth (8 rec types + briefs) | KEEP | V1 |
| D16 | Keep honest attribution ("Trend Since You Shipped") | KEEP | V1 |
| D17 | Keep 4-LLM bundle (no per-engine base pricing) | KEEP | V1 |
| D18 | Query fan-outs | **DEFER** | V1.5 |
| D19 | Agent analytics / server-log crawler tracking | **CUT/DEFER** | V2 |
| D20 | 58 connectors / services marketplace | **CUT** | — |
| D21 | MCP server + public API + Looker connector | **DEFER** | V1.5+ |
| D22 | Reprice Studio/Agency upward OR hold as wedge | RE-PRICE | founder call |
| D23 | Per-engine add-ons for V1.5 9-LLM expansion | RE-TIER | V1.5 |
| D24 | Referral program | ADD | V1.5 |
| D25 | Paywall-after-value onboarding (≤2 min, plan screen only after first report is running) | ADD | **V1 — week 1** |
| D26 | Colour-annotated narrative + backing claims table for all qualitative output | ADD | V1 |
| D27 | Cell-tint all numeric grids (one `cellTint()` helper, no new chart components) | IMPROVE | **V1 build — do first** |
| D28 | `<MetricPanel>` template — hero number outside chart, delta chip, definitional subtitle, footer sample size | IMPROVE | V1 build |
| D29 | Favicons as identity anchors; chips replace status sentences; three-tier vocabulary | IMPROVE | V1 |
| D30 | Drawers over navigation — decide before building screens | IMPROVE | **V1 build — architectural** |
| D31 | Auto-detect brand + suggest competitors as favicon chips; `Continue` disabled-until-valid as only validation UI | ADD | V1 |
| D32 | Proposed-prompt backlog as a standing upgrade lever (Selected/Deselected/Discard — nothing deleted) | ADD | V1 |
| D33 | Build 4 chart forms in V1, not a full vocabulary; prefer a tinted table for the 5th | KEEP/CUT | V1 |
| D34 | Nullable `workspace_id` on core tables now, so agency multi-tenancy is a migration not a rewrite | IMPROVE | V1 build |
| D35 | Sell cadence (weekly → daily) as the upgrade axis, not just prompt volume | RE-TIER | founder call |
| D36 | Consider a sub-$50 single-brand tier below Searchable's $125 floor | RE-PRICE | founder call |
| D37 | Server-log / AI-traffic ingestion — still Beta even at Searchable's scale | **CUT/DEFER** | V2 |
| D38 | Shopping / product-carousel visibility | **CUT** | — |
| D39 | Agency Pitches / Convert-to-Client motion | **DEFER** | V1.5+ |

#### 3b. Must-have V1 feature suggestions F1–F9

| # | Feature | Cost | Confidence |
|---|---|---|---|
| F1 | Share of Voice metric | LOW | High |
| F2 | Citation-source channel classification (Editorial / Review / Reddit-UGC / YouTube / Marketplace / Press / Own-site) | LOW | High |
| F3 | Raw AI-response evidence view (verbatim answer + highlighted brand/competitor mentions + clickable sources) | LOW-MED | High |
| F4 | Quota-transparency meters ("18/50 prompts", "3/3 recs this week") | LOW | High |
| F5 | India-market localization (India-first prompt sourcing; Nykaa/Amazon.in/Reddit-India citation sources; INR pricing) | MED | High |
| F6 | Basic Sentiment read (positive / neutral / negative per mention) — a V1.5→V1 pull | MED | Medium |
| F7 | Shared prompt library across a brand's/agency's reports | MED | Medium |
| F8 | Paywall-after-value onboarding (≤2 min) — URL → auto-detected brand → reach → scan → suggested competitors → "first report running" → then plan | LOW | High |
| F9 | Colour-annotated narrative + claims table (strengths green, weaknesses red, above a filterable table of the same records) | LOW | High |

Study's own framing: F1–F4 = cheap credibility/parity fixes; F5 = ICP-critical (India-first beachhead); F6–F7 = founder judgment calls. Timeline gate: F1–F4 pass the 6–8 week narrow-launch test; F5 non-negotiable for launch market; F6/F7 fall back to V1.5 / Agency-only if they threaten timeline.

#### 3c. Lens findings A–F

**Lens A — Cost & efficiency**

| ID | Finding (source) |
|---|---|
| A1 | Simulated/modeled estimates replace live engine sampling entirely — near-zero per-run cost, at the price of fidelity + mandatory disclaimers; viable only as a free instant preview at acquisition (Sixthshop) |
| A2 | One structured-output LLM call per capability (8 tasks → merged JSON blob) — cleaner, cacheable, cheaper than a monolithic prompt (Sixthshop) |
| A3 | Postgres for config + ClickHouse for the metric/citation fact tier; ReplacingMergeTree + materialized views make metrics idempotent/auditable (Peec) |
| A4 | Temporal for durable, rate-limit-aware orchestration of flaky multi-engine calls (Peec) |
| A5 | Two-pass cheap→expensive filtering cuts ~80% of LLM calls; Batch API for nightly runs — matches locked FR-4 (Menttion) |
| A6 | Shopify via public product feed (`/products.json`), no OAuth (all) |
| A7 | Rate-limit recommendations on the cheap tier (Otterly 3/week on Lite) — validates our Standard capped recommender exactly (Otterly/Menttion) |

**Lens B — Feature depth**

| ID | Finding |
|---|---|
| B1 | Share of Voice is universal and headline-level; we don't expose it. Pure SQL over our fact table |
| B2 | Citation-source channel classification (Editorial / Review site / Reddit-UGC / YouTube / Marketplace / Own-site / Press) is in all four; for wellness/skincare ICP this *is* the PR playbook |
| B3 | Raw-response evidence layer — every competitor lets the user open the verbatim AI answer with highlighted mentions + sources; the credibility layer |
| B4 | Query fan-outs — decomposing a prompt into the sub-queries engines actually run; differentiated depth, speculative ROI; **defer** |
| B5 | Sentiment — universal; we deferred to V1.5; matters more than average for reputation-sensitive wellness/skincare |
| B6 | Gap analysis as a dedicated ranked view with a "gap score" (Peec) — we have the detector but should surface it as a first-class rankable list |

**Lens C — Workflow & UX**

| ID | Finding |
|---|---|
| C1 | AI-suggested competitors + AI-suggested prompts at onboarding (Peec, Otterly); we have topic auto-suggest + competitor mining fallback, so parity is close |
| C2 | Shared prompt library reusable across brand reports (Otterly) — agency efficiency win; ours is per-brand |
| C3 | Prominent quota transparency ("15/50", "0/100 this month") — makes capped tiers feel fair; cheap |
| C4 | Recommendations as a Suggested → To-Do → Archive board — matches our scorecard-lifecycle + tasks; parity |
| C5 | Right-side slide-out drill-down drawers preserve context vs full-page nav |

**Lens D — Technical workarounds**

| ID | Finding |
|---|---|
| D1 | ClickHouse OLAP tier for metrics (Peec) — see A3 |
| D2 | Structured-output-per-capability LLM calls (Sixthshop) — see A2 |
| D3 | Store raw `answer_md` + recompute metrics idempotently (Peec) — auditable; lets us change formulas without re-sampling |
| D4 | Public Shopify feed no-OAuth (all) — see A6 |
| D5 | MCP server + public REST API as a Pro+ outbound feature (Peec, Otterly) — defer to V1.5+ but design for it |
| D6 | Looker Studio connector (Otterly) — BI export for agency reporting; V1.5+ |

*(Note: the Lens D IDs D1–D6 collide numerically with the tagged-decision IDs D1–D39. Always qualify as "Lens D3" vs "decision D3".)*

**Lens E — Packaging & pricing**

| ID | Finding |
|---|---|
| E1 | Prompt quota is the universal metering unit (Otterly 15/100/400, Peec /50); ours aligns |
| E2 | Otterly ladder: Lite $29 (15 prompts, 3 recs/wk) / Standard $189 (100) / Premium $489 (400); +100 prompts $99; per-engine add-ons (Gemini/AI Mode $59, Claude $109); annual −15% |
| E3 | Our ladder ($29/$59/$149/$299) matches at entry but undercuts Otterly's mid/high tiers by ~2× — deliberate wedge or underpricing |
| E4 | Per-engine add-on revenue (Menttion, Otterly) — monetization path for the V1.5 9-LLM expansion without raising base price |
| E5 | Referral program (Peec: friend 30% off, referrer ~$84–93) — cheap growth lever |
| E6 | Agency partner program (Otterly, Menttion) — our Agency tier should carry white-label + shared prompt library |
| E7 | Searchable metered on tracked prompts AND projects (100/1, 500/10, 1250/∞), unlimited users every tier; seat-based pricing is dead in this category; their $125 floor leaves the single-brand/solo band unserved — a wedge they cannot close without cannibalising the $400 tier |
| E8 | Searchable ships MCP + public API on every tier — integrations are table-stakes signalling, not a revenue line; confirms D21 (defer) costs no deals but shipping it wins none |
| E9 | Cadence is an unexploited pricing axis; weekly runs on a tight prompt set produce the same decisions at a fraction of inference cost — sell cadence as the upgrade path since it maps to COGS |

**Lens F — Visual & information design (Searchable-derived, IDs `VF#`)**

| ID | Finding |
|---|---|
| VF1 | **Colour-annotated narrative** — analyst prose with every evaluative phrase inline-underlined green (strength) / red (weakness), two-item legend, provenance date, source count, per-model selector, above a filterable Claims table of the same records. One data structure, two presentations. Implementation = generation-prompt change (emit `{phrase, polarity, source, model}`) + span rendering, not a new component. *Study calls this the single highest-value pattern.* |
| VF2 | Chips, badges and favicons replace sentences — `✓ Yes`/`✗ No`, `Positive`/`Negative`, `Owned`/`Earned`/`Social`; Topic Rankings grid renders ranks #1–#10 using only brand favicons, own brand ringed green |
| VF3 | Three-tier status vocabulary, never binary — `Leading`/`Competitive`/behind, `Critical`/`Developing`/healthy; the amber tier is what makes the green mean something |
| VF4 | One hero metric per panel, number set large and *outside* the chart, signed+coloured delta beside it (en-dash, not `0.0%`, when flat); the chart holds the shape of the answer, not the answer |
| VF5 | Tint the numeric tables you already have — background-tinted cells are the cheapest upgrade from "table" to "visualization", a CSS function not a chart library; ship the ramp legend with a direction note when the scale is inverted |
| VF6 | Fit-to-purpose chart vocabulary, not one type reused (Searchable: 13 forms); for ClerAEO the lesson is the principle — build 4 forms in V1, prefer a tinted table for the 5th |
| VF7 | Drawers over navigation — overlay with parent dimmed, internal breadcrumb, deep-linkable URL; because drill-down is free, top-level views are permitted to be sparse. Upgrades C5 from UI nicety to architectural decision made *before* building screens |
| VF8 | Card subtitle = the metric's definition; card footer = the sample size — replaces a glossary and most "how is this calculated?" support; sample size is what makes a small player's numbers credible |
| VF9 | Density inversion — near-empty onboarding (one question per screen, no chrome, huge margins) → dense dashboards once productive; whitespace affordable only because the system pre-did the work |
| VF10 | Agent output as a structured analyst report, not a chat blob — every load-bearing claim bolded so a skim of the bold carries the argument, then priority-ranked tables, process collapsed behind `Worked for 1m 49s` |
| VF11 | **Counter-lesson (do better)** — (a) they use their brand accent as their negative colour, so a rising line reads as alarming; pick a brand-independent hue for primary trend series; (b) their heatmaps encode magnitude only in hue on a red↔green ramp, worst case for deuteranopia; add a saturation or weight step |
| VF12 | Paywall placement is information design too — 6 steps, ~95s: URL → brand name (`Tab`-to-accept ghost suggestion) → reach A–E → scanning → competitors (8 suggested favicon chips, 3 required + 2 optional) → "Running your first report" showing the user's own logo → *then* the plan screen. Also: `Continue` disabled-until-valid is their only validation UI — removes an entire class of error-state design work |

**Open questions the study left to the founder** (an idea restating one of these is not new): (1) SoV + source-classification into V1? (2) Basic sentiment V1 or hold V1.5? (3) Shared prompt library Agency-tier V1 or V1.5? (4) Raise Studio/Agency toward Otterly's $189/$489 or hold the low wedge? (5) India localization depth — which local citation sources? (6) Do F8 and F9 go into V1 (study recommends yes to both)? (7) Is D27 accepted as a week-one build task? (8) D30 must be decided before screens are built — confirm. (9) Cadence-as-upgrade (D35) and sub-$50 tier (D36) — pursue or stay upmarket?

---

### 4. Cost baseline

Source: `/Users/tejsuniverse/Claude Code/ClerAEO/Codes/theAEO/docs/costing/EXPENDITURES.md`. One section per feature; every build session adds rows to its feature's section and updates that feature's subtotal AND the grand total.

#### 4a. Per-feature actuals — 10 built features

| # | Feature | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 1 | Onboarding (signup → wizard → first scan → dashboard) | 25–34 h | $0 | ~$0.03–0.05 per onboarding (Haiku: profile + competitors; Sonnet: prompts) + first-scan cost |
| 2 | Competitor Analysis (SoV + Leaderboard + Gap Signal) | ~11 h | $0 | $0 — pure computation, no LLM calls |
| 3 | Sources & Citations (Classification + Page Checks + Citation Gaps) | ~11.5 h | $0 | $0 LLM — deterministic rules; max 8 HTTP fetches/page-load, 7-day cache |
| 4 | AI Search Health Audit (GEO Audit) | ~17 h | $0 | ~$0.03 per audit (~$0.028: 10 Haiku entity checks + embeddings) |
| 5 | Recommendation Engine + Scorecards (keystone) | ~16.5 h | $0 | $0 — fully deterministic |
| 6 | Brief Generator + Brand Kit | ~11 h | ~$0.05 (live Sonnet test) | ~$0.009–0.02/brief (Sonnet, 90% input cached) → ~$0.35–0.50/brand/month; hard cap $2/workspace/month |
| 7 | AI Insights Tab + GA4 | ~11.5 h | $0 | $0 — pure computation; GA4 Data API free tier |
| 8 | Billing + Packaging (Stripe + Entitlements) | ~14.5 h | $0 | Stripe fees as COGS: 2.9%+30¢ intl / ~2% India per transaction |
| 9 | Tasks Workflow + Visibility Trend (Attribution ⭐) | ~17 h | $0 | $0 — pure computation, no LLM |
| 10 | Prompt Intelligence (Discovery + Competitor Mining) | ~20.5 h | ~$0.02 (test spend) | ≈$0.05–0.08/brand/month (~$0.01/weekly run + ~$0.001 embeddings + $0.02–0.05 per on-demand scrape) |
| | **TOTAL** | **155–165 h** | **~$0.05** | **~$0.03–0.05/onboarding + ~$0.03/audit + ~$0.35–0.50/brand/mo briefs + Stripe fees** |

**Dedup cross-reference — several study proposals are already BUILT**, per this file: Share of Voice + leaderboard + gap signal (Feature 2), source-type classification + citation gaps (Feature 3), robots.txt 16-bot parser + llms.txt generator (Feature 4), quota meter (Feature 5), GA4 (Feature 7), Stripe billing + entitlements (Feature 8), Visibility Trend / attribution (Feature 9), prompt discovery + competitor mining (Feature 10).

#### 4b. Costing methodology in use

- **Model split: Haiku for classification, Sonnet for generation.** Haiku 4.5 handles internal classification, entity checks, profile/competitor suggestion and prompt-candidate classification; Sonnet handles briefs and prompt generation. (FR-4 item 4; P15 routing ladder Haiku → Sonnet → Opus for YMYL only.)
- **Prompt caching** on generation — Brief Generator runs a 2K-token cache floor with ~90% of input cached, cache hit confirmed in a live test. *Caveat: FR-4 item 7 removes the claimed 40% caching saving from sampling cost math — caching helps long-boilerplate generation, not short sampling prompts.*
- **Output token caps** — 500 tokens (800 for schema) with a truncation guard + auto-retry; FR-4 item 5 caps sampling output at ~400 tokens with a truncation-retry guard.
- **Per-workspace cost caps** — cost cap enforced *before* generation, weekly-open refund on failure, hard cap $2/workspace/month on briefs; Entity Check has a monthly cap + prioritization; per-tier bulk-scan URL caps.
- **Lazy generation** — briefs generate on demand (Sonnet, lazy), Regenerate limited to 1/week per brief; recommendation refresh piggybacks the existing cron rather than adding runs.
- **Determinism over LLM calls wherever possible** — SoV, leaderboard, W/W, gap signal, source classification, citation analysis, the 5 detectors and 8-rec-type impact formulas, insights rollups and the whole attribution lib are pure computation at $0 running cost.
- **Other levers** (FR-4): Batch API on ChatGPT/Gemini/Claude sampling; Perplexity 1 sample/day; Standard tier 1 sample/day; self-hosted Playwright crawling; single crawl + single embedding per content hash; cached fetches with stale fallback; semantic dedup at ≥0.90 similarity.

#### 4c. ⚠️ AUTHORITY WARNING + FR-3 numbers

> **The bottom "Reference — per-brand running economics" table in `EXPENDITURES.md` (lines 167–174) and the equivalent table in `PROJECT_MEMORY.md` are STALE and REPUDIATED.** DECISION_LOG **FR-3** overrides them and calls the old figures **"fiction"** — verbatim: *"Honest costs corrected (the old $5.50/81% numbers were fiction)"*. Decision **P20** ("Cost target ~$5.50/brand (Standard), ~$15/brand (Pro) after optimization — Healthy 68-81% margins") is repudiated by the same rule.

**Stale, DO NOT USE** — the repudiated table as it still appears in EXPENDITURES.md:

| Tier | Revenue/mo | Cost/mo | Margin |
|---|---|---|---|
| Standard (1 brand) | $29 | $5.50 | 81% |
| Pro (1 brand) | $59 | $15 | 75% |
| Studio (5 brands) | $149 | $75 | 50% |
| Agency (10 brands) | $299 | $150 | 50% |

**AUTHORITATIVE — FR-3 replacement numbers:**

| Tier | Revenue | Real cost UNOPTIMIZED | Cost AFTER optimizations | Margin after opt |
|---|---|---|---|---|
| Standard (1×15, 1 sample/day) | $29 | ~$11 (62%) | ~$4-5 | ~84% |
| Pro (1×30, 2 samples/day) | $59 | ~$22-24 (59%) | ~$10-11 | ~81% |
| Studio (5 brands) | $149 | ~$110-120 (⚠️ 20-33%) | ~$47 | ~68% |
| Agency (10 brands) | $299 | ~$220-240 (⚠️ 20-36%) | ~$82 | ~73% |

**Binding rules for any future cost claim:**
1. **Every tier holds a 50–60% margin MINIMUM.** Prices will be raised to hold it (FR-3).
2. The good margins **only exist after the FR-4 optimizations are built.** Ship without them and Studio/Agency run near break-even; the optimizations are must-build, not nice-to-have (FR-3).
3. **Any cost or margin figure must be sourced to FR-3 / FR-4** — not to P20, not to the EXPENDITURES reference table, not to PROJECT_MEMORY.
4. Do not re-apply the "40% prompt-caching saving" to sampling cost math (FR-4 item 7).

---

### 5. Quick-reject list

The ~30 ideas most likely to be re-proposed by a competitor analysis, each with the row/ID that already covers it. **Covered ≠ agreed** — several are covered *as an explicit CUT or DEFER*, which is itself prior consideration.

| # | Candidate idea | Already covered by | Verdict |
|---|---|---|---|
| 1 | Share of Voice metric | Study **D1** + **F1** (B1); **BUILT** — EXPENDITURES Feature 2 (SoV + leaderboard + gap signal, ~11 h, $0 running) | Already built; not in the 253-row tracker, so tracker absence is not evidence of novelty |
| 2 | Citation-source channel classification (Editorial/Review/UGC/Marketplace/Own-site) | Study **D2** + **F2** (B2); **BUILT** — EXPENDITURES Feature 3 (rule-based classifier, 12/12 fixtures) | Already built |
| 3 | Raw / verbatim AI-response evidence view with highlighted mentions | Study **D3** + **F3** (B3) | Prior proposal, V1 |
| 4 | robots.txt per-bot AI-crawler check + llms.txt generator | Study **D4**; tracker rows **92** llms.txt Generator (V1), **93** staleness indicator (V1); **BUILT** — EXPENDITURES Feature 4 (16-bot robots parser) | Already built |
| 5 | Quota-transparency meters ("18/50 prompts") | Study **D5** + **F4** (C3); **BUILT** — EXPENDITURES Feature 5 (quota meter in OpportunitiesPanel) | Already built |
| 6 | Shared prompt library across brands / agency reports | Study **D6** + **F7** (C2) | Prior proposal, founder call (Agency V1 vs V1.5) |
| 7 | Sentiment analysis / per-mention sentiment | **V8** DEFER V1.5; §2b V1.5 deferral; tracker rows **13** Sentiment tracking on mentions (V1.5), **32** Sentiment-weighted mentions (V1.5), **199** Sentiment + brand-safety filter (V1.5); study **D7**/**F6** (B5) proposes pulling a basic read to V1 | Covered; open founder call, not new |
| 8 | Query fan-outs / sub-query decomposition | Study **D18 DEFER V1.5** (B4) | Explicitly deferred |
| 9 | Agent analytics / server-log AI-bot traffic ingestion | Study **D19 CUT/DEFER V2** and **D37 CUT/DEFER V2** (still Beta even at Searchable's scale) | Explicitly cut/deferred |
| 10 | MCP server / public REST API / Looker Studio connector | Study **D21 DEFER V1.5+** (Lens D5/D6), **E8** (wins no deals); tracker row **247** Public API access (Parked V2); §2c V2 deferral | Explicitly deferred |
| 11 | 58 connectors / services marketplace | Study **D20 CUT** — off-thesis; FR-7 holds the narrow 3-integration footprint | Explicitly cut |
| 12 | Shopping / product-carousel / marketplace visibility | Study **D38 CUT** — off-thesis unless ecom ICP | Explicitly cut |
| 13 | Add more LLM engines (Grok, DeepSeek, Meta AI, AI Overviews, AI Mode, Copilot) | **FR-2** (V1 = 4, Copilot dropped; V1.5 = 9); tracker rows **236** 4 in V1 (V1), **237** Copilot (V1.5), **238** 9-LLM expansion (V1.5), **56** 6th+ LLM columns (Parked V2); §2c V2 | Covered with fixed timing |
| 14 | Per-engine paid add-ons | Study **E4** + **D23 RE-TIER V1.5**; **D17 KEEP** 4-LLM bundle at V1; **P8** bundled to avoid Otterly's add-on trap | Covered; V1.5 only |
| 15 | Simulated / modeled free instant preview | Study **A1** + **D12 ADD V1.5**; **D14 KEEP** real sampling as the differentiator | Covered, V1.5 acquisition hook only |
| 16 | ClickHouse OLAP tier for metrics | Study **A3** / Lens **D1** / decision **D8** (V1 build); note **P12** locks Postgres+pgvector | Prior proposal; conflicts with P12 |
| 17 | Temporal for orchestration | Study **A4**; **P13** locks BullMQ ("simpler than Temporal for V1 scale") | Considered and decided against for V1 |
| 18 | Store raw answers + idempotent metric recompute | Study Lens **D3** / decision **D10** (V1 build); **FR-12** (raw text 90 days, structured data forever) | Covered |
| 19 | Structured-output-per-capability LLM calls | Study **A2** / Lens **D2** / decision **D9** (V1 build) | Covered |
| 20 | Two-pass cheap→expensive filtering / Batch API | Study **A5**; **FR-4 item 1**; **P17**; tracker row **198** Two-pass filter architecture (V1.5) | Already locked |
| 21 | Shopify integration (public feed, no OAuth) | Study **A6** / Lens **D4** / decision **D11**; **FR-7** Shopify = V1.5; tracker row **232** (V1.5) | Covered, V1.5 |
| 22 | Google Search Console integration | **FR-7** GSC = V1.5 (also the cost optimizer); tracker rows **233** (V1.5), **234** GSC video/social pull (V1.5) | Covered, V1.5 |
| 23 | GA4 / "AI drove X traffic" | **FR-7** GA4 = **V1**; tracker row **219** (V1); **BUILT** — EXPENDITURES Feature 7 | Already built |
| 24 | Paywall-after-value / sub-2-minute onboarding, auto-detect brand, suggested competitor chips | Study **D25**, **D31**, **F8** (VF12, VF9); **FR-11** front-load day-1 value; tracker row **97** onboarding auto-run audit (V1), row **44** topic auto-suggest at onboarding (V1); EXPENDITURES Feature 1 (3-step AI wizard built) | Covered and partly built |
| 25 | Colour-annotated narrative + claims table | Study **D26** + **F9** (VF1) | Prior proposal, V1 |
| 26 | Cell-tinted numeric grids / heatmaps / red-green coloring | Study **D27** (VF5), **D33** (VF6), **VF11b** accessibility counter-lesson; **LM10** locks grayscale-only, no red/green; tracker rows **40** Grayscale-only cell heat-shading (V1), **55** Red/green heat coloring (V1.5+), **54** Topic × LLM heat-map (V1.5) | Covered; conflicts with locked LM10 |
| 27 | Drill-down drawers instead of page navigation | Study **C5** + **VF7** + **D30** (architectural, decide before building screens) | Prior proposal |
| 28 | Hero-metric panel template / definitional subtitles / sample-size footers | Study **D28** (VF4, VF8) | Prior proposal |
| 29 | Favicons as identity anchors, status chips, three-tier vocabulary | Study **D29** (VF2, VF3) | Prior proposal |
| 30 | Proposed-prompt backlog as an upgrade lever | Study **D32**; tracker rows **138** Manual approval per candidate (V1), **148** Prompt candidate filtering/search UI (V1.5+), **147** Auto-add discovered prompts (Parked V2) | Covered |
| 31 | Gap analysis as a ranked view with a gap score | Study **D13 IMPROVE V1.5** (B6); tracker row **59** Citation Gap detector (V1) | Covered; detector already V1 |
| 32 | Alerting / notifications on significant changes (incl. Slack push) | §2c V2 deferral; tracker rows **35** Alerting on significant changes (Parked V2), **227** Real-time insight alerts (Parked V2), **168** Weekly email digest (V1.5) | Deferred to V2 |
| 33 | Trend forecasting / predictive visibility | §2c V2; tracker row **34** Trend forecasting (Parked V2); **FR-12** puts forecasting at Year 2+ | Deferred to V2 |
| 34 | Industry / cross-customer baseline benchmarks | §2c V2; tracker rows **18** Industry baseline benchmarks (Parked V2), **79** Cross-account benchmarking (Parked V2), **150** Cross-account competitor benchmarking (Parked V2); **FR-12** Category Baseline is a V1.5 data-moat payoff | Deferred |
| 35 | Multi-language / multi-geography / localization | §2b (Visibility) + §2c V2; tracker rows **16** Multi-language / multi-geo prompts (Parked V2), **124** Multi-language briefs (Parked V2), **140** Multi-market/multi-locale discovery (V1.5), **208** Multi-language forum monitoring (Parked V2), **250** Multi-language UI (Parked V2). **Exception:** study **F5** (India-market localization) is flagged ICP-critical for V1 | Deferred except F5 |
| 36 | YouTube / HN / Stack Exchange / additional forum sources | §2c V2 (YouTube: "Reddit + Quora sufficient"); tracker row **205** Additional forum sources (Parked V2) | Deferred to V2 |
| 37 | Reddit/Quora forum monitoring as a V1 marketing claim | Whole Cluster 10 is **V1.5**; tracker rows **196–204** (V1.5), **183** Reddit/Quora Engage rec (V1.5 Forum Monitor); **FR-11** explicitly says **do NOT market** Reddit monitoring at V1 | Covered; marketing prohibited at V1 |
| 38 | Attribution / causal lift proof as a headline claim | **FR-5** attribution DEMOTED, renamed, 60–90 day window, leading-indicator framing only; **FR-11** do NOT market attribution-as-proof; tracker rows **158–170** (V1.5); study **D16 KEEP** | Covered; framing locked as non-causal |
| 39 | Agentic auto-execution / CMS auto-publish / no-code workflow builder | §2c V2; tracker rows **251** Agentic auto-execution, **252** No-code workflow builder, **253** CMS auto-publish (all Parked V2) | Deferred to V2 |
| 40 | White-label for agencies / agency partner program / pitch-to-client motion | §2b V1.5 deferral (white-label, 3-day build, add when first agency asks); study **E6**, **D39 DEFER V1.5+**, **D34** (nullable `workspace_id` now); tracker rows **244** White-label (V1.5), **229** Insights sharing/white-label (Parked V2) | Deferred |
| 41 | Referral program | Study **E5** + **D24 ADD V1.5** | Deferred to V1.5 |
| 42 | Reprice Studio/Agency upward, or add a sub-$50 tier, or sell cadence as the upgrade axis | Study **D22**, **D35**, **D36** (all "founder call"), **E3**, **E7**, **E9**; **P3–P6** current ladder; **FR-3** margin floor governs any change | Covered; open founder calls |
| 43 | Free public GEO Audit tool as lead-gen | §2b V1.5 deferral; tracker row **245** (V1.5) | Deferred to V1.5 |
| 44 | Fuzzy brand matching | **V14** (V1.5); §2b; tracker row **15** (V1.5) | Deferred to V1.5 |
| 45 | Sparklines / micro-trend charts in matrix cells | **LM8** DEFER V1.5; §2b; tracker row **50** (V1.5) | Deferred to V1.5 |
| 46 | Auto-clustered topics / multi-tag prompts | **TV1**, **TV4**; §2b; tracker rows **52**, **53** (both V1.5) | Deferred to V1.5 |
| 47 | ML ranker replacing hand-tuned scoring | §2c V2; tracker row **209** ML-based tier classification (Parked V2) | Deferred to V2 |
| 48 | DataForSEO / Ahrefs / SEMrush / paid volume data | §2b (DataForSEO V1.5, ~$50/mo after 10+ customers) + §2c V2 (Ahrefs/SEMrush $500+/mo); **V9**; tracker rows **246** DataForSEO (V1.5), **248** Ahrefs/SEMrush (Parked V2), **145** (Parked), **139** Keywords Everywhere (V1.5), **146** Real absolute LLM query volumes (Parked) | Deferred |
| 49 | Billing / auth / domain verification as "missing" | **FR-9** ship-blockers; tracker rows **241** Billing, **242** Auth, **243** Domain ownership verification (all `V1 (ship-blocker)`); Billing **BUILT** — EXPENDITURES Feature 8 | Known and partly built |
| 50 | Mobile app / mobile UX polish | §2c V2; tracker row **249** (Parked V2) | Deferred to V2 |

**Two standing traps for downstream agents:**
- **Tracker absence ≠ novelty.** Share of Voice, source classification and quota meters are absent from the 253 rows but are already built (§4a). Always check §3 and §4 before declaring an idea new.
- **The Lens D IDs (D1–D6) collide with the tagged-decision IDs (D1–D39).** Always write "Lens D3" or "decision D3" explicitly.