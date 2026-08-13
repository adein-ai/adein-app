# Searchable — Competitor Teardown & Reference Study

**Prepared for:** ClerAEO AI · Competitive Intelligence
**Date:** 2026-07-20
**Subject:** Searchable — `app.searchable.com` (enterprise-tier AI-search-visibility / AEO analytics SaaS, YC-founded)
**Demo workspace observed:** `specialized.com` (Specialized, bike brand) · onboarding demo brand `plumgoodness.com` (Plum Goodness)
**Presenter in recordings:** Chris Donnelly (Searchable)

---

## 0. Scope, Method & Caveats

**Why this exists.** Searchable is an enterprise-tier competitor ClerAEO **cannot match on scale and does not intend to**. This study exists to extract *reference* — specifically its UI, dashboard, chart/infographic language, and its unusually smooth onboarding — to support ClerAEO's goal of becoming **"more infographically strong and less content."** The final synthesis is therefore a **borrow-vs-skip decision document**, not a rebuild plan.

**Evidence base — video only.** Two screen recordings supplied by the founder:

| Video | Duration | Resolution | Contents |
|---|---|---|---|
| Product walkthrough | 14 m 21 s | 2702×1440 | Full product tour, Loom-style (webcam bubble + burned-in captions) |
| Onboarding | 2 m 42 s | 2702×1440 | Marketing site → signup → 6-step onboarding → pricing |

**Method.** 591 frames extracted via ffmpeg (scene-change + timed sampling), deduplicated to 96 distinct screens with webcam/caption regions masked, curated to **47 named screenshots** in `./screenshots/`, indexed in `./frame_log.md`. Four analyst passes then ran over that evidence: UI/screen map, features/workflows, visual & information design, and synthesis.

**Hard limits of this evidence — read before trusting anything below:**
- **No live app access.** Searchable's domain is blocked by this environment's automation allow-list, and no trial account was reachable. Nothing was clicked; everything is observation of someone else's session.
- **No network traffic.** Therefore **no API endpoints, no request/response schemas, no field names.** The data model in §3.7 is inference from rendered UI only and is labelled as such.
- **No audio transcription.** Speech-to-text was unavailable; all quoted narration is read from **burned-in on-screen captions**.
- **Five sidebar destinations were never opened** — `Content`, `Opportunities` (badge 36), `Site Health`, `Issues`, `Knowledge Base`. Their existence and grouping are confirmed; their contents are not.
- **All screenshots come from a 756-prompt enterprise workspace.** Every visual pattern was designed for dense data and may degrade at V1 volumes — see §4.8 Q5.

**Corrections applied.** The analyst passes found five places where the initial frame log misread the screen. The screenshots are treated as authoritative throughout:

| Frame log said | Screenshots show |
|---|---|
| LLM Analytics at `/traffic`, badged **New** | `/ai-traffic`, badged **Beta** — and `Traffic` is a *separate*, never-opened sidebar item |
| LLM Analytics sub-tabs Topics / Sources / Directions | Overview · Pages · **AI Crawlers** · **Discovery** · Visitors · Logs · Setup |
| Prompt Research at `/prompts-research` | `/prompts/research` |
| Generate-modal tab "Seed Research" | **`Seed keyword`** |
| Review bucket "Unselected · Proposed" | **`Deselected = Proposed`** |
| Onboarding brand field "pre-filled" | A **ghost suggestion requiring `Tab` to accept** — a consent-preserving pattern, not a silent write |
| Pitch banner chip `Draft` | `1d left` + `Refresh · 5 left` |

> **Labelling convention:** **Confirmed** = visible in a screenshot or caption · **Inferred** = reasoned, not observed · **Recommendation** = ClerAEO design choice, not a Searchable fact · **Open** = needs validation.

---

## Executive Summary

Searchable is not an AEO dashboard — it is an **enterprise AI-visibility data platform with an agency distribution motion built on top**. The surface area is enormous (7 analytics tabs, Shopping, LLM Analytics, Prompt Research, a co-equal Agent mode, plus five unopened surfaces), but the metering reveals what they actually sell: **tracked prompts and projects**. Projects ladder 1 → 10 → unlimited; users are unlimited on every tier; white-label unlocks at $400. **The agency is the customer; the brand is the seat.**

Their moat is **not the UI and not the analysis** — both are copyable in weeks, and this document recommends copying the good parts. The moat is (a) **corpus scale and cadence** — 756 active prompts across 82 topics run *daily*, 15,720 responses in a single window, a recurring inference bill a small team cannot match; (b) **the 7,177-proposed-prompt backlog**, a self-refilling upgrade lever engineered into the review flow; and (c) **agency lock-in**, which is organisational rather than technical.

Two findings dominate everything else. First, **the onboarding**: six steps, ~95 seconds, ending with *"Running your first report"* showing the user's own logo — and only **then** the paywall. Value is proven before payment is requested. Second, **the visual system**: one hero metric per panel with the number set outside the chart, thirteen fit-to-purpose chart forms, colour-tinted heatmap tables instead of new chart components, favicons replacing text labels entirely, and — the flagship — **the colour-annotated narrative**, where analyst prose has strengths underlined green and weaknesses red, backed by a filterable Claims table containing the same records. That single pattern is the clearest answer to "more infographic, less content": it does not delete the content, it makes the content itself scannable.

The honest read: **they out-scale ClerAEO and always will; they cannot out-focus it.** Their dashboards are dense because they serve an operator who lives in the tool daily. A brand marketer who opens a tool weekly is underserved by that — and at a $125/month entry price for one project, the entire single-brand and solo-consultant band sits unserved beneath them. That is a pricing wedge, not a build.

---
---

# PART 1 — UI & Screen Map

## 1.1 Screen / route table

| Screen | Route | Purpose | Key sections & controls | Screenshot |
|---|---|---|---|---|
| Marketing site | not observed | Top of funnel | "Visibility & Analytics from AI Search — and the actions to drive growth"; `Start for free`, `Book a demo` | — |
| Create your account | not observed | Signup | `Sign up with Google`; First/Last name, Email, Password. Right panel: testimonial over a dense avatar wall | `onb_01_create_account.jpg` |
| Google OAuth | accounts.google.com | Federated auth | "Choose an account" → "Sign in to Searchable" | `onb_02_google_oauth.jpg` |
| Onboarding — website URL | `/signup` (implied by `returnTo=%2Fsignup%3Fresume%3D1`) | Capture domain | "What's your website URL?" / "We'll use this to generate your first AI visibility report."; one input, `Continue` full-width dark, `Back` plain text | `onb_03_website_url.jpg` |
| Onboarding — brand name | not observed | Confirm brand label | "What's your brand called?"; **ghost suggestion `Suggested: Plum Goodness` with a green `Tab` chip**; collapsed disclosure `My brand has other names or spellings` | `onb_04_brand_name.jpg` |
| Onboarding — brand details | not observed | Market scoping | `Brand reach` as five lettered cards **A–E**; `Primary location` and `Language` searchable selects with flag icons | `onb_05`, `onb_06`, `onb_07` |
| Onboarding — scanning | not observed | Async crawl | "Scanning website" + animated pixel-grid loader, no controls | `onb_08_scanning_website.jpg` |
| Onboarding — competitors | not observed | Competitive set | "Who are your competitors?" / "List your 3 main competitors (up to 5 total)"; 8 suggested favicon chips + regenerate icon; 3 filled rows + 2 `Optional` | `onb_09`, `onb_10` |
| Onboarding — first report | not observed | Value moment | Branded card with detected logo + domain; nightly-refresh promise; `Go to dashboard` | `onb_11_running_first_report.jpg` |
| Choose your plan | `/signup/select-plan?projectId=…&workspaceId=…&brandName=…&websiteUrl=…` | Paywall | Monthly \| Yearly –20% toggle; Pro/Scale/Enterprise; `Product Tour — See How Searchable Works` + `▶ Watch Video` | `onb_12_choose_plan.jpg` |
| AEO Insights — Visibility | `/ai-search-insights?tab=visibility` | Headline visibility | Hero **24.7% +24.4%** over gradient area chart; `Rankings` table ("Click a brand to view as competitor"), own row tagged `You`; `Avg Position`; `Share of Voice` donut 15.3% | `app_06`, `app_07`, `app_08` |
| — Decision Journey / Position Distribution | same route, lower | Funnel + rank spread | 3-band funnel Learn TOFU 6.0%, Consider MOFU 35.8%, Purchase BOFU 36.3% with `Critical`/`Developing` badges; brand × P1–P5+ heatmap, `Low ▬ High` legend, `Avg #2.1` | `app_09`, `app_10` |
| AEO Insights — Mentions & Citations | `?tab=mentions` | Response-level evidence | "Every AI response across all prompts · 15,720 responses"; grouped parent/child rows; `Mentioned?`/`Cited?` ✓✗ chips, Position, favicon clusters with `+N`, relative timestamps, `Details`; `Group: Prompt`, `Export`; "Loading more…" | `app_11`, `app_12` |
| AEO Insights — Sentiment | `?tab=sentiment` | Perception | `Brand Perception` ring gauge **76/100** with `53% pos / 45% neu / 2% neg`; colour-annotated narrative; `Sentiment Score 74.2 −0.2` bar series; `Head-to-Head` 25% vs Giant 11% | `app_14` |
| AEO Insights — Sources | `?tab=sources` | Citation supply chain | `Top Domains` 5-line chart with favicon legend + `Show Gap Analysis`; `Content Types` with `Content`/`Social` tags, "21 content types"; `All URLs` table (Source, Source Type, Content Type, Used, Growth) | `app_01`, `app_16` |
| — Domain / URL drill-down | `?tab=sources&domain=tomsguide.com&url=…` | Single-citation analysis | Breadcrumb `All Sources › tomsguide.com › /best-picks/…`; KPI strip Source Type `Editorial`, Content Type `Ranked List`, Sources 260, Citations 17, Source Share 0.20%, Prompts 70, First Seen 7 days ago, Last Seen ~18 hours ago | `app_18` |
| — Source page detail | drawer | Page-level evidence | Scraped page content + `Details` rail (Brand, Sentiment, Mentioned status) | `app_17` |
| AEO Insights — Topics | `?tab=topics` | Topic competition | `Topic Position Rankings` sequential-green heatmap, model columns headed by favicon only, legend `Worse ▬ Better · 44 topics · Lower position is better`; `Topic Distribution` treemap sized by prompt count, coloured by visibility; topic rows with `Leading`/`Competitive` badges + competitor avatar strip | `app_22`, `app_23` |
| AEO Insights — Query Fanout | `?tab=query-fanout` | Sub-query expansion | Prompt, `Query Count` (green magnitude pills), `Avg per Execution`, `Word Transformations` | `app_24` |
| AEO Insights — Location | `?tab=location` | Geography | World choropleth + markers, `Visibility ▾` metric selector, hover returns Visibility / Positive Sentiment / SOV; footer "684 locations across 4 countries · 684 prompts · 15,720 responses" | `app_25` |
| Your Prompts | `/prompts` | Tracked inventory | Banner "The specialized.com configuration includes 756 visibility prompts across 82 topics, which are run daily." + `Go to Prompt Research ↗`; columns Prompt, Visibility Score, Avg Position, Sentiment, Topic, Branded, Volume (micro-bar glyph); grouped rows with inline `Analyze`; saved-view strip `All Prompts` + `＋` | `app_02` |
| — Prompt detail modal | overlay | Single-prompt analytics | Metadata strip (Date added, Topic, Branded, Volume, Location, `Status: Active`); Rankings; Visibility chart; Mention/Citation Sources; brand × model heatmap `You: 55.9%` | `app_03`, `app_05` |
| Prompt Research | `/prompts/research` (`?generate=1`) | Prompt discovery | Status tabs **`756 Active` / `7177 Proposed` / `14 Archived`**; topic rail with per-topic active\|proposed counts; `+ Add topic`, `Columns`, `Filter`, search; CTA `Generate Prompts & Topics`; `Usage` | `app_30` |
| Shopping | `/shopping?tab=brands\|products\|prompts` | Commerce surface | `Product Share of Voice 13.5%` legend-less donut with radial favicons; `Top Competitors`; `Shopping Visibility`; `Vendor Share`; Products card grid with real imagery, star ratings, review counts, "50 products"; `Product Categories` table | `app_26`, `app_27`, `app_28` |
| LLM Analytics | `/ai-traffic` (badged `Beta`) | Server-side AI traffic | Sub-tabs Overview · Pages · AI Crawlers · Discovery · Visitors · Logs · Setup; `All sources`, `Last 30 Days`, `Sitemap Only`; KPIs **AI Citations 60.8K +5.4K**, **AI Training 11.6K +1.4K**, **AI Referrals 259 −1**, **% AI Referrals 0.2% –**; `Compare bots`; Pages + Referrals with `AI only` filter | `app_29` |
| Traffic | not observed | Separate sidebar item below LLM Analytics | — | sidebar only |
| Agent home | `/agent` | Analyst copilot | Hero "Let's turn specialized.com's search data into wins."; composer with `＋` attach; `Set up your agent — 2/4 steps complete ▾`; suggested chips with shuffle; left rail `＋ New Chat` + `History` | `app_19` |
| Agent thread | `/agent/<uuid>` | Structured report | Bolded load-bearing claims + priority-ranked tables; `Worked for 1m 49s`; collapsed `Used tools · 6 tools ›`; `Share`; follow-up input | `app_20`, `app_21` |
| Pitch workspace | same routes under a pitch | Agency prospecting | Banner `Viewing Pitch for Artichoke` + `1d left`; `Refresh · 5 left`, `Pause pitch`, `Extend +7d`, `Convert to Client`, `Export`; **sidebar cut to 4 items**; conversion panel naming what's locked + "Prompts and data will transfer to your workspace quota" | `app_34`, `app_35` |
| Content / Opportunities `36` / Site Health / Issues / Knowledge Base | not observed | Never opened | — | sidebar only |

