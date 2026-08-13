# HubSpot AEO (Beta) — Competitor Teardown

**Prepared for:** ClerAEO AI · Competitive Intelligence
**Date:** 2026-07-20
**Subject:** HubSpot **AEO** (Beta) — `app-na2.hubspot.com/ai-visibility/<portalId>/`
**Account observed:** portal `246801616`, Free Trial (10/25 prompts, 28 days left)
**Brand tracked:** **Palmonas** — Indian demi-fine jewellery, `palmonas.com`
**Competitors tracked:** BlueStone, Candere, CaratLane, GIVA, Kushal's, Melorra, Tanishq

---

## 0. Scope, Method & Caveats

**Why this one matters more than the others.** Every prior competitor in this study is a standalone GEO/AEO tool. HubSpot is a **platform incumbent bolting AEO onto an existing CRM** — a fundamentally different threat model. It also happens to be tracking an **Indian D2C brand against Indian competitors**, which is ClerAEO's exact beachhead. This is the closest thing in the corpus to a like-for-like market test.

**Method.** Live, read-only inspection of a logged-in trial account via browser automation, plus network-request capture (URL paths and visible field names only). Three analyst passes ran: UI/screen map, features/workflows, and my own API-surface capture.

**Read-only guarantees.** No prompts created, no forms submitted, no settings saved, no recommendation status changed, no assignee set, nothing generated, nothing deleted, no upgrade clicked. **Trial quota verified unchanged at 10/25 throughout.** Engine filter was toggled during inspection and restored. No credentials, tokens or cookies collected.

### ⚠️ Evidence gaps — read before trusting any section

Browser access to `app-na2.hubspot.com` was **revoked mid-investigation** by the environment's domain allow-list. Access was available for roughly the first half of the work and then denied on every route (navigate, read, screenshot, new tab — 4 separate re-tests). The following were **never captured** and are marked `[GAP]` wherever they'd belong:

| Not captured | Why it matters |
|---|---|
| **Prompt Analysis — the 7 modules** | Confirmed to exist with titles; contents and real numbers unread |
| **Sentiment analysis scoring detail** | Gauge form and value confirmed (diverging −100…+100, reading 58%); methodology unknown |
| **Citations tab analytics** | Section titles confirmed; the charts themselves unread |
| **Prompt-creation mechanics** | Drawer fields confirmed; validation behaviour and quota interaction unverified |
| **ICP / buyer-journey segmentation — substantive or cosmetic?** | **The most load-bearing gap.** This is HubSpot's unique angle and the answer changes the competitive conclusion |
| **`Learn AEO` 11-task checklist contents** | Modal and task count confirmed; the tasks themselves unread |

Additionally: **no screenshot library exists** for this competitor. The browser tool's `save_to_disk` produced no file reachable from the shell in this build, so unlike the Searchable study there are no saved images — only live observation. The `screenshots/` folder is empty by necessity, not oversight.

> **Labelling:** **Confirmed** = directly observed · **Inferred** = reasoned, not seen · **Recommendation** = ClerAEO design choice · **[GAP]** = not captured.

---

## Executive Summary

HubSpot AEO is a **Beta feature inside an existing CRM**, not a product. That single fact drives everything: it is metered on the HubSpot plan rather than sold separately, it inherits its segmentation from CRM data the customer already entered, and it reuses HubSpot's existing reporting engine and AI assistant rather than building bespoke infrastructure. It shipped fast because almost none of it is new.

The architecture proves it. Charts call HubSpot's **generic dataset engine** (`/api/reporting/v2/dataset`, `/api/reporting/v3/dataset/resolve/async`) — the same one behind every other HubSpot report. Product logic runs over a **Chirp RPC gateway** with Java-package method names (`com.hubspot.answer.engine.visibility.rpc.PromptsRpc/getPromptDetails`). The "AI insight" features — `See AI summary`, `Understand this chart` — are **not AEO endpoints at all**: they compose a prompt client-side and inject it into the existing **Breeze Assistant** panel. Their entire AI layer is prompt-templating over infrastructure that already existed. And the ICP and Products/Services taxonomies are **auto-pulled from HubSpot's shared `brand identity` object**, so the customer never enters them.

That last point is the genuine strategic threat, and it is a **distribution and data advantage, not a product-depth one**. A HubSpot customer gets AEO with their brand, competitors, personas and products already populated, inside the tool where they publish content, with a `Create content` button that drafts straight into HubSpot CMS. ClerAEO cannot beat that on setup friction for anyone already in HubSpot.

But the depth is thin, and provably so. **Net-new-content recommendations are templated** — two separate pairs of recommendations carry *byte-identical* primary and secondary keyword sets, meaning keywords are generated per intent-cluster, not per item. The recommend → create → publish → measure loop is **unproven end-to-end**: Content and Impact tabs sat empty on every recommendation opened, `Track URL` is a manual paste-back rather than real attribution, and every associated prompt showed **0% visibility**, so there is no baseline for a lift measurement to move against. Most tellingly, **Outreach recommendations — the strongest half of the engine, 11 of 16 — have no tooling whatsoever.** No email draft, no contact lookup, no sequence handoff. The user leaves the product entirely for exactly the recommendations most worth acting on.

The honest read for ClerAEO: **do not compete with HubSpot inside HubSpot.** Compete where their constraint binds — depth of recommendation, actually closing the outreach loop, and brands that aren't on HubSpot (which, for India-first D2C wellness/skincare, is most of them).

---
---

# PART 1 — UI & Screen Map

## 1.1 Screen / route table

| Screen | Route | Purpose | Key sections & controls |
|---|---|---|---|
| **Dashboard** | `/ai-visibility/246801616/` (`/dashboard` redirects here) | Executive overview | Sub-tabs `Brand visibility` \| `Sentiment analysis`; **Brand metrics** (gauge + `Brand visibility over time`, 3 engine lines, `Autoscale` toggle); **Competitor landscape** (`Share of voice` table, paginated; `Competitor visibility` 7-line chart); **Citation analysis** (`Top domains`, `Top URLs`, 5 pages each, `See AI summary`) |
| **Dashboard → Sentiment analysis** | same route, client sub-tab | Perception vs presence | `Sentiment score` **diverging gauge −100%…+100%** reading **58%**, green arc; `Sentiment over time` 3-line chart per engine. Competitor + Citation sections shared with Brand visibility. `[GAP]` — scoring methodology unread |
| **Prompts** | `/prompts` and `/prompts/<promptId>` | Per-prompt tracking, master–detail | Left: search + table (Prompts, Visibility %, Groups, Products/Services, ICP, Buying journey phase, Location, Recommendations, Date created), sortable, checkboxes, row `Edit`/`View`, **resizable splitter**. Right: detail panel, 3 sub-tabs, prev/next/close |
| **Prompt → Answers** | `/prompts/<id>` | Raw engine answers | 3 engine cards (ChatGPT / Gemini / Perplexity) each `No mentions` or `Mentioned N out of N times`; engine selector; `Run 1 of 1` + run pagination; red `Brand not mentioned in this run` chip; run timestamp; **answer body with inline citation domains in parentheses** |
| **Prompt → Prompt Analysis** | same | Per-prompt diagnostics | Local `Date range` + `Engine` filters, then **7 modules**: Competitor visibility · Prompt visibility rate vs competitors · Citations by channel · Top citations overall (+`View all`) · Citations by content type · Owned domain citation rate vs competitors · Citations with brand mention rate vs competitors. `[GAP]` — module contents and numbers unread |
| **Prompt → Recommendations** | same | Prompt-scoped actions | Helper text, `Change status` bulk action, table (checkbox, Title, Content type) |
| **Citations** | `/citations` | Citation landscape | Dismissible **"Your top recommendations for this week"** banner (3 cards + social-proof line); **Citation performance vs competitors** (2 line charts); **Citation composition** (2 stacked bar charts); **Overview of top citations** (`Top domains` w/ `Search by domain…`, `Top URLs`, both 5 pages, both `See AI summary`). `[GAP]` — chart contents unread |
| **Recommendations** | `/recommendations`, `/recommendations/<id>` | Work-management surface | **Left saved-views sidebar** with counts; 6 filters + `All filters`; search; bulk `Change status` + `Change assignee`; table (Title, Recommendation Type, Content type, Channel, Priority, Status, **Assignee**, Created on) |
| **Settings** | `/settings?section=<slug>` | AEO configuration | Left nav: Brand settings · Competitors · Run schedule · All ICPs · All products and services · All groups · Learn AEO · **Delete all prompts** |
| — Brand settings | `?section=brand-settings` | Name/domain matching | Brand name variation tokens (`PALMONAS`, `Palmonas`); additional domains; `Primary domain: palmonas.com`; **amber note: changes apply next scheduled run, forward-only**; `Save` disabled until dirty |
| — Competitors | `?section=competitors` | Benchmark set | 7 rows, each with Domain (external link) + **Competitor name variants**; `Add more competitors` |
| — Run schedule | `?section=run-schedule` | Cadence transparency | `Last run: July 19, 2026 6:43 PM`, `Next run: July 20, 2026 12:00 AM` — **daily**; `See answers preview from latest run` |
| — All ICPs | `?section=all-icps` | 6 personas w/ AI-written descriptions | `Edit`/`Delete` per row; `Create new ideal customer profile`. **"We automatically pull some for you based on your account data. This data is stored in your `brand identity`"** |
| — All products and services | `?section=all-products…` | 5 entries | Descriptions contain **residual citation markers `[1][2][4]`** — LLM-generated seed data written into brand-identity records without post-processing |
| — All groups | `?section=all-groups` | Prompt tagging | Empty; `Create a group` |

**Naming inconsistency worth noting:** the product is branded **AEO** in tabs and headings, but every internal reference still says **AI visibility** — the route (`/ai-visibility/`), the filter drawer title, the breadcrumb ("AI visibility dashboard"), and the frontend deployable `ai-visibility-ui`. A recent rename that hasn't propagated.

## 1.2 Global shell

- **Global nav (standard HubSpot chrome, untouched):** `Upgrade`, help, settings, notifications, `Assistant`, `28 days left in trial`, portal/profile switcher.
- **Page header:** `AEO` + `Beta` badge · `Add prompts` split button · `Free Trial: 10/25 prompts`.
- **Top-level tabs:** Dashboard · Prompts · Citations · Recommendations.
- **Filter bar (persistent on every tab):** `Date`, `Engine`, `Group`, `Products/Services`, `Ideal customer profile`, `Location`, `Buyer journey phase`, `+ All filters`. Right-aligned: **`Learn AEO` progress meter at 0%**.
- **Filter state is URL-serialised** — selecting engines rewrote the URL to `?engineFilter=CHATGPT%2CGEMINI` and every card gained a `Filters (1)` chip. Views are shareable and bookmarkable.

## 1.3 Modals, drawers & dropdowns