## 1.2 Global shell & navigation

**Layout.** Fixed left sidebar (~195px) + content column. The content column carries its own tab strip and filter bar; the sidebar is stable across every product view.

**Project switcher (top-left).** Current project with favicon + chevron. Opens a searchable panel with two tabs — **`Projects`** and **`Pitches`** — a `YOUR PROJECTS` list (1-800-Flowers, 247 Digital, 303 Demo, Aldi, andrewlloydwebber.com, Asam Beauty, Box Office, Coach, Cowshed…), `＋ New Project`, and `View all projects`. This is the agency seam.

**The `Dashboard | Agent` split.** A two-segment pill directly below the project switcher. This is a top-level **mode switch**, not a nav item — it swaps the entire sidebar body. Under `Dashboard`, the grouped analytics IA; under `Agent`, `＋ New Chat` + a `History` list. Placing an agent as a co-equal mode rather than a docked chat bubble is the most distinctive structural choice in the shell.

**Sidebar groups (Dashboard mode)** — small-caps labels, semantic phases of work rather than feature buckets (measure → define inputs → act → fix):
- **Analytics** — `AEO Insights`, `Shopping`, `LLM Analytics` (green `Beta`), `Traffic`
- **Prompts** — `Your Prompts`, `Prompt Research`
- **Actions** — `Content`, `Opportunities` (badge `36`)
- **On Page** — `Site Health`, `Issues`
- Pinned: `Knowledge Base` · Footer: user card (`Chris Donnelly`, `sales@searchable.com`)

**Top bar.** Global search `Find anything… ⌘K` on every screen including Agent. Right: `Cohort 4` badge, `Learn` (grad-cap), dark `Export` — with `Usage` substituted on prompt surfaces.

**Filter bar.** Left = scope (brand selector with favicon, `Last 7 days`, `Daily`, report icon). Right = refinement (`Refresh`, **`Unbranded` toggle**, `All Models`, `All Topics`, `Locations`). The `Unbranded` toggle is the most consequential control here — it recomputes the hero metric from **24.7% → 11.1%**, making the branded/unbranded distinction first-class rather than buried in settings.

## 1.3 Modals, drawers & overlays

| Name | Trigger | Contents |
|---|---|---|
| **Project / pitch switcher** | Project name | `Search projects…`, `Projects`\|`Pitches` tabs, favicon list, `＋ New Project`, `View all projects` |
| **Response detail drawer** | `Details` on a mentions row | `← Back`, model chip, country chip; prompt as title; `Date`, `Visibility: Mentioned Yes and cited`, `Mentions` brand chips; **full AI answer as markdown with inline brand highlighting**; right rail with `Highlight` toggle, Brands + colour swatches, `Fanout queries`, `Shopping fanout queries`, `Sources` cards |
| **Mention/citation filter** | `Mentioned & Cited ▾` | `All Responses`, `Mentioned`, `Cited`, `Mentioned & Cited`, `Mentioned, Not Cited`, `Cited, Not Mentioned`, `Not Mentioned`; tooltip "Filter by mention and citation status" |
| **Source Sentiment drawer** | Drill from Sentiment | Breadcrumb `AEO Insights › Sentiment › Source Sentiment`; `3 Platforms`; KPI tiles Positive 20 / Neutral 5 / Negative 4 / **Total 29 across 3 platforms**; `Claims` table — "21 claims about Specialized" with claim + supporting sentence, sentiment chip, platform favicon, source domain |
| **Source page detail drawer** | Source row | Scraped page content + Details rail |
| **Prompt detail modal** | Prompt row | Metadata, Rankings, chart, Mention/Citation Sources, heatmap |
| **Generate Prompts & Topics** | Prompt Research CTA | Two-pane. Left instructional: heading, body, `Tips`, integration callout **"Google Search Console connected. Topic suggestions are enriched with the queries your site already ranks for."**, carousel dots. Right: tabs `Your brand` · `Seed keyword` · `Competitors`, collapsible panels incl. `Suggested topics 62` and `Manual entry`, disabled footer `Select Topics to Continue →`. Step 3 buckets results `Selected = Active` / `Deselected = Proposed` / `Discard` (triple-click) |

## 1.4 UI states observed

- **Loading** — dedicated "Scanning website" onboarding step with pixel-grid loader; **skeleton loaders** in the pitch workspace where card chrome, titles and footers render immediately and only the data region is skeletonised; incremental "Loading more…" against "4 of 3,880"; narrated 20–30s generation wait.
- **Empty** — LLM Analytics all-zero KPI state with blank chart placeholder (which is what makes the `Setup` tab load-bearing); drawer sections render "No fanout queries" as muted inline text, not illustrated empty states.
- **Onboarding** — six steps, one question per screen, no app chrome, thin top progress line, **no step counter**, `Continue` disabled-and-grey until satisfied then solid dark, `Back` always plain text.
- **Badges** — `Beta` (LLM Analytics), `Cohort 4`, `36` (Opportunities), `You`, `Leading`/`Competitive`, `Popular`, `1d left`, `Owned`/`Earned`/`Social`, `Critical`/`Developing`.
- **Paywall / gating** — plan chooser appears *after* `Go to dashboard`; metered on tracked prompts and projects; **gating is visible in the nav itself** — pitch mode drops `Actions`, `On Page`, `LLM Analytics` and `Traffic`, and the conversion panel names exactly what's withheld: "Unlock traffic analytics, content workflows, opportunity tracking, and on-page audits."

## 1.5 Reusable components & design patterns

**Layout** — persistent sidebar with small-caps group labels · `Dashboard|Agent` mode toggle above the nav · tab-strip + filter-bar sandwich (filters survive tab changes) · two-column grid where **left = your trend, right = the competitive ranking**, learned once and reused everywhere.

**Card anatomy (one template everywhere)** — icon + bold title + `ⓘ` + a muted middot subtitle that *defines* the metric in plain English ("Your brands visibility trend across LLMs", "Brands dominating product carousels", "Pages most often cited in AI responses") + top-right view-switcher icon pair + data region + footer stat line ("Showing data for 7 days", "Top 5 domains", "13.5% product share across 6 brands"). **The subtitle-as-definition removes the need for a glossary in a category where metric names are not yet standard.**

**Data display** — KPI hero metric (one very large number per view, delta chip beside, chart demoted below) · KPI tile row separated by hairlines · ranked competitor table with favicons and a `You` tag · **heatmap table** (cells tinted by magnitude, legend in the footer) · worksheet table (dense, `Columns`/`Filter`, grouped rows, saved-view strip) · **fit-to-purpose chart vocabulary** (13 forms, deliberately not one type reused) · sparkline-as-cell for `Volume`.

**Identity & status** — **favicon as identity anchor** everywhere (Topic Rankings uses favicons *only*, no brand text at all) · chips and badges instead of sentences · semantic colour · avatar strip under topic rows.

**Interaction** — **right-side drawer over navigation**, parent dimmed behind, internal breadcrumbs · **colour-annotated narrative** · cross-surface handoff buttons (`Go to Prompt Research ↗`, `Show Gap Analysis`, `Convert to client`) so analysis routes into action rather than dead-ending · guided-modal pattern · progressive setup nudge tracked *per workspace* (`2/4` on Specialized, `1/4` on the pitch) · lettered option cards · suggestion chips with regenerate · **density inversion**.

## 1.6 Navigation map