| Name | Trigger | Contents |
|---|---|---|
| **`Add prompts` menu** | Split button | `Manually add prompts` — "Add prompts individually or in bulk"; `Generate with AI` — "Generate relevant prompts based on your account settings" |
| **Add more prompts drawer** | → Manually add | Tabs `Add Prompts` \| `Bulk upload`. Fields: Prompt details textarea, ICP select, Products/Services select, Buyer Journey Phase select, `+ Add another prompt`, **"Available prompts left on account: 15"**, `Add Prompts` (disabled) / `Cancel`. Bulk: `Upload CSV` + `Download example csv file` |
| **AI visibility filters drawer** | `+ All filters` | Tabs `Filter` \| `Saved filters`. Fields: Date (from/to), **Frequency**, Engine, Group, Products/Services, ICP, Location, Buyer Journey Phase; `+ Save as custom filter`; `Apply`/`Cancel` |
| **Saved filters** | drawer tab | Empty state: "No custom filters set up" + `Add a custom filter` |
| **Learn AEO modal** | `Learn AEO 0%` | "Learn how to use the AEO tool", **`0/11 complete`** + progress bar, scrollable Tasks · 11, right rail with a **HubSpot Academy video card** ("Improve Your AI Search Visibility With Prompts", 3 min, `Watch video ↗`), thumbs-up/down footer. `[GAP]` — the 11 tasks unread |
| **Recommendation drawer** | Click a recommendation title | Header + `Go to previous screen` + status pill (`New ▾`); tabs vary by type (see §2.2); footer `Create content` + `See all recommendations` |
| **Status dropdown** | `Change status` or the pill | `Mark as new` (greyed when current), `Mark as in progress`, `Mark as complete`, `Dismiss` |
| **Chart overflow ⋮** | Every chart/table card | `Download CSV`, `Understand this chart` |

### Filter option lists (complete)

| Filter | Options |
|---|---|
| **Engine** | ChatGPT, Gemini, Perplexity — all pre-selected |
| **Frequency** | Daily, Weekly, Monthly |
| **Buyer Journey Phase** | Awareness, Consideration, Evaluation, Decision |
| **Location** | India *(enabled)*; Singapore, UAE, United States *(greyed — no data)* |
| **Ideal customer profile** | Urban fashion shoppers · Young women jewelry · **Gifting jewelry buyers** *(only enabled)* · Urban working women shoppers · Fashion-led Gen Z buyers · Professional everyday wear buyers · `+ Add new ideal customer profile` |
| **Products/Services** | Demi-fine Necklaces & Chains · Earrings & Ear Studs · Rings · Bracelets & Bangles *(all greyed)* · **Omnichannel Demi-fine Jewellery Retail Platform** *(only enabled)* · `+ Add new` |
| **Group** | Empty + `+ Create new group` |
| **Priority** (Recs) | High, Medium, Low |
| **Recommendation type** (Recs) | Net new content, Outreach, Social amplification |
| **Status** (Recs) | New, In progress, Completed |

### Taxonomies

- **Channel type (7):** Affiliate · **Competitor** · **Earned** · **Owned** · **Peer** · Review Site · UGC
- **Content type (12):** Blog · Comparison · Documentation · Educational · Guide · Homepage · How-to · Listicle · Multimedia · News · Product · Unknown
- **Definitions** (leaked verbatim in the AI-summary prompt template): *owned = my brand domains · earned = press/media/blog coverage · peer = review/community sites · affiliate = comparison/directory sites*

> **Note for ClerAEO:** this 7-value channel taxonomy is richer than the Owned/Earned/Social split used by Searchable, and the **Competitor** and **Peer** channel types are genuinely useful distinctions our own citation-source classification (built, EXPENDITURES Feature 3) does not currently make.

## 1.4 UI states observed

- **Loading — spinner:** Dashboard gauge on cold load.
- **Loading — skeleton:** charts render grey placeholder bars shaped like the eventual chart.
- **Loading — named async:** Prompt Analysis → *Owned domain citation rate* shows **"Working on it! Your data is loading and will be ready shortly."** A distinct, longer-horizon state — not a spinner.
- **Empty — no rows:** "Top citations driving this recommendation" renders headers with **zero rows** on at least one recommendation, i.e. the stated evidence is absent.
- **Empty — illustrated + CTA:** Saved filters; Recommendation `Content` tab; Recommendation `Impact` tab (+ `Track URL`); All groups.
- **Disabled/greyed options:** taxonomy values with no attached prompts appear but are unselectable — 4 of 5 products, 5 of 6 ICPs, 3 of 4 locations. **This reveals the intended full taxonomy while gating on data.**
- **Disabled actions:** bulk actions until a row is selected; `Save` until dirty; `Add Prompts` until required fields filled.
- **Trial gating:** `Free Trial 10/25 prompts` in the page header, `28 days left` in global nav, `Available prompts left on account: 15` inside the creation form — **three surfaces**.
- **Upgrade:** global-nav `Upgrade` → `/pricing/246801616/upgrade?upgradeSource=global-nav-bar`. **No in-product paywall or upsell interstitial anywhere inside AEO.**
- **Forward-only warning:** amber callout in Brand settings — changes apply from the next scheduled run.
- **Feedback capture:** thumbs up/down in three places — Learn AEO footer, Settings footer, per-recommendation.

## 1.5 Reusable components & design patterns

**Standard HubSpot Canvas chrome reused wholesale** — global nav, left app rail, `Start guide`, breadcrumbs, settings shell with `?section=` deep links and disabled-until-dirty `Save`, token/chip multi-selects, searchable comboboxes with inline `+ Create new …`, right-side drawers with sticky footers, Highcharts with accessible chart descriptions, HubSpot Academy video cards.

**The Recommendations screen is HubSpot's canonical CRM object index** — saved-views sidebar with counts, filter row, search, bulk-action bar, sortable columns, **Assignee** and **Status**. It behaves exactly like Tasks or Tickets, which strongly implies recommendations are modelled as a first-class assignable record type rather than a bespoke list.

**Bespoke AEO components** — the semicircular visibility gauge and diverging sentiment gauge; the `Autoscale` toggle on time-series charts; engine-branded answer cards with official ChatGPT/Gemini/Perplexity marks; the answer renderer with inline parenthesised citation domains; the channel/content-type badge system; the tri-tab Recommendation/Content/Impact drawer; the resizable master–detail splitter.

## 1.6 Navigation map

```mermaid
graph TD
    ROOT["AEO Beta - portal 246801616"]
    ROOT --> DASH["Dashboard - index route"]
    ROOT --> PR["Prompts"]
    ROOT --> CIT["Citations"]
    ROOT --> REC["Recommendations"]
    ROOT --> SET["Settings"]
    ROOT --> ADD["Add prompts menu"]

    DASH --> BV["Brand visibility sub-tab"]
    DASH --> SA["Sentiment analysis sub-tab"]
    DASH --> CL["Competitor landscape"]
    DASH --> CA["Citation analysis tables"]

    PR --> PD["Prompt detail"]
    PD --> ANS["Answers"]
    PD --> PA["Prompt Analysis - 7 modules"]
    PD --> PREC["Recommendations"]

    REC --> RV["Saved views sidebar"]
    REC --> RD["Recommendation drawer"]
    RD --> RD1["Recommendation tab"]
    RD --> RD2["Content tab - blog draft"]
    RD --> RD3["Impact tab - Track URL"]

    CIT --> CB["Weekly recommendations banner"]
    CIT --> CP["Citation performance"]
    CIT --> CC["Citation composition"]

    SET --> S1["Brand settings"]
    SET --> S2["Competitors"]
    SET --> S3["Run schedule - daily"]
    SET --> S4["All ICPs"]
    SET --> S5["All products and services"]
    SET --> S6["All groups"]
    S4 --> BI["HubSpot brand identity object"]
    S5 --> BI

    ADD --> AM["Manually add prompts drawer"]
    ADD --> AIG["Generate with AI"]

    ROOT --> FB["Filter bar on all tabs"]
    FB --> AF["All filters drawer"]
    ROOT --> LA["Learn AEO modal - 11 tasks"]
    CA --> BREEZE["Breeze Assistant panel"]
    PA --> BREEZE
```

## 1.7 Confirmed vs Inferred (UI)

**Confirmed:** every route, tab, sub-tab, drawer, modal and filter option list above; `/dashboard` redirecting to the base route; `?section=` settings deep links; URL-serialised filter state; the three trial-quota surfaces; all loading/empty/disabled states; the daily run schedule with exact timestamps; 7 competitors with name-variant matching; the full 7-value channel and 12-value content taxonomies; the `AI visibility` → `AEO` naming inconsistency.

**Inferred:** that recommendations are a first-class assignable record object (from the CRM-index UI pattern, assignee column, and stable numeric IDs like `153814679`); that greyed taxonomy options gate on "has attached prompts" rather than plan tier (consistent across three filters); that the four Locations imply built-but-unpopulated multi-market tracking rather than an unreleased feature; that `Delete all prompts` opens a typed confirmation (not clicked — destructive).

**`[GAP]`:** Prompt Analysis module contents · Sentiment methodology · Citations tab chart contents · Learn AEO's 11 tasks.

---
---

# PART 2 — Features & Workflows

## 2.1 Feature inventory (confirmed portion)

| Feature | Where | Trigger | Inputs/validation | Output | States | Gating |
|---|---|---|---|---|---|---|
| Recommendations index | `/recommendations` | Nav | 6 filters: Priority, Rec type, Content type, Channel type, Status, Assignee | 16-count list, 8 columns | Loaded; 2 blank rows observed at 13-count | Beta |
| Recommendation drawer | `/recommendations/<id>` | Click title (a `<button>`, not a link) | — | Detail panel, URL-addressable | Loaded | — |
| Content tab | drawer | Tab | — | Blog draft area | Empty: "Your blog post will appear here" + `Create content` | **Blog-channel content recs only** |
| Impact tab | drawer | Tab | — | Impact metrics | Empty: "No impact available" + `Track URL` | All types |
| Bulk actions | index | Row select | — | Change status / Change assignee | Disabled until selection | — |
| Brand visibility gauge | Dashboard | Nav | — | **33.33%** semicircular gauge | — | — |
| Sentiment gauge | Dashboard → Sentiment | Sub-tab | — | **58%**, diverging −100…+100, green arc | — | `[GAP]` methodology |
| Share of voice | Dashboard | Nav | — | Table: CaratLane 22%, GIVA 22%, Tanishq 20%, BlueStone 14%, **Palmonas 14%**, paginated | — | — |
| Top domains / Top URLs | Dashboard, Citations | Nav | — | Domain/URL · Channel type · Frequency · Brand mentioned · Competitors mentioned | 5 pages each | — |
| `See AI summary` | Table headers | Click | — | **Opens Breeze Assistant with an injected templated prompt** | Inline answer + thumbs + copy + "AI-generated content may be inaccurate" | — |
| Run schedule | Settings | Nav | — | Last/next run, **daily** | — | — |

## 2.2 The recommendation engine — the core finding

**Tab sets differ by recommendation type**, which is itself a finding:

| Type | Tabs | `Create content` available? |
|---|---|---|
| Net new content / **Blog** | Recommendation · Content · Impact | ✅ Yes |
| Net new content / **Website (Product)** | Recommendation · Impact | ❌ No |
| **Outreach** | Recommendation · Impact | ❌ No |
| **Social amplification** | Recommendation · Impact | ❌ No |

So the CMS blog-draft generator — the loop-closing feature — is gated to blog-channel content recommendations only, **3 of 13** at time of observation.