```mermaid
graph TD
    MKT[Marketing site] --> SU[Create your account]
    SU --> OAUTH[Google OAuth consent]
    OAUTH --> ONB1[Onboarding website URL]
    SU --> ONB1
    ONB1 --> ONB2[Onboarding brand name]
    ONB2 --> ONB3[Brand details A to E, country, language]
    ONB3 --> ONB4[Scanning website loader]
    ONB4 --> ONB5[Competitors, 3 required 2 optional]
    ONB5 --> ONB6[Running your first report]
    ONB6 --> PLAN[Choose your plan]
    ONB6 --> SHELL[App shell]
    PLAN --> SHELL

    SHELL --> PROJ[Project switcher]
    PROJ --> TABP[Projects tab]
    PROJ --> TABPI[Pitches tab]
    TABPI --> PITCH[Pitch workspace, reduced sidebar]
    PITCH --> CONV[Convert to Client]
    CONV --> TABP

    SHELL --> MODE{Dashboard or Agent}
    MODE --> AGENT[Agent]
    AGENT --> AOUT[Structured analyst report]
    MODE --> DASH[Dashboard mode]

    DASH --> AEO[AEO Insights]
    DASH --> SHOP[Shopping]
    DASH --> LLMA[LLM Analytics Beta at ai-traffic]
    DASH --> TRAF[Traffic, not observed]
    DASH --> YP[Your Prompts]
    DASH --> PRES[Prompt Research]
    DASH --> ACT[Content and Opportunities, not observed]
    DASH --> ONP[Site Health and Issues, not observed]

    AEO --> T1[Visibility]
    AEO --> T2[Mentions and Citations]
    AEO --> T3[Sentiment]
    AEO --> T4[Sources]
    AEO --> T5[Topics]
    AEO --> T6[Query Fanout]
    AEO --> T7[Location]

    T1 --> DJ[Decision Journey and Position Distribution]
    T2 --> DRW[Response drawer with brand highlighting]
    T3 --> SSD[Source Sentiment drawer with claims]
    T4 --> DOM[Domain drill down]
    DOM --> PGD[Source page detail drawer]

    YP --> PDM[Prompt detail modal]
    YP --> PRES
    PRES --> GEN[Generate Prompts and Topics modal]
    GEN --> G4[Review, Selected Deselected Discard]
```

## 1.7 Confirmed vs Inferred (UI)

**Confirmed.** All routes listed in §1.1 with a value in the Route column were read from the address bar. Shell composition, all ten sidebar items and their groups, the `Dashboard|Agent` toggle, `⌘K` search, `Cohort 4`/`Learn`/`Export`/`Usage`. All seven AEO tabs, three Shopping tabs, seven LLM Analytics tabs. The `Unbranded` toggle demonstrably changing 24.7% → 11.1%. All seven overlays and their contents. Skeleton loaders, "Loading more… 4 of 3,880", the scanning step, disabled `Continue`, the all-zero LLM Analytics state. The pitch reduced sidebar and its named lock-outs. On-screen copy: "756 visibility prompts across 82 topics, which are run daily", "Prompts and data will transfer to your workspace quota", the GSC callout.

**Inferred.** Routes for the five never-opened destinations (no route asserted). `Traffic` as conventional/referral web analytics — inferred from adjacency and naming only. Onboarding step URLs (only the plan step was legible; `returnTo=%2Fsignup%3Fresume%3D1` implies resumable `/signup` state). Drawer-vs-modal classification, made on visual behaviour since no URL was observed during overlay display. That A–E letters are keyboard shortcuts — the affordance is standard but no keypress was shown. `Cohort 4` semantics. `Learn` contents. Sort behaviour (carets present, never used). Saved views (`＋` never clicked). **Responsive behaviour — no mobile or narrow viewport appeared at any point.** **Error, validation, permission and rate-limit states — nothing failed on camera.** Settings, billing management and user/role administration — no such screen appeared; existence is presumed only from "Unlimited users" and white-label appearing in pricing.

---
---

# PART 2 — Features & Workflows

## 2.1 Feature inventory

| Feature | Where | Trigger | Inputs / controls | Output | Notes / gating |
|---|---|---|---|---|---|
| Visibility Score | `?tab=visibility` | Default landing | Brand, range, granularity, `Unbranded`, models, topics, locations | Hero % + delta + area chart | `Unbranded` materially changes it: 24.7% → 11.1% |
| Rankings | Visibility, right | Same view | "Click a brand to view as competitor" | #, Brand + favicon, Visibility, SOV, Sentiment | Clicking a competitor re-pivots the whole view |
| Avg Position / Share of Voice | Visibility, lower | Same view | Chart/table toggles | Ranked list w/ deltas; donut `15.3% +0.6%` | Pitch workspace showed 5.8% +1.0% |
| Decision Journey | Visibility | Scroll | — | Funnel: Learn 6.0%, Consider 35.8%, Purchase 36.3% | `Critical` / `Developing` badges |
| Position Distribution | Visibility | Scroll | — | Brand × P1–P5+ heatmap, `Avg #2.1 (−0.2)` | `Low ▬ High` legend |
| Mentions & Citations | `?tab=mentions` | Tab | `Group: Prompt`, status filter, search, `Export` | Grouped response rows w/ ✓✗ chips, position, favicon clusters | "15,720 responses" |
| Mention/citation filter | Mentions | `Mentioned & Cited ▾` | 7 options | Filtered set | `Cited, Not Mentioned` is the interesting one |
| Response detail drawer | Overlay | `Details` | `Highlight` toggle | Full answer + inline brand highlighting | Rail: Brands, Fanout, Shopping fanout, Sources |
| Sentiment / Brand Perception | `?tab=sentiment` | Tab | `ChatGPT ▾` model selector | Gauge 76/100 + colour-annotated narrative | `Updated Jul 5, 2026`, `+10 Sources` |
| Sentiment Score / Head-to-Head | Sentiment | Scroll | — | `74.2 −0.2` bars; 25% vs Giant 11% stacked bar | Each side gets a `Known for` chip column |
| Source Sentiment / Claims | Drawer | Drill | — | 4 KPI tiles; claims table | "21 claims about Specialized" |
| Sources | `?tab=sources` | Tab | `All Types`, `Group by Domain`, `Show Gap Analysis` | 5-line domain chart; content-type list; All URLs table | Tags `Owned`/`Earned`/`Social` |
| Source drill-down | `?tab=sources&domain=…&url=…` | Click source | Breadcrumb | KPI strip incl. Source Share 0.20%, First/Last Seen | Tracked URL carries `?utm_source=chatgpt` |
| Topics | `?tab=topics` | Tab | — | Rankings heatmap (favicon-only columns); treemap; topic rows | `Leading`/`Competitive`; "View all 107 prompts" |
| Query Fanout | `?tab=query-fanout` | Tab | — | Prompt, Query Count, Avg per Execution, Word Transformations | Green magnitude pills |
| Location | `?tab=location` | Tab | `Visibility ▾` metric selector | Choropleth + region table | Canada 34.4%, UK 27.7%, US 27% |
| Your Prompts | `/prompts` | Sidebar | `By topic`, `Filter`, `Columns`, `Usage` | Prompt table + topic chips | 756 prompts / 82 topics / daily |
| Prompt Research | `/prompts/research` | Sidebar | `756 Active` / `7177 Proposed` / `14 Archived`; topic rail w/ active\|proposed counts | Worksheet table | A topic with high proposed + zero active is a **quantified coverage gap** |
| Generate Prompts & Topics | Modal | CTA | `Your brand` / `Seed keyword` / `Competitors` | Topics → generated prompts | GSC-enriched; `Suggested topics 62` |
| Review generated prompts | Modal step 3 | After generation | Per-row select; triple-click to discard | `Selected = Active`, `Deselected = Proposed`, `Discard` | Footer `N of M selected`, `Add N to active prompts` |
| Shopping | `/shopping` | Sidebar | 3 sub-tabs | SOV donut 13.5%; product cards w/ images + ratings; categories table | `Prompts` sub-tab never opened |
| LLM Analytics | `/ai-traffic` | Sidebar (`Beta`) | `All sources`, `Last 30 Days`, `Sitemap Only`, `Compare bots` | 4 KPIs + area chart + Pages/Referrals | `AI only` filter chip |
| Agent | `/agent`, `/agent/<uuid>` | Mode toggle | Composer, `＋`, chips + shuffle, `New Chat`, `History`, `Share` | Structured analyst report | `Worked for 1m 49s`, `Used tools · 6 tools` |
| Agent setup | Agent home | Disclosure | — | `2/4 steps complete` (`1/4` on pitch) | Per-workspace state |
| Projects / Pitches | Switcher | Click | Tabs, search, `＋ New Project` | Client list | ≥9 named clients |
| Pitch mode | Any view | Open a pitch | `Refresh · 5 left`, `Pause pitch`, `Extend +7d`, `Convert to Client` | Reduced 4-item workspace | `1d left` expiry |
| Convert to Client | Pitch | Button | — | Pitch → full project | "Prompts and data will transfer to your workspace quota" |

## 2.2 Onboarding walkthrough — the headline finding

**Six screens, ~95 seconds, and the paywall is the seventh — after the first report is already running.**

Confirmed anchors: signup 0–18s; user browses plumgoodness.com 44–62s; **product onboarding runs 63s → 158s**. Per-step timings below are apportioned across that window; only the endpoints are directly evidenced.

**Step 1 — Website URL** (~63–70s). One input, placeholder `https:// example.com`. `Continue` disabled until input exists. *The subtitle does the persuasive work: it tells you what the input buys you.*

**Step 2 — Brand name, `Tab` to accept** (~70–80s). **Not silently pre-filled** — a ghost suggestion `Suggested: Plum Goodness` with a green `Tab` chip reading `to use "Plum Goodness"`. The name was derived from the URL between screens, but the user accepts it with one keystroke. Below: a collapsed `My brand has other names or spellings` disclosure — alias capture deferred so it never blocks the fast path. **This is a consent-preserving pattern, not an autofill.**

**Step 3 — Brand details, A–E** (~80–100s). Five stacked cards with letter badges in a left gutter — a keyboard affordance that also renders the taxonomy as a scannable spectrum from widest to narrowest: **A Global** ("Customers in multiple countries, no single primary market"), **B Primary market + international reach**, **C Nationwide**, **D Regional**, **E Local** ("A single city, neighbourhood, or local area"). Then `Primary location` and `Language` as flag-icon selects. *The only screen that breaks the one-question-per-screen rule.*

**Step 4 — Scanning website** (~100–110s). Animated pixel-grid loader, no percentage, no log. This is the beat where competitor detection happens.

**Step 5 — Competitors** (~110–140s). Under a `Suggested` label with a **regenerate icon**, eight competitor chips each carrying its real favicon: mamaearth.in, thedermaco.com, beminimalist.co, dotandkey.com, mcaffeine.com, buywow.in, earthrhythm.com, drsheths.com. *For an India-market beauty brand this list is credibly accurate — which is the entire persuasive point of the screen.* Below: **three rows with placeholder `competitor.com`, two labelled `Optional`**. Clicking a chip fills the next empty row and the chip gains an `×`, so selection state is mirrored in two places. `Continue` stays grey until the three required rows are filled.

*The 3-required/2-optional split is a deliberate quality floor: three competitors is the minimum for a comparative report to mean anything, and the suggestions make hitting that floor a three-click job rather than a research task.*

**Step 6 — Running your first report** (~140–150s). A branded card shows the detected Plum Goodness logo and domain — proof the scan worked — above copy promising the report is building and *"We'll run this automatically every night so you always know how your brand appears across ChatGPT, Perplexity, Claude, and more."* One button: `Go to dashboard`. **The daily-refresh promise is made here, before any commercial conversation.**