**Two evidence schemas, also type-dependent:**
- Content recs → *"Associated prompts"* (Prompt · Last 7 day visibility · # of competitors · Top Competitor) + *"Top citations driving this recommendation"* (Domain and URL · Content type · Frequency cited)
- Outreach/Social → *"Citation sources"* (Prompt · Domain citations · Last 7 day visibility) + *"Top cited YouTube videos"* / cited-article block

### Quality assessment — Outreach is strong, content is templated

**Outreach recommendations are genuinely good.** They name a real domain, quantify citation frequency, assess competitive whitespace, and tie the pitch to actual brand attributes. Verbatim:

> "Pitch greatbuyz.com's editorial or partnerships team a sponsored, co-branded buying guide comparing online jewelry shopping with offline jewelry stores, using Palmonas's expertise in waterproof, tarnishproof, hypoallergenic demi-fine jewellery to frame practical selection criteria for style, price, and daily wear quality."

> "It was cited 4 times in the last 30 days, no competitors are currently mentioned on the URL, and Palmonas is not currently mentioned in the article, creating a greenfield opportunity for inclusion."

That second one is a real analytical claim — cited-frequency, competitor absence and brand absence combined into a whitespace argument. Not filler.

**Net-new-content recommendations are templated, with hard proof.** Keywords are generated per *cluster*, not per *item*. Two pairs share byte-identical keyword sets:

| Pair | Primary keyword | Secondary keywords |
|---|---|---|
| "7 Factors to Compare Jewelry Platforms in 2026" **and** "Best Online Jewelry Platforms for Everyday Luxury" | `jewelry platforms` | luxury jewelry, online jewelry shopping, jewelry price comparison, stylish jewelry, jewelry retailers |
| "Top Festival Jewelry Gifts With Celebrity Style" **and** "Celebrity-Inspired Festival Gift Jewelry Online" | `online jewelry buying` | celebrity-inspired jewelry, festival gift ideas, jewelry platforms, online jewelry retail, trendy jewelry designs |

The weakest summary is pure positioning boilerplate:

> "Position Palmonas as the go to online destination for celebrity inspired demi-fine jewelry gifts with clear product benefits and festival ready shopping paths."

**The evidence base is thin.** Every associated prompt shows **0% last-7-day visibility**. Citation counts driving recommendations are **1–4 over 30 days**. The entire Social amplification recommendation rests on **n=1**:

> "YouTube videos are currently being cited 1 time across these festive online jewelry retail queries…"

**Duplication:** two of six Outreach items targeted the same domain (greatbuyz.com) with overlapping justifications — one "partner to sponsor content", one "get featured in article".

**Verdict:** Outreach is the defensible half — specific, evidenced, actionable. Net-new-content is closer to a keyword-cluster content calendar with LLM-written blurbs; a competent content marketer would produce the same titles unaided. The 13 items collapsed to roughly **4 underlying prompt clusters**.

## 2.3 The loop — real on one branch, unproven end-to-end

The recommend → create → publish → measure loop is **real only on the content branch, and unproven throughout**. Both Content and Impact tabs sat in empty state on every recommendation opened — nothing in this portal has been generated, published or tracked. `Track URL` is a **manual paste-back step, not automatic attribution**. And with all tracked prompts at 0% visibility, there is no baseline for a lift measurement to move against.

For **Outreach — the highest-quality half of the engine — there is no tooling at all.** No email draft, no contact lookup, no sequence handoff, despite HubSpot owning a full CRM with exactly those primitives one module away. The user leaves the product entirely, which means the loop cannot close for precisely the recommendations most worth acting on.

> **This is the single biggest product gap in HubSpot AEO, and the clearest opening for ClerAEO.**

## 2.4 Run cadence & accumulation (confirmed)

Runs are **daily** — `Last run: July 19, 2026 6:43 PM` → `Next run: July 20, 2026 12:00 AM`. Recommendation volume accumulates: the index read **13 recommendations** (All 13 / Owned content 6 / Social amplification 1 / Outreach 6) on 19 Jul, and **16** the next morning (All 16 / Owned content 4 / Social amplification 1 / Outreach 11 / New 16 / In progress 0 / Completed 0). Nothing had been actioned in between — **New stayed at 100%**, and the Outreach share grew fastest.

## 2.5 Workflow diagrams

```mermaid
flowchart TD
  A[Daily run across ChatGPT Gemini Perplexity] --> B[Capture answers and cited URLs]
  B --> C[Cluster prompts by intent]
  C --> D{Citation pattern}
  D -->|Brand absent, domain cited| E[Outreach rec]
  D -->|No strong owned asset| F[Net new content rec]
  D -->|Video cited| G[Social amplification rec]
  E --> H[Recommendations index]
  F --> H
  G --> H
```

```mermaid
flowchart TD
  A[Open recommendation drawer] --> B{Type and channel}
  B -->|Content and Blog| C[Recommendation, Content, Impact]
  B -->|Content and Website| D[Recommendation, Impact]
  B -->|Outreach| D
  B -->|Social| D
  C --> E[Create content available]
  D --> F[No generator - manual execution only]
```

```mermaid
flowchart TD
  A[Recommend] --> B[Create content]
  B --> C[HubSpot CMS blog draft]
  C --> D[User edits and publishes]
  D --> E[Track URL - manual paste]
  E --> F[Impact tab]
  F -.unverified.-> G[Visibility lift]
  A2[Outreach rec] -.no tooling at all.-> H[User emails publisher outside product]
  H -.-> E
```

## 2.6 Gaps and unfinished edges

- Index claimed **13 recommendations**; only **11** rendered with titles — 2 blank rows.
- On one recommendation, *"Top citations driving this recommendation"* rendered **headers with zero rows** — the stated evidence for the recommendation was simply absent.
- **Raw enum leakage in the UI:** content type `Unknown`, channel `Owned_content` (underscore, unlocalised).
- Copy typo on the Impact empty state: "To measure impact, track **URL's** for published content".
- "Top cited YouTube videos" lists a bare domain with no video title, though the title appears in the justification text above it.
- Recommendation rows are `<button>` elements, not links — no middle-click or open-in-new-tab, despite being URL-addressable.
- **A US publisher (Forbes) surfaced as an outreach target for an India-only brand** with no visible locale weighting — notable given the account's Location filter has India enabled and US greyed out.
- Product/service descriptions in Settings carry **residual `[1][2][4]` citation markers** — LLM output written into brand-identity records without post-processing.

## 2.7 Confirmed vs Inferred (Features)

**Confirmed:** all drawer tab sets and their empty states; both evidence schemas; every quoted string; the duplicate keyword sets; the 13→16 accumulation with New at 100%; the 13-vs-11 render discrepancy; the blank citation table; typo and enum leakage; saved-view and filter names; daily cadence with timestamps.

**Inferred:** that blank rows are a virtualisation artifact rather than corrupt records; that `Create content` writes a CMS draft (not clicked); the clustering logic behind recommendation generation; whether `Track URL` performs real attribution.

**`[GAP]`:** the 7 Prompt Analysis modules · sentiment scoring · Citations tab analytics · prompt-creation validation · **the ICP/buyer-journey segmentation assessment** · the Learn AEO 11 tasks.

---
---

# PART 3 — Integrations, Architecture & Inferred Data Model

## 3.1 Observed API surface (confirmed)

Frontend deployable: **`ai-visibility-ui`**, version `1.5785`. Static assets on `static.hsappstatic.net/ai-visibility-ui/`. Tenant key: **`portalId=246801616`** on every call.

**Chirp RPC gateway** — `POST /api/chirp-frontend-app/v1/gateway/<java.package.Class>/<method>`:

| Method | Purpose |
|---|---|
| `com.hubspot.answer.engine.visibility.rpc.ConfigRpc/getConfig` | Feature/app config |
| `…AnswerEngineVisibilityRpc/getRunAllPromptsForPortalStatus` | Run status for the portal |
| `…AnswerEngineVisibilityRpc/recordPageView` | Product telemetry |
| `…PromptsRpc/getPromptDetails` | Prompt detail payload |
| `com.hubspot.brand.recommendations.rpc.AppBrandRecommendationsRpc/fetchPromptsWithNewRecommendations` | New-recommendation badge |
| `com.hubspot.nudge.manager.rpc.NudgeManagerRpc/getNudges` | Onboarding nudges |

The Java package **`com.hubspot.answer.engine.visibility`** confirms the internal product name is *Answer Engine Visibility*. Note that recommendations live in a **separate package** — `com.hubspot.brand.recommendations` — implying a distinct service, likely shared with other HubSpot surfaces.

**Reporting — the architecturally significant part:**
- `POST /api/reporting/v2/dataset`
- `POST /api/reporting/v3/dataset/resolve/async` → `GET /api/reporting/v3/dataset/resolve/async/<uuid>`
- `POST /api/reporting-usage-service/v1/ingestion/report`

Charts do **not** hit a bespoke AEO analytics store. They run on **HubSpot's generic reporting/dataset engine** — the same infrastructure behind every other HubSpot report, with an async resolve-then-poll pattern.

**Observability:** `exceptions-na2.hubspot.com` (Sentry, `raven-js`), `metrics-fe-na2.hubspot.com`, `/api/usage-logging/v1/log/hublytics-multi`, and **`/api/usage-logging/v1/log/session-replay`** — full session replay is on.

## 3.2 The three reuse findings (the real story)

1. **Analytics reuses the platform reporting engine.** No new OLAP tier, no bespoke metric store. Whatever ClerAEO would build as a ClickHouse/Postgres rollup spine, HubSpot got by writing dataset definitions against infrastructure that already existed.

2. **The AI layer is prompt-templating over Breeze Assistant.** `See AI summary` and `Understand this chart` are **not AEO endpoints**. Both open the existing **Breeze Assistant** right-side panel and inject a client-side-composed prompt containing the table/chart data plus instructions. The injected text was visible verbatim — a ranked domain list followed by:
   > *"Write a 3-4 sentence executive summary. Name specific domains and percentages. Identify the dominant channel mix and note where owned content ranks versus third-party sources. End with one specific actionable recommendation."*

   Every card renders the answer inline with thumbs/copy affordances and an "AI-generated content may be inaccurate" disclaimer. **Near-zero incremental AI backend.**

3. **Segmentation is inherited, not collected.** ICPs and Products/Services are auto-populated from HubSpot's shared **`brand identity`** object — *"We automatically pull some for you based on your account data. This data is stored in your brand identity"* — shared with Content Hub and Breeze. **AEO inherits the customer's segmentation rather than asking for it**, which is a material onboarding-friction advantage over every standalone GEO tool in this study.

## 3.3 Integrations table

| Integration | Purpose | Where in UI | Trigger | Data | Auth/error states |
|---|---|---|---|---|---|
| **ChatGPT / Gemini / Perplexity** | The measured engines | Engine filter; answer cards; per-engine trend lines | Daily scheduled run | Sends prompt; receives answer + cited URLs | No connection UI — HubSpot runs them server-side; no per-engine auth exposed to the customer |
| **HubSpot brand identity** | Source of ICPs + Products/Services | Settings → All ICPs / All products | Automatic on setup | Personas, product/service descriptions | Native; no auth step |
| **Breeze Assistant** | All "AI insight" features | `See AI summary`, `Understand this chart` | Click | Sends composed prompt + table/chart data | Inline answer + inaccuracy disclaimer |
| **HubSpot CMS** | Blog draft generation | Recommendation → `Create content` | Click | Creates a blog draft | Native; **not exercised** |
| **HubSpot Academy** | Onboarding education | Learn AEO modal | Click | Video card | External link |
| **Stripe / billing** | Upgrade | Global nav `Upgrade` | Click | → `/pricing/<portalId>/upgrade` | Not exercised |
| Sentry · metrics-fe · usage-logging · **session-replay** | Observability | invisible | Automatic | Errors, metrics, **full session replay** | Embedded telemetry |

**Notably absent:** no Shopify, no GSC, no GA4 connector, no server-log/AI-crawler ingestion, no public API or MCP surface for AEO, no white-label. HubSpot doesn't need external connectors because the data it wants is already inside HubSpot.

## 3.4 Inferred data model

> ⚠️ **Inferred from UI + endpoint names only.** No response bodies were read. Field names are descriptive, not actual.

**Entities:** Portal *(tenant)* · Brand *(name variants, primary domain, additional domains)* · Competitor *(domain, name variants)* · Prompt *(text, ICP, product/service, buyer-journey phase, group, location, visibility %, created)* · Group · ICP · ProductService · Run *(scheduled, daily, last/next)* · Answer/Response *(engine, run, body, brand-mentioned, cited)* · Engine · Citation *(source URL, frequency, brand mentioned, competitors mentioned)* · SourceDomain *(domain, channel type)* · SourceURL *(url, content type, channel type, frequency)* · ChannelType *(7)* · ContentType *(12)* · Recommendation *(title, type, content type, channel, priority, status, assignee, created)* · RecommendationEvidence *(associated prompts / citation sources)* · SentimentSnapshot.

```mermaid
erDiagram
    PORTAL ||--|| BRAND : tracks
    PORTAL ||--o{ COMPETITOR : benchmarks
    PORTAL ||--o{ PROMPT : configures
    PORTAL ||--o{ RUN : schedules
    BRAND ||--o{ BRAND_NAME_VARIANT : "matched by"
    COMPETITOR ||--o{ COMPETITOR_NAME_VARIANT : "matched by"
    ICP ||--o{ PROMPT : segments
    PRODUCT_SERVICE ||--o{ PROMPT : segments
    GROUP ||--o{ PROMPT : tags
    PROMPT ||--o{ ANSWER : produces
    ENGINE ||--o{ ANSWER : generates
    RUN ||--o{ ANSWER : contains
    ANSWER ||--o{ CITATION : contains
    CITATION }o--|| SOURCE_URL : cites
    SOURCE_URL }o--|| SOURCE_DOMAIN : "belongs to"
    SOURCE_URL }o--|| CONTENT_TYPE : "classified as"
    SOURCE_DOMAIN }o--|| CHANNEL_TYPE : "classified as"
    BRAND ||--o{ SENTIMENT_SNAPSHOT : "scored by"
    PROMPT ||--o{ RECOMMENDATION : drives
    RECOMMENDATION ||--o{ RECOMMENDATION_EVIDENCE : "justified by"
    RECOMMENDATION }o--o| USER : "assigned to"
    BRAND_IDENTITY ||--o{ ICP : "auto-populates"
    BRAND_IDENTITY ||--o{ PRODUCT_SERVICE : "auto-populates"
```

**Notes.** Mention and citation are **separate** facts — the Top URLs table carries both `Brand mentioned` and `Competitors mentioned` alongside `Frequency`. Recommendations being assignable with status implies a first-class record object, consistent with the CRM-index UI. `brand identity` is clearly an upstream shared object, not AEO-owned.

## 3.5 Confirmed vs Inferred (Architecture)

**Confirmed:** every endpoint path and RPC method name; the reporting-dataset async pattern; `portalId` tenancy; the Breeze Assistant injection including the verbatim prompt template; brand-identity auto-population; the observability stack including session replay; the absence of external connectors.

**Inferred:** the entire data model in §3.4; that `com.hubspot.brand.recommendations` is a shared service rather than AEO-specific; that engines are called server-side on a scheduled job (no client-side engine calls were observed, and the run schedule is server-stated).

---
---

# PART 4 — Key Takeaways: Borrow vs Skip

## 4.1 What HubSpot AEO actually is

A **Beta feature inside a CRM**, built almost entirely from parts HubSpot already owned. It is not sold separately, not metered separately beyond a prompt cap, and not architecturally distinct — it is dataset definitions over the existing reporting engine, prompt templates over the existing assistant, and taxonomies inherited from the existing brand-identity object.

**Their advantage is distribution and pre-existing data, not depth.** A HubSpot customer opens AEO and finds their brand, competitors, personas and products already populated, inside the tool where they publish. That is a setup-friction advantage ClerAEO cannot beat for anyone already on HubSpot.

**Their weakness is that the loop doesn't close.** The best recommendations (Outreach, 11 of 16 and growing fastest) have zero tooling, in a product that owns a full CRM with sequences and contact records one module away. Content recommendations are templated. Attribution is a manual paste-back. Nothing in the observed portal had ever been actioned.

## 4.2 Deliberately SKIP

| Area | Why they have it | Why ClerAEO skips |
|---|---|---|
| **CRM-inherited segmentation** | They already hold the customer's personas and products | We have no CRM to inherit from. Replicating means *asking*, which adds onboarding friction — the exact thing our 95-second-target flow is avoiding. **Their moat here is structural and uncopyable; don't try** |
| **In-app CMS content generation** | They own the CMS | We don't. A blog-draft generator without a publishing target is a toy. Our Brief Generator (built, ~$0.009–0.02/brief) is the correct scoped answer |
| **Session replay** | Enterprise observability budget | Cost and privacy overhead a small team shouldn't take on pre-launch |
| **Buyer-journey phase as a first-class dimension** | Natural for a CRM company | `[GAP]` — I could not verify whether this is substantive or cosmetic. **Do not adopt until that's answered**; on the evidence available, 5 of 6 ICPs and 4 of 5 products were greyed out for lack of data, which suggests the segmentation currently has nothing to segment |
| **Multi-market Location tracking** | Enterprise brands are multi-country | 3 of 4 locations greyed out even here. India-first is our beachhead; a country selector suffices |

## 4.3 BORROW — ranked

| # | Borrow | Why | Cost | Phase |
|---|---|---|---|---|
| 1 | **7-value channel taxonomy** — Affiliate · Competitor · **Peer** · Earned · Owned · Review Site · UGC, with the verbatim definitions in §1.3 | Richer than the Owned/Earned/Social split we have. **Competitor** and **Peer** are genuinely useful distinctions our built citation-source classification (Feature 3) doesn't make. "This listicle cites two competitors and no one else" is a different action from "a review site cited you" | **LOW** — extends an existing rule-based domain classifier | V1 |
| 2 | **`Brand mentioned` + `Competitors mentioned` as columns on the citation table** | Turns a citation list into a competitive gap list at a glance, with no new data — we already store both facts | **LOW** | V1 |
| 3 | **Forward-only change semantics, stated in the UI** — amber note that brand/competitor edits apply from the next run | Sets the correct expectation and prevents "why didn't my history change?" support load. One callout | **LOW** | V1 |
| 4 | **Run-schedule transparency** — show `Last run` and `Next run` with real timestamps | Cheap trust mechanic. Directly relevant given our 2×/day cadence (V4) — proving freshness is free | **LOW** | V1 |
| 5 | **Quota surfaced in three places** — header, nav, and inside the creation form at the moment of spend | We already meter prompts; surfacing remaining quota *at the point of consumption* is the conversion nudge | **LOW** | V1 |
| 6 | **Greyed-but-visible taxonomy options** — show the full taxonomy, disable what has no data | Teaches the model of the product without a tutorial, and makes the tool feel larger than the current dataset | **LOW** | V1 |
| 7 | **Recommendations as an assignable work object** with saved views, status, assignee, bulk actions | Our Tasks cluster is deferred to V1.5 (FR-5). This validates that shape when it lands — saved views by type and status, not a flat list | **MED** | V1.5 |
| 8 | **Named long-horizon async state** — "Working on it! Your data is loading and will be ready shortly" as distinct from a spinner | We have a genuine cold-start problem (V13 Low confidence <3 days, warm-up over days 1–2). A named state that sets a longer expectation beats a spinner that implies seconds | **LOW** | V1 |

## 4.4 The strategic read for ClerAEO

**Where HubSpot wins and we shouldn't fight:** any brand already on HubSpot Marketing Hub. Zero setup, native publishing, inherited segmentation, bundled price. That customer is not ours to win.

**Where they're weak and we should aim:**

1. **Close the outreach loop.** Their best recommendations have no tooling. For a D2C wellness/skincare brand, "here is the listicle, here is the editor, here is the pitch" is the entire job. We already generate briefs; an outreach-brief variant is a small extension of built capability, not a new system.
2. **Recommendation depth as the differentiator.** Their net-new-content recs are provably templated — byte-identical keywords across items. Our 8 rec types with per-type prompt framing and a 5-detector Gap engine are genuinely deeper. **FR-11 says lead with recommendation depth; this teardown is the evidence for that claim.**
3. **Honest attribution.** Their `Track URL` is a manual paste with no baseline. Our "Visibility Trend Since You Shipped" (V1.5, FR-5) is more honest — but the lesson is to ship the *measurement* framing carefully, because their version is theatre and ours shouldn't be.
4. **Non-HubSpot brands.** India-first D2C wellness/skincare largely isn't on HubSpot Marketing Hub. That's our market, and HubSpot's bundle advantage evaporates outside its installed base.
5. **Beta signalling.** AEO is Beta, with raw enum leakage (`Owned_content`), a copy typo, blank table rows, and evidence tables rendering zero rows. Being *finished* is a real differentiator against an incumbent's side project.

## 4.5 What NOT to conclude

- **Don't read HubSpot's presence as market validation of feature scope.** They shipped what was cheap given their existing platform, not what the customer most needs. The reuse pattern explains the feature set better than user research does.
- **Don't copy their AI-summary approach.** It works because Breeze already existed. Ours would be a new LLM cost line for a feature that summarises a table the user can already read.
- **Don't panic about the CRM segmentation.** On the evidence, most of it is greyed out for lack of data. `[GAP]` — this needs verifying before any strategic weight is placed on it either way.

---
---

# Appendix A — Evidence & Coverage

**Coverage vs the other teardowns**

| Dimension | Peec (live) | Searchable (video) | **HubSpot (live, truncated)** |
|---|---|---|---|
| Screens / IA | ✅ Full | ✅ Full | ✅ Full |
| Routes | ✅ | ✅ | ✅ Full incl. `?section=` deep links |
| API surface | ✅ | ❌ None | ✅ **Best of the three** — RPC method names + reporting architecture |
| Workflows | ✅ | ✅ | 🟡 Recommendation engine deep; 6 areas `[GAP]` |
| Recommendation quality | 🟡 | 🟡 | ✅ **Best of the three** — verbatim quotes + templating proof |
| Visual/chart analysis | ❌ | ✅ | 🟡 Component inventory only |
| Screenshot library | ❌ | ✅ 47 files | ❌ **None** — `save_to_disk` unusable in this build |
| Data model | ✅ | 🟡 | 🟡 UI + endpoint-name inferred |
| Pricing/packaging | ✅ | ✅ Full | ❌ Not captured — bundled into HubSpot plans |

**Why this one is truncated.** Browser access to the domain was revoked mid-investigation by the environment's allow-list. Access was live for the first half and denied on every subsequent route. The six `[GAP]` areas are recoverable in roughly 15 minutes of live capture if access is restored — the highest-value being the **ICP / buyer-journey segmentation assessment**, which is the only finding here that could change the strategic conclusion.

**Read-only verification:** trial quota confirmed unchanged at **10/25 prompts** at the end of inspection. No prompts created, no settings saved, no recommendation status or assignee changed, nothing generated, nothing deleted. Engine filter toggled during inspection and restored to all three.

---

*Read-only competitive study. Advisory only — does not edit the locked V1 tracker or DECISION_LOG. Methods, patterns and taxonomies are learned; **no verbatim code, copy or design is lifted.***