**Step 7 — Choose your plan** (~150–158s). Only now. "Start a 14-day trial for free, no risk. Cancel anytime."

**Why the sequencing matters.** In order, the user has: seen their own logo correctly detected, seen eight plausible competitors named without typing anything, and been told a report is generating and will refresh nightly. Every one is a competence demonstration. **The price is quoted only after the product has proven it understands the user's business.**

### Pricing (confirmed)

| | **Pro** | **Scale** (`Popular`) | **Enterprise** |
|---|---|---|---|
| Price | **$125**/mo | **$400**/mo | **$999**/mo |
| Tracked prompts | 100 | 500 | 1250 |
| Projects | 1 | 10 | Unlimited |
| Countries per project | Unlimited | Unlimited | Unlimited |
| Unlimited users | ✓ | ✓ | ✓ |
| MCP integration | ✓ | ✓ | ✓ |
| White-label reports | ✗ | ✓ | ✓ |
| API access | ✓ | ✓ | ✓ |
| Priority support | ✗ | ✗ | ✓ |
| Dedicated CSM | ✗ | ✗ | ✓ |

Monthly | Yearly –20%. BASE = 3 platform icons with a `Daily` badge; 6 further platforms as **available add-ons** on every tier.

## 2.3 Core product workflows

**Monitoring visibility.** Land on Visibility → read hero 24.7% +24.4% → **toggle `Unbranded`** to strip brand-name prompts; the score drops to 11.1%, which is the honest number → narrow by models/topics/locations → scan Rankings → click any competitor row to re-pivot → scroll to Decision Journey and Position Distribution to see *where in the funnel* and *at what rank*.

**Analysing a single AI response.** Mentions tab → grouped parent (question) / child (per-model answer) rows → `Details` opens a right drawer over the list, context preserved → header pre-answers with `Mentioned Yes and cited` → body renders the **full answer as markdown with brand names highlighted inline**, own brand green, competitors in their own tints → the Details rail lists every brand with a matching colour swatch, **so the rail is a legend for the highlighting** → `Highlight` toggle switches annotation off. *The raw artefact is the interface: rather than abstracting AI answers into metrics only, the product shows the actual text and annotates it.*

**Source & citation analysis.** Sources → multi-line domain trend → Content Type table tagged `Owned`/`Earned`/`Social` (the "what kind of content gets cited in my category" answer) → click a domain → breadcrumb `All Sources › tomsguide.com › /best-picks/…` → per-URL KPI strip quantifies one page's influence (Sources 260, Citations 17, Source Share 0.20%, Prompts 70, First/Last Seen) → page drawer shows the **scraped page content itself**, so you read the exact editorial shaping AI answers about you. Narration flags this as the highest-value surface: *"source is the most important part of the tool, in my opinion."*

**Sentiment & claims.** Gauge 76/100 → read the colour-annotated narrative → `Sentiment Score 74.2 −0.2` for trend, Head-to-Head for share → drill to Source Sentiment → work the Claims table, each row a bolded claim + supporting sentence + polarity chip + the model that said it + the source domain that supplied it. **This closes the loop from feeling to cause: a negative score resolves into a specific claim traced to a specific URL you can go and address.**

**Topic analysis.** Topic Rankings heatmap (scan for rows where a competitor's cell is dark and yours pale) → Topic Distribution treemap (**size = prompt count, colour = visibility score** — coverage and quality in one mark) → topic rows with `Leading`/`Competitive` badges and competitor avatar strips.

**Prompt generation.** `/prompts/research` shows **756 Active / 7177 Proposed / 14 Archived**, with per-topic `active | proposed` counts — a topic at `0 | 30` is a visible, quantified gap. `Generate Prompts & Topics` → tab 1 `Your brand` (existing topics, `Suggested topics 62`, manual entry; GSC-enriched) or tab 3 `Competitors` ("Best for finding coverage gaps where competitors rank but you don't yet") → `Select Topics to Continue` → ~20–30s generation with skeleton rows → **Review**: `Selected = Active` ("Tracked in your dashboard right away") / `Deselected = Proposed` ("Saved to your topic for later review") / `Discard` (triple-click).

> **Nothing generated is thrown away by default, so the Proposed pool becomes a standing backlog. That is how 7,177 proposed accumulate against 756 active — a 9.5:1 ratio — and it is also what makes tracked-prompt count the natural thing to meter.**

**Using the Agent.** Hero personalises per workspace → composer or a suggested chip ("Why does AI trust canyon.com over us?") with shuffle → `Set up your agent` tracks per-workspace config → thread gets its own URL → `Worked for 1m 49s` with expandable `Used tools · 6 tools` → output is a **structured analyst report**: prose with load-bearing claims bolded ("**'electric bikes' has 1.22M monthly US searches**", "**92.5% mention rate**", "only **3.3% mention rate** and is currently targeted to GB, not the US"), followed by priority-ranked tables. History reveals scope extends past analytics into execution — "Fix Render-Blocking Resources", "Connect Notion Workspace", "Fix Missing Product Schema".

**Agency Pitch → Convert.** Switcher `Pitches` tab → open a pitch → banner `Viewing Pitch for Artichoke` + `1d left` on every view → `Refresh · 5 left`, `Pause pitch`, `Extend +7d` → **sidebar cut to 4 items** → persistent panel "Convert this pitch to a client — Unlock traffic analytics, content workflows, opportunity tracking, and on-page audits" with the footnote "Prompts and data will transfer to your workspace quota."

*This is a complete pre-sales motion inside the analytics product: an agency generates a real, data-backed pitch for a prospect; the pitch is time-boxed and refresh-metered so it can't become a free forever tier; the missing features are named as the upgrade reason on the panel itself; conversion is one click that carries the data forward.* Narration confirms the quota model: *"You get 500 prompts across 10 different workspaces"* — matching Scale at $400.

## 2.4 Workflow diagrams

```mermaid
flowchart TD
    A[Marketing site] --> B[Create your account]
    B --> C[Google OAuth or email]
    C --> D[Step 1 website URL]
    D --> E[System derives brand name from URL]
    E --> F[Step 2 brand name, Tab to accept]
    F --> G{Other names or spellings}
    G -->|Expand| H[Add aliases]
    G -->|Skip| I[Step 3 brand details]
    H --> I
    I --> J[Brand reach A to E]
    J --> K[Country and language]
    K --> L[Step 4 scanning website]
    L --> M[Competitors auto detected]
    M --> N[Step 5 competitors]
    N --> O{3 required slots filled}
    O -->|No| N
    O -->|Yes| P[Step 6 running your first report]
    P --> Q[Nightly refresh promised]
    Q --> R[Go to dashboard]
    R --> S[Step 7 choose your plan]
    S --> T[14 day free trial]
```

```mermaid
flowchart TD
    A[Prompt Research 756 active 7177 proposed] --> B[Generate Prompts and Topics]
    B --> C{Seeding source}
    C -->|Tab 1| D[Your brand]
    C -->|Tab 2| E[Seed keyword]
    C -->|Tab 3| F[Competitors]
    D --> D2[Suggested topics 62]
    D2 -.->|enriched by| G[Google Search Console]
    F --> F2[Suggest topics]
    D2 --> H[Select Topics to Continue]
    E --> H
    F2 --> H
    H --> I[Generating for 20 to 30 seconds]
    I --> J[Review generated prompts]
    J --> K{Per prompt decision}
    K -->|Selected| L[Active, tracked immediately]
    K -->|Deselected| M[Proposed, saved for later]
    K -->|Triple click| N[Discarded]
    L --> O[Counts against tracked prompt quota]
    M --> A
```

```mermaid
flowchart TD
    A[Visibility with Unbranded toggle] --> B{Falling or flat}
    B -->|Rank| C[Position Distribution]
    B -->|Funnel| D[Decision Journey]
    B -->|Topic| E[Topic Rankings and treemap]
    C --> F[Mentions and Citations]
    D --> F
    E --> F
    F --> G[Filter to Cited Not Mentioned]
    G --> H[Open response drawer]
    H --> I[Read answer with brand highlighting]
    I --> J[Inspect Sources rail]
    J --> K[Sources tab and domain drill down]
    K --> L[Page detail with scraped content]
    L --> M{Owned Earned or Social}
    M -->|Earned or Social| N[Sentiment and Claims]
    N --> O[Identify claim and source URL]
    M -->|Owned| P[Gap on your own site]
    O --> Q[Ask the Agent]
    P --> Q
    Q --> R[Report with prioritised tables]
    R --> S[Add prompts or fix content]
    S --> A
```

## 2.5 Scale & metering signals

- **Corpus:** 756 active prompts / 82 topics / **daily**, plus **7,177 Proposed** and 14 Archived — a 9.5:1 proposed:active ratio, the direct arithmetic consequence of "Deselected = Proposed, never deleted."
- **Volume:** "15,720 responses" in the selected window.
- **Metering:** tracked prompts (100/500/1250) and projects (1/10/∞). Narration independently confirms Scale: *"500 prompts across 10 different workspaces."* Note the demo workspace at **756 active exceeds Scale's 500 and approaches Enterprise's 1250** — read 756 as an internal/uncapped showcase, not a typical configuration.
- **The upsell mechanic:** because tracked prompts are the metered unit and generation is the most delightful loop, **the Proposed backlog is a permanently visible upgrade prompt — 7,177 ideas one click from a quota you've already filled.**
- **Latency surfaced, not hidden:** generation "20 to 30 seconds"; Agent `Worked for 1m 49s` / `Used tools · 6 tools`. Positioned as evidence of depth.
- **Cadence:** daily — promised in onboarding, corroborated by the `Daily` badge on all tiers and `Daily` as default granularity.
- **Third monetisation axis:** 3 base platforms vs 6 paid add-ons on every tier.
- **Freshness:** per-URL `First Seen 7 days ago` / `Last Seen about 18 hours ago`, consistent with the nightly cadence.

## 2.6 Confirmed vs Inferred (Features)

**Confirmed.** The six-step/~95s onboarding with the paywall at step seven. `Tab`-to-accept ghost brand suggestion and the collapsed alias disclosure. A–E lettered reach cards. The scanning step. Eight favicon competitor chips with regenerate; 3 required + 2 optional. **`Continue` disabled-until-valid — the only validation behaviour observable anywhere in the evidence.** Nightly refresh promise. Full pricing table. All seven AEO tabs opened on camera. The `Unbranded` toggle changing 24.7% → 11.1%. Response drawer with inline highlighting and `Highlight` toggle; `Fanout queries` and `Shopping fanout queries` as separate rail sections. The seven-option mention/citation filter. Source drill-down KPI strip. `Owned`/`Earned`/`Social` taxonomy. Scraped page content in the drawer. "21 claims about Specialized". Prompt Research three-state model with counts 756/7177/14. The three generate tabs, `Suggested topics 62`, GSC callout. "20 to 30 seconds". Agent report format, runtime, tool count, `/agent/<uuid>`, `Share`, history spanning technical-SEO fixes and integrations. Shopping product cards with ratings. LLM Analytics at `/ai-traffic` with its seven sub-tabs and four KPIs. `Traffic` as a separate item. Projects/Pitches switcher with ≥9 clients. Full pitch control set and the reduced four-item sidebar. `Cohort 4`, `Learn`, `⌘K`, `Usage`.

**Confirmed to exist, contents unknown.** `Content`, `Opportunities` (badge **36**), `Site Health`, `Issues`, `Knowledge Base` — never opened. Their *purpose* is nonetheless corroborated by two independent on-screen sources: their sidebar grouping (`Actions`, `On Page`) and the pitch upgrade panel naming "content workflows, opportunity tracking, and on-page audits". Also unopened: Shopping `Prompts`, six of seven LLM Analytics sub-tabs, the `Seed keyword` tab, `Traffic`, `Learn`, `Export` output.

**Inferred.** That competitor detection runs during the scanning step (loader position + market-accurate results, mechanism unseen). That brand-name derivation happens between screens (scrape vs WHOIS vs LLM unknown). That A–E are keyboard shortcuts. **That `Go to dashboard` reaches a usable dashboard pre-payment — the recording cuts to the plan screen, so what a pre-payment dashboard contains is genuinely unknown.** That quota is enforced at `Add N to active prompts`. That the Proposed pool functions as an upgrade lever (structurally near-certain; no upsell prompt observed). That the demo account is uncapped/internal. That Agent tool-calling operates over the product's own data surfaces (tool list never expanded). That the Agent can execute, not only analyse (imperative history titles, no such run opened). That model coverage is a third monetisation axis. That pitches are time-boxed to prevent free-tier abuse.

---
---

# PART 3 — Visual & Information Design

> **This is the most important part of this document for ClerAEO.** No prior competitor doc in the corpus analyses charts or information density; the existing Lens A–E taxonomy has no slot for visual design. Everything here is net-new.

## 3.1 Chart vocabulary

Searchable has no house chart type. It has a house *rule*: pick the geometry that makes the specific comparison pre-attentive, then put the number outside the chart. Thirteen distinct forms across seven tabs.

| Chart type | Where | Encodes | Why that form | Ref |
|---|---|---|---|---|
| **Gradient area** (red stroke, pink fade) | Visibility; Mentions trend; Sources drill-down | One metric over time | Fill reads as "volume of presence". **Axis deliberately clipped to 20–30%**, so a 4-point swing fills the panel — shape communicates *movement*, magnitude lives in the headline number | `app_06`, `app_07` |
| **Multi-line series** (5 series, favicon legend) | Sources → Top Domains | Citations per domain over time | Domains must be compared against each other; area fill would occlude. Legend uses favicon + domain so line identity resolves without a colour lookup | `app_16` |
| **Donut, favicon-labelled** | Avg Share of Voice; Product SOV | Composition across ~6 brands | Part-to-whole where the whole is meaningful. **No text legend** — competitor favicons sit radially at each segment. Identity is carried by the mark | `app_08`, `app_26` |
| **Ring gauge 0–100** | Brand Perception `76` | A bounded index | Unfilled arc makes headroom legible. Sub-legend decomposes it `53% pos / 45% neu / 2% neg` | `app_14` |
| **Funnel, 3 bands** | Decision Journey | Mention rate at TOFU/MOFU/BOFU | **The metaphor is the information.** Tapering geometry pre-loads an expectation of decay, so `6.0% → 35.8% → 36.3%` reads as anomalous instantly — the top is starved. A bar chart would not make that legible | `app_09` |
| **Heatmap table, diverging** | Position Distribution; prompt-detail brand × model | Rate across ordinal buckets | Two categorical axes + one measure — the only form that fits ~10 brands × 6 positions on screen. Colour lets you scan a column without reading a digit | `app_10`, `app_05` |
| **Heatmap table, sequential green** | Topic Position Rankings | Avg rank per topic per engine | Unipolar measure → sequential ramp. Legend explicitly says `Worse ▬ Better · Lower position is better` — they disambiguate the inverted scale **in words** rather than assume | `app_22` |
| **Treemap** | Topic Distribution | **size = prompt count, colour = visibility score** | The only compact form answering "where is my coverage concentrated *and* am I winning there". The subtitle states the double encoding verbatim | `app_22` |
| **Stacked horizontal bar, 2 segments** | Head-to-Head 25% vs 11% | Binary share vs one competitor | A donut for two values is wasteful; a full-width bar gives each side a column beneath it for its `Known for` chips | `app_14` |
| **Vertical bar series + flat trend line** | Sentiment Score over time | Sentiment per period | Bars imply discrete sampling, which sentiment is. The overlaid line silently answers "is this drifting?" without a second chart | `app_14` |
| **Choropleth + markers** | Location | Visibility per country | Geography is the one case where spatial position is free meaning. `Visibility ▾` selector lets one map serve several measures; hover returns three numbers at once | `app_25` |
| **Micro-glyph bar (5 segments)** | `Volume` table cell | Search volume as a coarse band | Not a chart — a *typographic* one. One cell, no axis, no number, communicates "roughly this much" | `app_05` |
| **Magnitude pill** | Query Fanout counts | Count, sorted desc | Number and its shading share one mark; sorting ranks, tint conveys magnitude | `app_24` |

**Three cross-cutting mechanics:**
1. **Chart-type toggles** — most panels carry a two-icon header toggle (donut ⇄ trend, bar ⇄ line). One data source, user-chosen geometry.
2. **Footer stat lines** — nearly every panel closes with the sample size in grey: `15.3% share of voice across 6 brands`, `684 locations across 4 countries · 684 prompts · 15,720 responses`, `44 topics · Lower position is better`. **The sample size is stated exactly where a sceptical reader looks for it.**
3. **Legends bottom-right, ~10px grey, never over the plot** — and they persist in sticky panel footers even when the chart scrolls away. The encoding key outlives the chart.

## 3.2 Information hierarchy

**One hero metric per view.** Every primary panel resolves to a single ~32px number placed **top-left of the panel, above and outside the chart**: `Visibility Score 24.7%`, `Avg. Share of Voice 15.3%`, `Sentiment Score 74.2`, `Product Share of Voice 13.5%`.

> The chart never contains the answer. It contains the *shape* of the answer. **A user who reads only the hero numbers has a complete status report**; the charts exist for the user who then asks "since when?"

**Delta chips as second read.** Immediately right, at ~half the type size, signed and coloured: `+24.4%` green, `−0.2` red. Direction carried by both sign *and* hue — correct redundancy for colour-vision safety. A flat delta renders as an en-dash `–`, not `0.0%`: **zero-change is visually silenced rather than shouted.**

**KPI row as compressed dashboard.** Four tiles, hairline dividers, each label + `ⓘ` + value + delta. In the Source Sentiment drawer the fourth tile is a **reconciliation tile** (`Total 29 across 3 platforms`) proving the first three sum correctly.

**Card subtitles are definitions, not labels** — `Where brands appear in AI responses`, `What types of content get cited`, `Human traffic referred by source`. **This is how Searchable avoids a glossary: the definition ships inside the card header, costs one line, and is skipped by anyone who already knows.**

**Two-column asymmetry** — left = your trend, right = the competitive ranking, consistently. Learned once, applies everywhere.

## 3.3 Colour & semantic encoding

- **Green = positive / present / winning / owned** — deltas, `✓ Yes`, `Positive` pills, `Leading`, `Active`, inline strength phrases, `Content` tags, high-visibility treemap tiles, and the ring drawn around the **own-brand** favicon.
- **Red = negative / absent / attention** — `✗ No`, `Negative`, negative deltas, `Critical`, inline weakness phrases, low end of every diverging ramp.
- **Amber = the honest middle** — `Developing`, `Competitive`, `Social`, mid-range cells. **The genuine third state matters: it stops every non-winning result reading as failure.**
- **Terracotta is also the brand accent** — used sparingly (Popular badge, primary chart fill). *This is the one place the system is overloaded: the same warm red is both "our brand" and "negative", so a rising visibility line reads as alarming for one beat.*
- **Blue appears twice, both deliberate** — the opponent segment of Head-to-Head (a competitor at 11% is not a *negative* result, so it gets a neutral-charged hue), and the LLM Analytics chart (a different data domain — server logs, not model responses — chromatically fenced off).
- **Everything else greyscale.** Colour in the content area *always* carries meaning.
- **Per-brand identity colours are a separate, orthogonal channel** — Specialized green, Giant blue, Yamaha pink — used as both the inline highlight in the answer body *and* the row background in the Details rail. **They never appear in charts, which is what stops the two systems colliding.**

The achievement is consistency across form factors: the same green means the same thing as a chip, a heatmap cell, a treemap tile, an underline under a phrase, and a ring around a favicon. **A user who learns the colour system once on Visibility can read the Sentiment paragraph without instruction.**

## 3.4 Text-vs-visual balance — the key section

Searchable is not a low-text product. It is a product with a strict theory about *which* text earns its place.

### Where it refuses prose

**Status is never a sentence.** ~15 rows in the mentions table each answer two yes/no questions via a coloured pill. There is no "This response mentioned your brand but did not cite your site." That copy would run ~2,000 characters per screen; the chips cost zero reading.

**Identity is never spelled out.** The highest-leverage device in the product:
- **Topic Rankings is the purest case** — columns `#1`–`#10`, every cell containing *only a brand favicon*, own brand ringed green. **You read your competitive position across ten ranks and a dozen topics without reading a single word.**
- Topic Position Rankings headers its model columns with *only* model favicons.
- The donut has no legend; favicons sit on the ring.
- Mentions rows compress brands and sources into overlapping favicon clusters with a `+9` overflow counter.

> **A logo is recognised faster than a word is read.** Anywhere identity is the payload, the logo *is* the content. Text is reserved for things with no visual form.

**Missing data is a dash.** `—`. Not "No data available", not an empty-state card. Absence gets one character.

### The flagship pattern — the colour-annotated narrative

A `76/100` ring gauge on the left; two short paragraphs of analyst prose on the right. **Every evaluative phrase inside that prose is coloured and underlined** — strengths green (`engineering, ride quality, and innovation`), weaknesses red (`aggressive premium pricing`, `customer service is inconsistent`) — with a legend `— Strength — Weakness`, a provenance line `Updated Jul 5, 2026`, `+10 Sources`, and a `ChatGPT ▾` model selector.

Why it works, precisely:

1. **Simultaneously scannable and readable.** Squint and it is a two-colour density chart — paragraph one green-dominant, paragraph two red-dominant, which *is* the 76/100 restated in a second modality. Read properly and you get specific, quotable reasons. **Two audiences, one component, no toggle.**
2. **It solves the fact that qualitative data has no natural geometry.** "How does the model perceive you" cannot become a bar chart without destroying the specificity that makes it valuable. The answer is to leave the sentence intact and *overlay* the encoding onto it. **The narrative is the visualization.**
3. **The extracted phrases are the same objects that appear elsewhere as rows.** The Claims table shows `21 claims about Specialized` — the same phrases with polarity chips, platform favicons and source domains. **One data structure, two presentations: prose for the executive, table for the analyst.** That is a structural decision, not styling.
4. **It is model-scoped and dated** — presented as an observation about one engine at one time, not as truth.

**Three other prose locations, all rationed:** the Head-to-Head interpretation paragraph (number → bar → interpretation → `Known for` chips, each step a different modality); the **Agent**, deliberately the most text-heavy surface, where **every load-bearing claim is bolded** so a skim of the bold alone carries the argument, followed immediately by tables, with process collapsed behind `Worked for 1m 49s`; and the **answer drawer**, where the raw answer must be shown verbatim because it *is* the evidence — made navigable rather than shorter via inline highlighting, a rail that doubles as the legend, a `Highlight` off-switch, and a header chip that pre-answers the question so a user who trusts it never reads the answer at all.

### The balance rule

> Use a **chip** when the answer is categorical. Use a **favicon** when the answer is an identity. Use a **number** when the answer is a magnitude. Use a **chart** when the answer is a relationship. Use **prose only when the answer is a judgement** — and when you do, **colour-code the judgement so the paragraph can also be read as a chart.**

## 3.5 Density strategy

**The inversion is the headline.** Two opposite regimes, switched hard.

**Onboarding is near-empty** — a 1600px viewport holding a heading, one sub-line, one input, one button and one text link; ~7% vertical occupancy; no sidebar, no logo, no step counter, no help panel. Two supporting details: **the `Continue` button is the progress indicator** (grey/disabled vs solid/active — validity communicated by the affordance, not an error message); and **work is pre-done, not requested** (eight auto-detected competitor chips, brand name derived from the URL) — *whitespace is affordable precisely because the system already did the typing.*

**Working dashboards are maximally dense** — four panels, a seven-tab strip, a nine-control filter bar, an eleven-item sidebar and a ten-row sortable table, simultaneously.

> **The contract: maximum focus while the user is deciding, maximum information once the user is working.** Density is matched to whether the user currently knows what they want.

**Drawers over navigation.** Detail never costs a page change — overlay, parent dimmed behind, internal breadcrumb, `← Back`. The information-design payoff is the point: **because return is free and context is never lost, top-level views can afford to be summaries.** They don't need to pre-empt the follow-up question, only make it clickable. *Much of Searchable's surface-level restraint is bought by the drawer.*

**How dense tables stay scannable** — chips carry categorical columns so the eye filters on hue before parsing · favicons replace names · overflow collapses to `+9` rather than truncating · rows group hierarchically (parent prompt, per-model children) · relative timestamps (`16 hr. ago`) · hairline separators, **no vertical ruling at all** — alignment does the column work.

**Cell-level colour turns tables into charts.** Position Distribution, prompt-detail and Topic Rankings are technically tables, but every numeric cell is background-tinted by magnitude. **This is the cheapest available upgrade from "table" to "visualization" — no new component, no chart library, just a background-colour scale on an existing grid.**

## 3.6 Concrete lessons for ClerAEO

Items 1–4 have the highest impact-to-cost.

**1. Adopt the colour-annotated narrative for every qualitative output.** Have the model emit **structured claims** (`{phrase, polarity, source, model}`), render the paragraph with each phrase inline-underlined green/red plus a two-item legend, and expose the same claim records as a filterable table on drill-down. You get an executive-readable narrative and an analyst-readable dataset from one extraction. **This is how you become "more infographic, less content" without deleting the content.**

**2. Replace every name-bearing identity column with a favicon.** Drop text labels in competitor tables, rank grids and chart legends; render favicons at 16–20px with the own brand ringed. Kill donut legends and put favicons on the ring. Collapse multi-entity cells to favicon stacks with `+N`. **Removes more on-screen text than any other single change and increases scan speed rather than trading it away.**

**3. Enforce a `<MetricPanel>` template on every panel** — icon, title, definitional subtitle, hero number *outside* the plot, signed+coloured delta (`–` when zero), chart, footer sample size. **Building this once and using it twenty times is most of what "looks like an enterprise product" actually means.**

**4. Background-tint your numeric grids instead of building chart components.** One `cellTint(value, scale)` helper on every entity × dimension table. Sequential green for unipolar, diverging red↔green where there's a meaningful midpoint, and **always ship the ramp legend with an explicit direction note when the scale is inverted** ("Lower position is better"). A CSS change that turns tables into visualizations.

**5. Convert categorical columns to chips — and add a genuine middle state.** `Leading` / `Competitive` / `Behind`, not binary. **A two-colour system codes every non-win as failure and users stop trusting it; the amber tier is what makes the green mean something.**

**6. Move all detail into drawers and stop navigating.** Overlay, dimmed parent, breadcrumb, `← Back`, deep-linkable URL. **ClerAEO cannot get to "less content" on the dashboard unless there is a cheap place to put the content that was removed.**

**7. Ship the answer drawer with inline brand highlighting and a rail that acts as its legend** — stable per-brand identity colours, a `Highlight` toggle, and the verdict chip in the header. Keep identity colours strictly separate from semantic red/green.

**8. Vary chart form by question type.** Worth stealing specifically: the **funnel** (taper makes a starved stage self-evident), the **treemap** with size = volume and colour = performance, the **choropleth with a metric selector**. Where a metric is legitimately both composition and trend, ship the header toggle rather than choosing for the user.

**9. Definition in the card subtitle, sample size in the card footer.** Two lines of grey micro-copy replaces a glossary, a tooltip system and most "how is this calculated?" tickets, at ~24px per card. **The highest-value text in the entire product.**

**10. Invert density between onboarding and dashboard, and pre-fill everything.** *The whitespace is not a style choice — it is affordable because the system did the work first.*

**11. Give agent output a report format, not a chat format.** Bold every load-bearing claim so a skim of the bold carries the argument; follow prose immediately with a real table; collapse tool-use behind a runtime chip. **A wall of unbolded model output is exactly the "too much content" failure you're trying to escape — bolding is the cheapest fix available.**

**12. Two things to do *better* than Searchable.** (a) **Do not use your brand accent as your negative colour** — their terracotta is both the visibility chart fill and the `✗ No` chip, forcing a re-parse on a rising trend. (b) **Add non-colour redundancy to heatmaps** — theirs encode magnitude *only* in hue on a red↔green ramp, the worst case for deuteranopia. The numbers save it; a saturation or weight step would make the colour field itself readable to everyone.

## 3.7 Inferred data model

> ### ⚠️ ENTIRELY INFERRED
> **No network traffic, no API responses, no schema were observable.** Every entity, field and relationship below is reverse-engineered from rendered labels, table columns, chip vocabulary and URL parameters. Field names are *descriptive*, not actual. **Treat as a hypothesis to design against, not a specification.**

**Entities and UI-visible fields:** Workspace (name, projects, pitches) · Project (brand name, domain, favicon, cohort) · Pitch (name, expiry, refresh allowance, convertible) · Brand (name, domain, favicon, is_own, visibility, SOV, sentiment, avg position, identity colour) · Prompt (text, date_added, topic, branded flag, volume band, location, status) · Topic (name, prompt count, visibility, rank per model, competitive badge) · Response (body markdown, model, country, created_at, mentioned, cited, position) · Model/Platform (name, favicon, tier BASE/add-on) · Mention (response, brand, position, char offsets) · Citation (response, source_url, used %, growth) · SourceDomain (domain, favicon, source_type, trend) · SourceURL (url, title, content_type, used %, growth, scraped body) · ContentType (name, category Content/Social/Owned/Earned) · Claim (text, supporting sentence, polarity, platform, source_domain) · SentimentSnapshot (score /100, pos/neu/neg split, strengths[], weaknesses[], model, updated_at) · Product (name, image, rating, reviews, occurrences, vendor, category) · Vendor · FanoutQuery (parent prompt, text, count, avg per execution, is_shopping) · Location (country, visibility, sentiment, SOV) · AgentAnalysis (title, prompt, report, tables, tools_used, duration, shareable) · CrawlerEvent (referrer, page, citations, bot type, date).

**Statuses observed:** Prompt `Active`/`Proposed`/`Archived` · Response `Mentioned`/`Cited`/`Mentioned, Not Cited`/`Cited, Not Mentioned`/`Not Mentioned` · Sentiment `Positive`/`Neutral`/`Negative` · Topic `Leading`/`Competitive` · Funnel `Learn (TOFU)`/`Consider (MOFU)`/`Purchase (BOFU)` each `Critical`/`Developing` · Source `Editorial`/`Owned`/`Earned`/`Social` · Brand reach `Global`/`Primary+international`/`Nationwide`/`Regional`/`Local`.

```mermaid
erDiagram
    WORKSPACE ||--o{ PROJECT : contains
    WORKSPACE ||--o{ PITCH : contains
    PITCH ||--o| PROJECT : converts_to
    PROJECT ||--|| BRAND : tracks_own
    PROJECT ||--o{ BRAND : tracks_competitor
    PROJECT ||--o{ PROMPT : configures
    PROJECT ||--o{ TOPIC : owns
    PROJECT ||--o{ AGENT_ANALYSIS : has
    PROJECT ||--o{ CRAWLER_EVENT : records
    TOPIC ||--o{ PROMPT : groups
    PROMPT ||--o{ RESPONSE : produces
    PROMPT ||--o{ FANOUT_QUERY : expands_into
    PROMPT }o--|| LOCATION : scoped_to
    MODEL ||--o{ RESPONSE : generates
    RESPONSE ||--o{ MENTION : contains
    RESPONSE ||--o{ CITATION : contains
    BRAND ||--o{ MENTION : referenced_by
    SOURCE_URL ||--o{ CITATION : cited_as
    SOURCE_DOMAIN ||--o{ SOURCE_URL : hosts
    CONTENT_TYPE ||--o{ SOURCE_URL : classifies
    BRAND ||--o{ CLAIM : asserted_about
    SOURCE_DOMAIN ||--o{ CLAIM : evidences
    MODEL ||--o{ CLAIM : stated_by
    BRAND ||--o{ SENTIMENT_SNAPSHOT : scored_by
    SENTIMENT_SNAPSHOT ||--o{ CLAIM : summarizes
    BRAND ||--o{ PRODUCT : sells
    PRODUCT_CATEGORY ||--o{ PRODUCT : groups
    VENDOR ||--o{ PRODUCT : retails
```

**Notes on the inference.** `Mention` and `Citation` are **separate join entities, not one flag** — the `Mentioned, Not Cited` and `Cited, Not Mentioned` filter options prove they are independently resolvable. `Claim` is a **first-class record**, not derived text — it carries its own polarity, platform and source columns and is independently filterable, so the highlighted phrases in the narrative are almost certainly rendered *from* claim rows. `SentimentSnapshot` is **scoped per model** (the `ChatGPT ▾` selector). `FanoutQuery` has a **shopping variant** (two separate rail sections). `Pitch` and `Project` are near-identical structurally — most likely one table with a status column. `CrawlerEvent` is a **different pipeline entirely** (own route, own tabs, own blue palette), joined only at project level.

## 3.8 Confirmed vs Inferred (Visual)

**Confirmed.** All 13 chart forms. Every hero value quoted. Funnel values with `Critical`/`Developing`. Head-to-Head 25% vs 11% with `Known for` columns. Sentiment decomposition 53/45/2. The colour-annotated narrative with its legend, date, `+10 Sources` and model selector. Source Sentiment KPI tiles and 21 claims. Topic Rankings using favicons only with the own brand ringed. The treemap's stated double encoding. The `Lower position is better` legend. Chart-type toggles. Panel template and footer stat lines. Onboarding density and disabled-until-valid `Continue`.

**Inferred.** The entire data model in §3.7. That Claim records source the narrative phrases (identical phrase text across two surfaces, linkage never demonstrated). That Pitch and Project share a table. That Mention stores character offsets (inferred solely from precise inline highlighting). That per-brand identity colours are persisted rather than computed. What the `Volume` micro-glyph's underlying scale is. **The *rationale* for every design decision in §3.1–3.5 — the patterns are observed, the reasons are this analyst's interpretation, not stated by Searchable.** The accessibility characterisation in §3.6 item 12 — no contrast audit or colour-vision simulation was run.

---
---

# PART 4 — Key Takeaways: Borrow vs Skip

## 4.1 What Searchable actually is

See the Executive Summary. In short: **the agency is the customer, the brand is the seat.** Their moat is corpus scale + run cadence, the self-refilling proposed-prompt backlog, and agency lock-in. **They out-scale ClerAEO and always will; they cannot out-focus it.**

## 4.2 Deliberately SKIP

| Feature / Area | Why they have it | Why ClerAEO skips | Revisit when |
|---|---|---|---|
| **LLM Analytics / traffic ingestion** (8 sub-tabs, 60.8K citations) | Closes visibility → clicks; justifies $999 to a CMO wanting attribution | Needs a JS tag or server-log pipeline, a Setup flow, an ingest store, a retention story. It is a *second product*. **Still badged Beta at their scale — even they haven't finished it** | ≥50 paying customers ask unprompted. Then GA4/GSC-referrer read-only first, never log ingestion |
| **Shopping** (products, ratings, vendor share) | Ecommerce is where AI answers already convert | Needs a catalogue crawler, image pipeline, rating normalisation, category taxonomy. Vertical-specific — worthless to non-ecom customers. **Highest build cost per addressable customer in the product** | ClerAEO deliberately picks ecommerce as ICP |
| **Agency Pitches mode** | Turns the product into an agency's sales weapon | Brilliant mechanic, but presumes multi-client workspaces, in-workspace entitlement tiering, expiry jobs, conversion billing. A data-model decision, not a feature | After the single-brand product retains. **But do not architect it out — see 4.7** |
| **Site Health / Issues / Content / Opportunities** | Bundles technical SEO so Searchable replaces a tool in the stack | This is a crawler product. Competing with Screaming Frog/Ahrefs in 6 weeks is a losing fight and dilutes AEO positioning into "another SEO tool." **Telling detail: the founder never opened any of these on camera** | Never as a build. Integrate/import if demanded |
| **Huge corpora + daily runs** (756 / 82 / daily) | Enterprise buyers equate volume with rigour; justifies the prompt ladder | Linear inference cost, no cached reuse. **Weekly runs on 40–60 well-chosen prompts produce the same insight at ~1/20th the cost** | Unit economics proven. Then sell *cadence* as the upgrade, as they sell volume |
| **Multi-model add-on tiers** (3 base + 6 add-ons) | Lets them price-discriminate on model coverage | Entitlement plumbing, per-model billing, a pricing page nobody understands. **Ship 3 models flat and included** — simpler sell, and a differentiator against their upsell | A specific model is repeatedly demanded by one segment |
| **White-label reports** | Agency requirement from $400 up | Theming, logo upload, PDF rendering, custom domains. Zero value to a direct brand customer | First agency deal contingent on it. Charge for it |
| **MCP + public API** | Cheap for them; signals "platform"; on *all* tiers | Not free for you: versioning, auth, rate limits, docs, permanent support surface. **Skipping costs zero deals pre-launch** | First integration-blocked deal. MCP is a weekend later; the API contract is the expensive part |
| **Query Fanout as a top-level tab** | Advanced practitioners want the sub-queries | The concept matters; the dedicated tab doesn't. **Fold fanout into the response drawer** (as they also do) | It becomes a demand generator itself |
| **Location tab / choropleth** | Enterprise brands are multi-country; geo is their "free" differentiator | A real build for a V1 customer tracking one market. **Ship a country selector, not a map** | Multi-market customers exist. Then a tinted country *table* before a map |
| **Knowledge Base / Cohort / Learn** | Scale-stage support deflection | Docs page + Intercom. Not product | Support volume warrants it |

## 4.3 BORROW — ranked by impact-to-cost

| # | Borrow | Why it works | Cost | Impact | V1? |
|---|---|---|---|---|---|
| **1** | **Paywall-after-value onboarding** — 6 steps, ~95s, ending "Running your first report" with the user's own logo, *then* the plan screen | The highest-leverage thing in the entire product. For a pre-launch product with zero brand trust, this is the difference between a trial start and a bounce | **LOW** (sequencing + a scan animation, not new data) | **Highest** | **YES — week 1** |
| **2** | **Auto-detect + recognise-don't-recall** — `Tab`-to-accept brand name; 8 suggested competitor favicon chips; A–E lettered cards | Removes every free-text field except the URL. Turns a 5-minute form into 95 seconds. The chips also do covert marketing: *"we already know your market"* | **LOW–MED** (one enrichment call you need anyway) | **Very high** | **YES** |
| **3** | **Colour-annotated narrative** + backing Claims table | Prose that reads as a chart: skim the colours in 2s, read only if you care. Makes an LLM summary feel like evidence rather than filler, because the table underneath is the receipts | **LOW** (span-tagging in the generation prompt) | **Very high** — the founder's stated goal, delivered cheaply | **YES** |
| **4** | **Heatmap-tint existing tables** | The cheapest visual win available. **No new chart component** — a background-colour function on `<td>`. Searchable used this twice rather than building two more chart types | **LOW** (one `cellTint()` helper) | **High** | **YES — do first** |
| **5** | **One hero metric per panel**, number outside the chart | Fixes "too much content" structurally: every panel answers one question before you look at anything | **LOW** | **High** | **YES** |
| **6** | **Favicons as identity anchors** | Kills the label-width problem that forces text-heavy tables; makes competitor sets recognisable at a glance | **LOW** | **High** | **YES** |
| **7** | **Chips + three-tier status vocabulary** | Replaces sentences with glyphs. **Binary win/lose reads as an accusation; three tiers reads as a diagnosis** and keeps users engaged rather than defensive | **LOW** | **High** | **YES** |
| **8** | **Response drawer with inline brand highlighting** | The **proof surface**. Every metric is contestable until the user sees the literal sentence where they were or weren't mentioned. Also the most screenshot-able screen — it sells the product for you | **MED** (entity matching + drawer) | **Very high** | **YES** |
| **9** | **Drawers over navigation** | Preserves context and halves your routing and empty-state work | **LOW** if decided now, **HIGH** if retrofitted | **Med–high** | **YES — architectural, week 1** |
| **10** | **Proposed-prompt backlog as upgrade lever** — Selected/Deselected/Discard, nothing thrown away | The most commercially clever mechanic in the product. Every generation run *increases* the visible value of upgrading, with zero marketing spend. Costs a status enum and a counter | **LOW** | **High** — direct revenue mechanic | **YES** |
| **11** | **Metering on tracked prompts** | The right meter: scales with cost, legible to buyers, enforceable. Copy the *meter*, not the numbers | **LOW** | **High** | **YES** |
| **12** | **Structured analyst report as AI output** | A chat blob reads as ChatGPT with extra steps; a priority table reads as a deliverable an agency can forward to a client. The visible work-log justifies latency instead of apologising for it | **MED** | **Med–high** | **Only if an AI surface is already in scope** — do not add one for this |
| **13** | **Card subtitle = definition, footer = sample size** | Two lines of static copy eliminating most "what does this mean / is this real?" tickets | **LOW** | **Medium** | **YES** |
| **14** | **`Dashboard \| Agent` mode toggle shape + `⌘K`** | Reserves a co-equal slot for a second mode without a nav rewrite later. Borrow the *shape*; leave the slot empty until there's a mode for it | **LOW** | **Medium** | Shape yes, second mode no |
| **15** | **GSC integration enriching topic suggestions** | Turns cold generation into "topics you already rank for" — a strong quality jump for a read-only OAuth scope | **MED** | **Medium** | **V1.1** |

**Ship-first cluster if the 6–8 weeks compress:** #1, #2, #4, #5, #7, #10 — the onboarding, the visual system, and the revenue lever. **Five of the six are LOW cost.**

## 4.4 The visual playbook for ClerAEO

| Data is… | Encoding | Never |
|---|---|---|
| **Categorical / status** | **Chip or badge** | A sentence saying the same thing |
| **Identity** | **Favicon** (text only if ambiguous) | A text-only table column |
| **Magnitude** | **A number**, large, outside the chart, with a coloured delta | Burying it in a chart read off an axis |
| **Relationship** | **A chart**, fit to purpose | Reusing one chart type for everything |
| **Judgement** | **Prose — and colour-code it** | Uncoloured paragraphs. *Prose with no colour is the "too much content" problem* |

**Flagship — the colour-annotated narrative.** One paragraph of analyst prose per major surface, strengths span-highlighted green and weaknesses red, above a filterable table of the underlying claims. **Same records, two presentations.** The paragraph is for the 5-second skim; the table is for the person who doesn't believe you. **This is the single pattern that most delivers "more infographic, less content" — because it makes the content itself scannable rather than deleting it.**

**Cheapest win — tint the tables you already have.** One `cellTint(value, scale)` helper applied to every numeric grid. Zero new chart libraries, zero new components; the table converts from read-mode to scan-mode instantly. **Do this in week one; it improves every screen you ship afterwards.**

**Build 4 chart types in V1, not 13** — gradient area (trend), donut (share of voice), tinted heatmap table (distribution/rankings), horizontal stacked bar (head-to-head). Skip treemap, funnel, gauge and choropleth until a screen genuinely needs one — and when it does, **prefer a tinted table first**.

**Standing rules.** One hero metric per panel (two candidates = two panels) · colour is semantic, never decorative, and never by series index · card subtitle = definition, footer = sample size (**non-negotiable — it's what makes a small player's numbers credible**) · three tiers, not two · detail opens in a drawer · density inversion.

## 4.5 Onboarding playbook

| Step | Copy the mechanic | Why |
|---|---|---|
| 1 **Website URL** | One input. Subtitle states the payoff | One field; the payoff is stated before any effort is asked |
| 2 **Brand name** | **Ghost suggestion from the URL, `Tab` to accept**, green confirmation chip; collapsed "other names/spellings" | The first thing the user sees is the product having already done work. Aliases hidden from the 95% who don't need them |
| 3 **Brand details** | **A–E lettered cards** + country/language with flag icons | Lettered cards give a keyboard affordance and make an abstract question concrete; flags carry meaning so labels stay short |
| 4 **Scanning** | Animated loader with a distinctive visual | Manufactured anticipation. **The wait *is* the value demonstration — never make this instant even if it could be** |
| 5 **Competitors** | **8 suggested favicon chips**, click to fill. **3 required, 2 optional** | Recognise-don't-recall; proves market understanding. The 3-required floor guarantees a non-empty comparison on first load — **an empty dashboard on day one kills the trial** |
| 6 **Running your first report** | Card with **the user's own logo**, engines named, single `Go to dashboard` | The emotional peak: their brand, their logo, work already in progress |
| 7 **Choose your plan** | **Only now.** 14-day trial, middle tier `Popular`, yearly −20% | The ask lands after the value is visible |

**Rules for every step.** One question per screen · centred column, huge margins, no app chrome · `Continue` full-width dark, `Back` plain text, identical placement so the eye never searches · **disabled-until-valid `Continue` is the only progress feedback you need** — no inline errors, no red borders, which removes an entire class of error-state design work from V1; ship this deliberately, not as a shortcut · thin top progress line, **no step counter** ("Step 3 of 6" makes 6 feel long; a mostly-full line feels nearly done) · **target ≤ 2 minutes**.

## 4.6 Positioning & packaging signals

| Signal | Reading |
|---|---|
| Metered on **tracked prompts**, not seats — **unlimited users every tier** | The category has settled on prompts as the unit of value. **Seat pricing is dead here.** Unlimited users drives internal adoption |
| **Projects 1 → 10 → unlimited** | The real ladder. Pro → Scale is *not* more analysis, it's more clients. **They are priced for agencies; $125/mo entry prices out the individual brand marketer entirely** |
| **Countries unlimited on every tier** | Geo is cheap for them, used as a generosity signal. **Don't try to monetise geography** |
| **MCP + API on all tiers, even Pro** | Integrations are table-stakes signalling, not a revenue line. Skipping them costs no deals — **but shipping them wins none either** |
| **White-label from $400** | The agency tell. Their $400 tier is where the money is |
| **14-day trial after value shown**, no card before the report starts | They're confident the first report converts. **So should ClerAEO be — and if it doesn't, that's the product problem to fix, not the funnel** |
| **LLM Analytics still Beta at their scale** | Attribution is unsolved *for everyone*. Not a place a small team should sprint |

**Where ClerAEO wedges:**

1. **Price below the agency floor.** Their entry is $125/mo for one project. A large band of single-brand marketers and solo consultants sits entirely unserved beneath. **A $29–49 tier at 40–60 weekly-run prompts is a market Searchable structurally cannot serve** — dropping their floor would cannibalise the $400 tier the business runs on. *This is the clearest wedge and it is a pricing decision, not a build.*
2. **Weekly, not daily.** Their daily 756-prompt corpus is an operator's tool. A brand marketer checking weekly gets identical decisions at a fraction of the cost. **Sell cadence as the upgrade path — it maps directly to your own COGS.**
3. **Answer-first, not dashboard-first.** They have 7 tabs plus 5 unopened surfaces; the founder demoed a fraction. A product whose landing view is **"here's what changed and what to do about it"** — one colour-annotated narrative and three numbers — beats a 7-tab console for anyone not full-time in the tool. *This is the "infographic not content" instinct, and it doubles as positioning.*
4. **Sources depth over breadth.** Their founder called sources the most important part of the tool. A focused product can go *deeper* (which page, which claim, what to change) rather than wider.
5. **Speed of setup as a marketing claim.** 95 seconds to a running report is a benchmark you can beat and then advertise — measurable, demoable, and clearly something their team optimised for.

**Where not to wedge:** prompt volume, model count, or surface-area breadth. Each is a spend contest against a funded incumbent.

## 4.7 What NOT to build

| Trap | Why it's seductive | Why it kills a small team |
|---|---|---|
| **Matching the 7-tab structure** | Looks like the category standard; each tab seems small | Seven tabs = seven empty states, loading states, mobile layouts, definition sets, surfaces to keep correct forever. **Ship 3 surfaces done properly.** Their tab count reflects years of accretion — copying the end state of an accreted product is copying someone else's technical debt |
| **A chat/agent mode "because everyone has one"** | Cheap to stand up, demos beautifully | **A bad agent is worse than none — it makes every other number look untrustworthy.** Theirs works because it returns structured reports over a large proprietary dataset. On thin V1 data it produces confident, wrong, unfalsifiable prose. Ship a single well-crafted narrative instead: **80% of the perceived intelligence at 5% of the risk** |
| **Building all 13 chart types** | The variety is what makes their product feel expensive | Their variety is *earned by data variety*. Charts without differentiated data read as decoration and each is a maintenance burden across themes and breakpoints. **4 charts + tinted tables** |
| **A big corpus to look credible** | "756 prompts" sounds authoritative next to "50" | Linear cost, and 90% produce no distinct decision. **Compete on prompt *quality* and make the selection visible** — "40 prompts that matter, chosen from 400" is a stronger story at 1/20th the cost |
| **Multi-tenant / agency workspaces on day one** | Agencies are the obvious buyer; the pitch mechanic is clever | Multi-tenancy is a permissions commitment that slows *every* subsequent feature. **But do not architect it out: put a nullable `workspace_id` on core tables from day one.** An hour now versus a quarter later |
| **Server-log / JS-tag ingestion** | Attribution is the holy grail | An ingest pipeline, retention policy, a Setup flow customers must complete, support for every CMS. **It's Beta for them. It is a second company** |
| **Anything under On Page** | Bundling wins deals | Competing with mature crawlers on their home turf while diluting AEO positioning |
| **A settings/admin surface ahead of demand** | Feels like table stakes | **Not one settings screen appeared in 17 minutes of demo.** Ship: change brand, change competitors, billing link. Nothing else |
| **Perfecting the dashboard before the onboarding** | The dashboard is what you're proud of | **Nobody sees the dashboard if onboarding leaks.** Their 95-second flow with the paywall at the end is the highest-ROI artefact in this teardown — build it first, week one |

## 4.8 Open questions

| # | Question | Why it matters | How to resolve |
|---|---|---|---|
| 1 | **Is the first report actually complete at "Go to dashboard", or is the dashboard thin on arrival?** | The entire paywall-after-value recommendation rests on the first view being non-empty. **If theirs is thin, they're relying on the *promise* of value and ClerAEO could beat them by making the first view real** | Trial signup end to end; screenshot at T+0, T+5min, T+1h |
| 2 | **What's inside Content, Opportunities (36), Site Health, Issues, Knowledge Base?** | Never opened. If Opportunities is the real action layer making analytics decision-ready, the "answer-first" wedge is weaker than it looks — and it may be the most important thing to borrow, not skip | Trial account; open all five |
| 3 | **How is the Brand Perception narrative generated — LLM over the Claims table, or templated from structured sentiment?** | Determines whether the flagship pattern costs a day or a sprint, and whether it's reliable enough for the default view | Regenerate for two brands and diff the structure; templated output reuses scaffolding |
| 4 | **Actual cost per tracked prompt-run** | The "weekly not daily" wedge and the sub-$50 tier both depend on ClerAEO's COGS being genuinely low | Model 3 models × 50 prompts × weekly against their implied margin |
| 5 | **What does the Pro tier look like at 100 prompts?** | **Every visual pattern borrowed here was designed for 756-prompt density.** Heatmaps, treemaps and rankings may degrade badly at V1 volumes, which would change the chart selection | Sign up at Pro. If unavailable, **mock every borrowed component at 40-prompt density before committing** |
| 6 | **How do pitch limits enforce?** | If pitches are a lightweight time-boxed *view* rather than full multi-tenancy, the agency motion is far cheaper to copy — moving it from Skip to a V1.1 Borrow | Agency-tier account only |
| 7 | **Agency vs direct-brand revenue split** | The core positioning bet assumes agency-heavy. If they're direct-heavy, the sub-$50 wedge is more contested | Case studies, logos, CS hires on LinkedIn, G2 reviewer titles |
| 8 | **Hard cap or soft cap on tracked prompts?** | Determines whether ClerAEO's meter is a gate or a nudge, and how hard the backlog lever can be pushed before it reads as hostile | Trial account; exceed the cap deliberately |
| 9 | **Retention — do users open this in month 3?** | AI-visibility tools risk "check once, panic, never return". If their retention depends on agency reporting cadence rather than genuine pull, the direct-brand wedge has a ceiling nobody has proven through | Not resolvable externally — but **instrument ClerAEO's week-4 and week-12 return rate before shipping anything else** |

---
---

# Appendix A — Evidence & Coverage

**Assets produced**
- `./frame_log.md` — indexed evidence record with routes, on-screen copy and per-surface observations
- `./screenshots/` — 47 curated frames: `onb_01`–`onb_12` (onboarding), `app_01`–`app_35` (product)
- `./video/` — reserved for the source recordings

**Pipeline:** 591 frames extracted (main @ 0.5 fps, onboarding @ 1 fps, scaled to 1600px) → deduplicated with webcam-bubble and caption regions masked → 96 distinct screens → contact-sheet triage → 47 named, curated screenshots.

**Coverage vs the Peec AI teardown**

| Dimension | Peec (live app) | Searchable (video only) |
|---|---|---|
| Screens / IA | ✅ Full | ✅ Full for demoed surfaces; **5 sidebar destinations never opened** |
| Routes | ✅ Full | ✅ Good — address bar was visible throughout |
| Workflows | ✅ Full | ✅ Strong — a tour demonstrates flows directly |
| Onboarding | ⚠️ Partial | ✅ **Better than Peec** — captured end to end with timings |
| Pricing / packaging | ✅ | ✅ Full tier table confirmed |
| Visual / chart analysis | ❌ Not analysed | ✅ **Net-new — 13 chart forms, colour system, density strategy** |
| Feature validation states | ✅ Observed | ❌ Nothing failed on camera |
| Settings / admin | ⚠️ Partial | ❌ No settings screen appeared at all |
| API surface | ✅ Endpoints observed | ❌ **None — no network visibility** |
| Data model | ✅ Endpoint-informed | ⚠️ UI-inferred only |
| Responsive / mobile | ⚠️ | ❌ Never shown |

**What would most improve this study:** a Pro-tier trial account — it would resolve open questions 1, 2, 5 and 8, which between them govern the two highest-ranked borrow recommendations.

---

*Read-only competitive study. Advisory only — nothing here edits the locked V1 tracker or DECISION_LOG. Boundary consistent with the existing study file: methods, patterns and pricing are learned; **no verbatim code, copy, or design is lifted.** ClerAEO should build an original UI informed by these patterns, not a visual clone.*
