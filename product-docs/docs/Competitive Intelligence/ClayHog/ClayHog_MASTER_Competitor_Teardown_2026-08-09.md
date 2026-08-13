# ClayHog — Competitor Teardown & Rebuild Plan

*Compiled 2026-08-09. Format matches the Peec AI teardown.*

## 0. Scope, Method & Caveats

**Four sources, cross-checked against each other:**

| # | Source | What it contributed |
|---|---|---|
| A | Public-site study (8 pages: home, pricing, features, changelog, about, agencies, free tool, blog) | Positioning, marketing claims, company history |
| B | In-app functional teardown (browser agent, logged-in trial, brand Pilgrim) | Routes, API surface, credit costs, data model, competitor-detection quality |
| C | In-app UI/UX teardown (browser agent, measured via `getComputedStyle`) | Design tokens, layout, components, copy — truncated at §5 |
| D | **19 founder screenshots** (dashboard, prompts, Scouts, pricing modal ×3, free GEO audit ×9) | Resolved every contradiction between A and B/C; full pricing structure; complete free-tool anatomy |

**Method rules:** CONFIRMED = seen in B/C/D. ASSUMED = inferred. Where sources conflict, **in-app (B/C/D) beats marketing (A)** — in-app is what customers experience. Trial caveats: ChatGPT-only engine access ("full GPT web search and citations… first day only"), Agent/Keyword Research/Domain Overview/add-brand paywalled, article generation paywalled (outline is free).

**Account:** trial, workspace "Discover", seeded demo brand **Pilgrim** ("Piligrim" in their data — their typo), `discoverpilgrim.com`, Indian D2C beauty. Credits: 342/500 display (30:1 internal ratio). Zero credits spent by our agents.

---

## Executive Summary

1. **They have no measurement loop. CONFIRMED.** Track → analyse → recommend → create → publish (Storyblok), then nothing. DOM scan for before/after/impact/attribution/uplift = 0 hits. Only passive period-vs-previous drift (`visibility_delta`). Our see→recommend→ship→measure loop remains a category of one. **This is the finding that matters most and it survived every stress test.**
2. **The "Claude at €299" wedge is DEAD. CONFIRMED by screenshots D12–14.** In-app pricing is ONE plan with a credit slider — €29/10k, €129/45k, €299/100k — with the **same 5 model icons (incl. Anthropic) at every point**. The public 3-tier page (Claude gated to Business €299) is stale marketing. Never use the Claude-price claim.
3. **The real pricing wedge is credit anxiety.** €29 ≈ 33 active prompts; a response costs 73 credits; competitor-suggestion run 62; outline 7. No user-facing cost table exists — costs are only visible via API. Tracking **pauses at zero credits**. Flat, predictable, never-pausing pricing is our counter.
4. **Region is structurally US-first. CONFIRMED.** The `brand` object has **no market/locale field**; every seeded prompt is `region:"us"` (all 🇺🇸 flags in D16–19) even though the prompts literally say "in India". India is selectable per-prompt but nothing guides you there.
5. **Competitor auto-detection ~40% precise for India.** Missed Mamaearth (#1 rival), Plum, WOW, Foxtale; listed **ingredients as brands** (Niacinamide→theordinary.com, Vitamin C→cerave.com, Redensyl, AnaGain) — visible as chart bars on the dashboard (D10). This pollutes their own Share-of-Voice math.
6. **Their free GEO audit is materially deeper than our /free-scan** (D1–9): 9 sections, letter grade, per-engine readiness scores, site-type-aware schema recommendations (detected Shopify → prescribed Product/Offer/AggregateRating), severity-tagged issues, and a **passage-level scorer** with 6 sub-metrics. This is where they outplay us most visibly at top-of-funnel.
7. **Metric-first UI, not verdict-first. CONFIRMED (C + D10).** Dashboard opens with the word "Dashboard" and a 51% ring gauge; no sentence saying what's true. Our principle #1 stays ours. The one verdict-first screen is the response detail ("Piligrim is not mentioned / not cited" + a blunt, excellent thin-data callout).
8. **Thin-data honesty is genuinely good** — honest 0%, "N/A" not fake zeros, names the winners, motivating copy ("Build the content that puts you in the room"). But the CTA is prose, not a button — the improvement is obvious when we adopt it.
9. **Agent is chat + scheduler + custom agents (MIXED/ASSUMED)** — real chat UI behind the paywall ("All chats are visible to all users. Private chats coming soon."), usage scales with the slider (Included → 4.5× → 10×, D12–14). Reasoning depth unverifiable on trial.
10. **Citations are page-level with prompt+engine traceability. CONFIRMED.** URL, title, snippet, date, is_ad/is_chatgpt_ad flags. Peec's claimed source-attribution edge is closed. But noise: investor-deck PDFs surfaced as citations.
11. **Agency €599 is their real second tier** (D12): 250k credits, client workspace separation, custom report branding, unlimited Keyword Research + Domain Overview, and **Prospect Pens — "run custom audits for prospects before they sign"** — a genuinely clever agency-acquisition feature.
12. **Visible rot everywhere:** Domain Rank "—" on every row (D10), Trend "—", empty Citation Trends chart, brand misspelt "Piligrim", Riyad-Bank placeholder in Brandbook, Shopping empty, crawler logs marketed but with no ingestion path, /settings/integrations 404s, Reports/Alerts "coming soon". Seven months in, breadth has outrun depth.
13. **ICP verdict: mediocre for our customer.** A US-default, credit-metered, content-mill-shaped tool that mislabels the Indian competitive set. Good bones, wrong instincts for a non-US D2C founder-operator.
14. **Where they beat us today:** free-tool depth (§4.8), gap→create workflow bridge, methodology tooltips on every metric, MCP server, Reddit/YouTube citation isolation, unlimited seats, self-serve trial. All addressable; none moat-grade.
15. **Where we beat them structurally:** attribution loop, market-aware onboarding (if we ship it), deterministic per-LLM recommendations, honest metering, dark-first verdict-first design, flat pricing.

---

# PART 1 — UI & Navigation / Page-Map

## 1.1 Page / route table

| Route | Purpose | Contents / state observed |
|---|---|---|
| `/brand/{id}/dashboard` | Overview | H1+subtitle, filter row (Last 14 days / All models / All-SERP), "Report based on 10 responses", 3-card metric row (Visibility ring 51% · Sentiment 73/100 + sparkline + pos/neu/neg counts · Mentioned 60% / Cited 30% / SoV 36% meter bars), Brand Visibility Over Time (bar/line/calendar toggle, Top-10 legend w/ per-brand % + avg position + mentions), Top Cited Domains table (nykaa 50/31%, reddit 34/21%, pubmed 22/14%, own 17/11%, healthline, beminimalist, firstcry; **DR column all "—"**), Your Domain Coverage donut (7%, 17/241) + Top Cited URLs list, Brand Positioning Quadrant, Competitor Visibility Heatmap |
| `/brand/{id}/agent` | AI agent | Paywalled: real chat UI (New session / Agent Ideas / Scheduled / My Agents) behind blur(3px)+0.7 opacity scrim, feature-gate card w/ 5 mascot avatars + 6-point checklist + black "Upgrade to Unlock" |
| `/brand/{id}/watches` | Scouts | Scout cards: name + green dot + chips (Daily · 10 Prompts · 10 Responses · date) + toggle; mini-metrics Visibility 51% / Sentiment 73 / Models: ChatGPT / Next Run Aug 10 2026 |
| `/brand/{id}/prompts` | Prompt list | Type strip (4 organic • 3 Brand • 3 competitor), orange Add Prompt, search + 4 filters, table: Visibility ring / Region flag (**all 🇺🇸**) / Prompt / Type pill / Resp. / Sentiment bar / Brands favicons / Scout / Actions |
| `…?prompt=N` | Prompt drawer | Status strip (Active / Organic / Intent N/A / 🇺🇸 / 1 / N/A), per-prompt competitor bar chart (Pilgrim bottom at 0% w/ 🥺), Answer History |
| `…&response=M` | Response detail | **The verdict-first screen**: red pills "not mentioned"/"not cited" → red callout → competitor chips → full answer w/ inline citations → right rail: 17 page-level citation chips |
| `/brand/{id}/citations` | Citations | Stat cards (241 total / 52 domains), All Domains expandable → numbered page-level URLs, each with originating prompt + model icon. DR "—" ×52 |
| `/brand/{id}/competitive-analysis` | Comp analysis | 4 stat cards w/ tooltips (117 / 11 / 9.4% / 4 tracked), **empty** Citation Trends chart, tabbed table, Trend "—" all rows. 4 tracked here vs 18 detected elsewhere |
| `/brand/{id}/shopping` | Shopping surfaces | **Empty** (0/0/0/0) |
| `/brand/{id}/youtube`, `/reddit` | Media citations | Populated; isolates videos/threads AI cites |
| `/brand/{id}/topic-research` | Keyword Research | Agency-gated, blurred |
| `/brand/{id}/domain-signals` | Domain Overview | Agency-gated, blurred |
| `/content/creator/new` | Content Creator | See §2.2-C. Best screen in the product |
| `/content/opportunities` | Content gaps | Stat cards (COVERED 0/10 · CITED 3 · NOT COVERED 7 · AVG 51.3%), table w/ per-row orange "Create →" |
| `/competitors` | Competitor mgmt | Editable table: name/favicon (grey squares), URL, aliases input, Relation dropdown. Ingredient noise; most rows "Select relation" |
| `/brandbook` | Brand voice | 7 empty textareas; **"Riyad Bank / بنك الرياض" placeholder residue** |
| `/people`, `/settings*`, `/integrations` | Admin | MCP / Slack / Storyblok only. `/settings/integrations` → 404 |
| `/upgrade` + pricing modal | Billing | See §4.5 |
| Public `/tools/geo-audit` | Free tool | See §4.8 — full anatomy from D1–9 |

## 1.2 Modals / drawers / dropdowns

Brand switcher (D10: current brand + "Add New Brand"); user menu (account/workspace/members/sign-out/theme); Add New Brand → paywall; prompt drawer; Add New Prompt modal (Prompt/Type/Intent/**Region default US**/Language/Scout); Add Prompt menu (manual / Generate with AI **disabled** / Generate from Keywords **disabled**); Create Scout (name/region 62 countries/Day-Week-Month/models); Competitor Relation dropdown; pricing modal (D12–14); content-type/persona/length selectors.

## 1.3 UI states

Empty: Shopping, API Tokens, Brandbook, Citation Trends chart. Loading: orange spinner + "Loading…" (route), 5-step narrated loader (outline gen). Error: branded 404 ("You weren't supposed to see this. 🫣"). Null-honest: "—" for DR/Trend, "N/A" sentiment, "No data in the previous period to compare against". Paywall: blur+scrim (Agent), blurred data (Research), modal (article gen), hard block (add brand). Persistent: amber trial banner, never dismissible (~55px tax on every screen).

## 1.4 Reusable components & design patterns

From teardown C (measured): Tailwind v4 + shadcn-style OKLCH tokens; system-ui only, no webfont; body 14/21, H1 21/28 semibold; `--radius` 10px (cards 12.75, buttons 6.75); **shadows compute to invisible — flat, border-first elevation** (1px ~#e5e5e5); brand orange **#FF651A hardcoded, not tokenized**; near-black secondary buttons; 40px hover-highlight table rows; outline pills; ring gauges; Recharts with **hardcoded hex series bypassing their own `--chart-1..5` tokens**; sidebar ~252px; **`max-width: none` — no ultrawide cap** (704px metric cards at 2472px); "Skip to content" a11y link present. Light theme is the shipped default; dark unverified/hidden.

## 1.5 Navigation map

```mermaid
graph TD
  W[Workspace: Discover] --> B[Brand: Piligrim — no market field]
  B --> DASH[Dashboard]
  B --> AG[Agent 🔒]
  B --> SC[Scouts Day/Week/Month]
  subgraph Monitoring
    PR[Prompts region=US default] --> DRW[Drawer] --> RESP[Response: verdict pills + page-level citations]
    CI[Citations] --> URLs[URL drilldown + source prompt]
    CA[Competitive Analysis — empty trends]
    SH[Shopping — empty]; YT[YouTube]; RD[Reddit]
  end
  subgraph Research 🔒Agency
    KR[Keyword Research]; DO[Domain Overview]
  end
  subgraph Content
    CO[Content Opportunities] -->|Create →| CC[Content Creator → outline free, article 🔒] --> PUB[Storyblok]
  end
  subgraph BrandSettings
    CMP[Competitors — ingredient noise]; BB[Brandbook — Riyad Bank residue]; BM[Members]
  end
  B --> Monitoring & Research & Content & BrandSettings
  W --> INT[Integrations: MCP · Slack · Storyblok]
  PUB -. NO measurement loop .-x DASH
```

## 1.6 Confirmed vs Assumptions (UI)

CONFIRMED: everything in 1.1–1.4 marked observed; light default; US-default region; disabled AI-suggest on trial; sidebar grouping (D10: Monitoring / Research / Content (Experimental) / Brand Settings). ASSUMED: dark-theme existence/quality (teardown truncated before §7); quota-warning banner (API has `low_balance`/`severity`); Agent internals.

---

# PART 2 — Features & Workflows

## 2.1 Feature inventory

| Feature | Where | What it does | Depth 1–5 | Notes |
|---|---|---|---|---|
| Prompt tracking | Prompts | Runs prompts across engines, scores visibility/sentiment/position/citations | 5 | 73cr/response; region default US; `use_query_fanouts` |
| Visibility Score | Dashboard | Position-weighted mention: 1st=100, 2nd=83, 3rd=50…, 0 if absent, averaged; formula in tooltip | 5 | Genuinely transparent |
| Sentiment | Dashboard/rows | 0–100 + pos/neu/neg counts + sparkline | 4 | "N/A" when unmentioned — honest |
| Citation tracking | Citations/Response | Page-level URL+title+snippet+date+ad flags, traceable to prompt+engine | 5 | Peec parity; PDF noise |
| Competitor discovery | Competitors | Auto-detect from answers; Direct/Ignore/My Brand; aliases | 3 | ~40% India precision; 62cr/run |
| Competitive analysis | Comp Analysis | Share, avg position, co-mentions, head-to-head, quadrant, heatmap | 4 | Trends chart empty; count inconsistency 4 vs 18 |
| Reddit / YouTube views | Own pages | Isolates threads/videos AI cites | 4 | reddit.com = their #2 cited domain (21%) |
| Shopping | Own page | Products/merchants in shopping answers | 2 | Empty |
| Content Opportunities | /content | Gap table: prompt → coverage → your % → winning competitor → prescribed type → **Create →** | 5 | Best workflow bridge in the product |
| Content Creator | /content | Prompt→audience→settings→outline (title/angle/topics/**misconceptions**/sections w/ word budgets/**8-Q FAQ**) | 4 | Outline free (7cr), article+E-E-A-T score 🔒; India-aware output |
| Scouts | /watches | Scheduled runs; min interval Daily; per-scout region+models | 5 | Refresh parity with us, not ahead |
| Brandbook | /brandbook | Voice/ICP/POV/author persona/rules/aliases for content gen | 4 | Empty; placeholder residue |
| Agent | /agent | Chat + scheduled tasks + custom agents; usage scales Included→4.5×→10× | ? | 🔒; mascots Hogbert/Globby/Sparky |
| Keyword Research / Domain Overview | Research | Volume+SERP / DR+backlinks+traffic | 🔒 | Agency-only (unlimited at €599) |
| MCP server | Integrations | `npx clayhog-mcp` + API token + tenant | 4 | Real differentiator vs field |
| API tokens / Slack / Storyblok | Integrations | Automation, push results, only CMS | 3–4 | |
| Free GEO audit | Public | See §4.8 | 5 | Their best acquisition asset |
| Reports / Alerts / Looker | — | "Coming soon" | 0 | |
| Crawler logs | — | Marketed; **no ingestion path in-app** | 0 | |
| **Before/after attribution** | — | — | **0** | **Absent. Our moat.** |

## 2.2 Core workflow docs

**A. Track:** Add prompt (manual on trial; AI-suggest 🔒) → defaults Region=US, Language=English → assigned to Scout → daily run per enabled engine (73cr each) → scored → dashboards/citations update. Intended full pipeline (from credit breakdown): `brand_profile` (14cr) → `suggested_competitors` (62cr) → responses.

**B. Investigate:** Prompts row → drawer (per-prompt competitor chart, ranked, 🥺 at 0%) → response detail → verdict pills → red callout → full answer → page-level sources. Traceability chain prompt↔answer↔URL is complete.

**C. Act on gaps (their signature loop):** Content Opportunities → "Not Covered" row shows the winning competitor + their % → **Create →** → Creator preloaded with that prompt → audience/length/persona/language (+optional citations, custom instructions) → narrated 5-step generation ("Analyzing competitor content" → "Researching your topic"…) → editable outline → 🔒 "Approve & Generate Content" → article w/ E-E-A-T score → Storyblok. **Loop terminates at publish. Nothing measures whether it worked.**

**D. Competitor hygiene (forced manual labor):** review auto-detected list → mark Direct/Ignore/My Brand → needed just to purge ingredient noise before SoV means anything.

**E. Schedule:** Create Scout → name, region (62 countries — region lives on scout/prompt, NOT brand), frequency, models.

## 2.3 Workflow flowchart

```mermaid
flowchart LR
  A[Add brand 🔒 trial] --> BP[brand_profile 14cr] --> SCP[suggested_competitors 62cr<br/>~40% precise for India] --> P[Prompts — region defaults US]
  P --> S[Scout daily · 73cr × engine] --> SCORE[Score: visibility/sentiment/position/SoV]
  SCORE --> G[Dashboard · Citations · Reddit · YT]
  SCORE --> GAP[Content Opportunities:<br/>gap + winning competitor + type]
  GAP -->|Create →| OUT[Outline 7cr — free] -->|🔒| ART[Article + E-E-A-T score] --> PUB[Storyblok]
  PUB -. NO re-measure, NO attribution .-x SCORE
```

## 2.4 Edge cases & alternate flows

Zero-credit → tracking pauses (top-up packs never expire, stack). Add-brand on trial → paywall at 0cr. Article gen → pricing modal; dismissing reveals fully editable outline (clean gating). Region override: per-prompt or per-scout; scout wins. Thin data → honest nulls throughout. Trial engine gate: ChatGPT only after day 1.

## 2.5 Confirmed vs Assumptions (Features)

CONFIRMED: all non-paywalled flows; credit costs (73/62/14/7); slider↔prompt mapping (10k→33, 45k→150, 100k→333); attribution absence; competitor noise; US default. ASSUMED: Agent reasoning depth; article quality + E-E-A-T rubric; KW/Domain data sources; crawler-log status (unshipped vs hidden); SoV math treatment of "Ignored" brands.

---

# PART 3 — Integrations & Data Model

## 3.1 Connector / integration table

| Connector | Direction | Notes |
|---|---|---|
| MCP server | out | `npx -y clayhog-mcp@latest`; env `CLAYHOG_API_URL/API_TOKEN/TENANT_ID` |
| Storyblok | out (publish) | Only CMS; field mapping |
| Slack | out (notify) | Scheduled results push |
| REST API + tokens | out | Zapier/custom |
| logo.dev + signed S3 | in (assets) | Bucket still named **geonudge** (eu-north-1) |
| Crisp / PostHog EU | ops | Support chat / analytics+flags |

## 3.2 Observed API surface

Base `https://api.clayhog.com/api/v1/`. Auth: `X-Tenant` header (localStorage) + `XSRF-TOKEN` cookie + HttpOnly session — Laravel/Sanctum-style. Fails "Tenant could not be identified" without header.

| Route | Shape highlights |
|---|---|
| `GET /account/credit-usage` | `{used, limit, balance, balance_display, display_ratio(30:1), low_balance, severity, breakdown:[{source, credits}]}` — source values seen: `response=73`, `suggested_competitors=62`, `brand_profile=14`, `content_outline=7` |
| `GET /account/plans` | Slider plan + Agency + Enterprise |
| `GET /brands/{id}` | `{name, url, keywords, logo…}` — **no region/market/locale field** |
| `GET /brands/{id}/analytics?from&to` | `{share_of_voice, sentiment, brand_mentioned, visibility, total_pages_cited, your_pages_cited, visibility_delta, sentiment_delta, total_responses, mentioned_count, cited_count, positive/neutral/negative_count}` |
| `GET /brands/{id}/prompts` | prompt: `{brand_id, status, intent, name, region, type, use_query_fanouts, batch_id, responses_count, visibility_avg, sentiment_avg, competitors[]}`; embedded responses |
| response object | `{ai_model_id, ai_model, prompt_id, competitors[], citations[], answer, visibility, sentiment, share_of_voice, position, brand_mentioned, in_citation, query_fanouts, shopping_cards, ads, local_businesses, images, check_url, ai_overview_available, ad_tracking}` |
| citation object | `{response_id, domain_id, domain, url, title, snippet, source_date, is_ad, is_chatgpt_ad, ad_tracking, logo, domain_rank}` |
| `GET /brands/{id}/competitors` | `{brand_id, domain_id, relation(direct\|ignore\|mybrand\|null), name, aliases, url, domain, logo}` |

REST, from/to dates, embedded relations, no cursor pagination seen, polling (no websocket).

## 3.3 Inferred ERM

```mermaid
erDiagram
  TENANT ||--o{ WORKSPACE : has
  WORKSPACE ||--o{ BRAND : has
  BRAND ||--o{ PROMPT : has
  BRAND ||--o{ COMPETITOR : tracks
  BRAND ||--o{ SCOUT : schedules
  BRAND ||--|| BRANDBOOK : has
  SCOUT ||--o{ PROMPT : runs
  PROMPT ||--o{ RESPONSE : produces
  RESPONSE ||--o{ CITATION : contains
  RESPONSE }o--|| AI_MODEL : from
  PROMPT { string region "defaults us — NOT on brand" bool use_query_fanouts }
  COMPETITOR { string relation json aliases }
  CITATION { string url bool is_chatgpt_ad int domain_rank "always null in trial" }
```

## 3.4 Known vs Inferred

KNOWN: routes/shapes/auth; 30:1 ratio; brand-has-no-region; ad-detection fields exist. INFERRED: cardinalities; polling cadence; that `domain_rank` nulls are a data-vendor gap not a paywall.

## 3.5 Open questions

Agent architecture; article-gen model + E-E-A-T rubric; whether SoV excludes "Ignore"-marked brands (if not, their SoV is silently corrupted by ingredient noise); crawler-log reality; CSV export location; AI Overview tracking depth; dark theme existence.

---

# PART 4 — What ClerAEO Should Do

## 4.1 Where ClayHog is genuinely ahead (no flattery)

1. **Top-of-funnel machine.** Free 9-section GEO audit (§4.8) + `/learn` hub + glossary + comparison posts + self-ranked listicle + llms.txt + "Ask AI about ClayHog" deep-links + no-card trial. They out-acquire us end to end today.
2. **Gap→action bridge.** Content Opportunities → "Create →" → preloaded Creator → editable outline. Tightest insight-to-artifact path in the field; our recommendations stop at a scorecard + brief.
3. **Breadth per euro.** €29: 5 engines, Reddit+YouTube+Shopping surfaces, citations, comp analysis, content outlines, agent (metered), MCP, unlimited brands/seats.
4. **Metric transparency in-UI.** Formula tooltips on every headline metric. We publish methodology too — but theirs is at point-of-glance.
5. **MCP server shipped.** Real programmatic surface; nobody else in the cheap tier has it.
6. **Prospect Pens (€599).** Audits-as-sales-tool for agencies. Clever wedge into agency acquisition.
7. **Ship rate.** 31 releases in ~6 months, bootstrapped.

## 4.2 Where we are ahead (evidence, not assertion)

1. **Attribution.** They have none (CONFIRMED, twice, two methods). We measure 7d-before vs 60d-after per shipped rec. Category of one.
2. **Market-awareness.** Their brand object can't even store a country. Our ICP is non-US D2C; one onboarding question ("primary market?") + brand-level locale beats them structurally, not cosmetically.
3. **Deterministic per-LLM recommendations** vs their generic "create content" prescription.
4. **Honest metering.** Our meters count from the enforcing table. Their costs are invisible (API-only) and their "no hard caps" pauses tracking at zero.
5. **Data hygiene.** Their auto-detection ships ingredient-brands into customer-facing SoV math. Our competitor pipeline must never do this — validate detected competitors against a brand-domain heuristic before they enter any calculation.
6. **Design discipline.** Verdict-first, dark-first, tokens-only, ultrawide-capped, null≠zero — every one confirmed as a real differentiator against their metric-first, light-only, hardcoded-hex, uncapped, (honest-null — they match us here) UI.
7. **Engine access day one.** Their trial locks to ChatGPT after day 1; our product runs 4 engines from the first scan.

## 4.3 Steal list — full roadmap (launch timing be damned, per founder)

Effort: S = days, M = 1–2 wk, L = 3+ wk. Rule #7 tags: **[FREE-ish]** = cheap to build & run; **[COSTLY]** = real build or per-use cost, priced reasoning included.

### Tier A — free offering (top-of-funnel; ships to /free-scan & marketing site)

| # | Feature | From | Effort | Tag | Reasoning |
|---|---|---|---|---|---|
| A1 | **Upgrade /free-scan to 9-section parity+**: per-section scores + letter grade, severity-tagged issues (MEDIUM/LOW), passed-checks list, **site-type detection → tailored schema recs** (Shopify→Product/Offer/AggregateRating), per-engine readiness bars | D1–9 | M | FREE-ish | Deterministic checks, no LLM tokens (theirs runs token-free too). Direct answer to being outplayed at top-of-funnel |
| A2 | **Passage-level citability scorer** in free scan: weakest/strongest passages, sub-metrics (answer-block quality, self-containment, structural readability, statistical density, uniqueness) | D9 | M | FREE-ish | Their most impressive free feature; deterministic heuristics; huge "wow" per compute-dollar |
| A3 | llms.txt + llms-full.txt on cleraeoai.com + **"Ask AI about ClerAEO"** deep-links (5 engines) | A | S | FREE-ish | Hours of work; category-native credibility |
| A4 | Public changelog page | A | S | FREE-ish | Proof-of-life pre-launch |
| A5 | Brand-presence checks in free scan (About/press links, review platforms, social graph, sameAs) | D8 | S | FREE-ish | Pure HTML parsing |

### Tier B — paid product, small (pre-launch capable)

| # | Feature | From | Effort | Tag | Reasoning |
|---|---|---|---|---|---|
| B1 | **Actionable thin-data callout**: their copy quality + a real button wired to the matching recommendation ("You're invisible here → Open the fix") | C §4.4 | S | FREE-ish | Their best pattern minus their miss; we already have the rec engine they lack |
| B2 | **Gap table with named winner**: per-prompt "who wins instead of you + their %" column + CTA into our rec scorecard | D10, C §4.7 | M | FREE-ish | Data already exists in our mentions pipeline; UI work only |
| B3 | Per-metric formula tooltips (point-of-glance methodology) | C | S | FREE-ish | We already publish formulas; surface them inline |
| B4 | **Narrated multi-step loader** for scans/briefs ("Sampling ChatGPT… Parsing citations…") | C §4.8 | S | FREE-ish | Perceived-speed win on our slowest paths |
| B5 | Reddit citation isolation view (filter Sources by reddit.com + thread metadata) | B | M | FREE-ish | Reddit is 21% of citations in their demo; we have the citation data already |
| B6 | Per-option visibility rings in pickers (prompt selectors show current %) | C §4.8 | S | FREE-ish | Tiny; makes every picker informative |
| B7 | Branded 404 + empty-state personality pass | C | S | FREE-ish | Cheap polish |

### Tier C — paid product, structural (V1.5 candidates, sized honestly)

| # | Feature | From | Effort | Tag | Reasoning |
|---|---|---|---|---|---|
| C1 | **Brand-level market/locale** + onboarding question + region-aware sampling defaults | B (their gap) | M | FREE-ish | Not a steal — an exploit. Their schema can't do this without migration; ours can. Highest strategic ROI in this doc |
| C2 | Head-to-head competitor cards (shared-prompt win-rate) | B | M | FREE-ish | Compute from existing mentions data |
| C3 | **Content outline generator** (not full articles): our rec engine's content-gap recs emit an editable AEO outline w/ misconceptions + FAQ blocks | C §4.8 | L | COSTLY | ~1 LLM call/outline (~their 7cr). Stops short of the content-mill trap; bridges our "recommend" to their "create". Price into Pro |
| C4 | CSV export (mentions, citations, competitors) | A | S | FREE-ish | Table-stakes for agencies; they market it, we can ship it |
| C5 | Public API + MCP server | B | L | COSTLY | Real engineering + support surface. V1.5; MCP is becoming table-stakes in this category by 2027 |
| C6 | Per-client workspace separation + custom report branding (our Agency tier answer, undercutting €599) | D12 | L | COSTLY | Only when agency demand is proven; white-label below €599 is a stated wedge |
| C7 | **Prospect-audit links** for agencies (our free-scan, agency-branded, per-prospect) | D12 | M | COSTLY (per-scan cost) | Their cleverest idea; ours is better because our scan feeds our funnel too |
| C8 | Sentiment trend sparklines on mentions | D10 | M | FREE-ish | We have the time series; render it (real data only — null≠zero) |

### Explicitly NOT stealing (see 4.4)

Full article generation+publishing, CMS connectors, Shopping surfaces, mascot agents, crawler logs (until ingestion is honest), credit pricing.

## 4.4 Ignore list (each with the trap named)

1. **Full article gen + CMS publishing.** The content-mill trap: pulls the product toward "cheap words" and away from "provable outcomes"; Storyblok-only shows how thin the publishing story really is. Outline-only (C3) captures 80% of the value with none of the drift.
2. **Credit pricing.** Their single biggest UX liability (invisible costs, pausing, anxiety). Flat per-brand pricing is our counter-position — never copy the thing we position against.
3. **Mascot agents.** Branding over substance; unverifiable value behind their own paywall; "All chats are visible to all users" says the maturity level.
4. **Shopping surfaces.** Empty in their own demo; low ICP signal today.
5. **Crawler logs.** Marketed with zero ingestion path — vaporware-shaped. High-friction infra; revisit only with an honest, low-friction source (e.g. Cloudflare integration) and proven demand.
6. **Engine-count racing / "unlimited" claims.** Commodity war that their own credit meter quietly un-promises. We sell measured truth, not adjectives.

## 4.5 Pricing & packaging implications

**Their true structure (D12–14, supersedes the public page):**

| Slider point | €/mo | Credits | Active prompts | Agent | Models |
|---|---|---|---|---|---|
| Low | 29 | 10,000 | ≤33 | Included | **All 5 incl. Claude** |
| Mid | 129 | 45,000 | ≤150 | 4.5× | All 5 |
| High | 299 | 100,000 | ≤333 | 10× | All 5 |
| Agency | 599 | 250,000 | Unlimited | Included | All 5 + client separation, report branding, unlimited KW/Domain, Prospect Pens |
| Enterprise | Custom | Unlimited | Unlimited | Priority | + white-label, custom domain, contracts, specialist |

Unlimited brands/seats throughout; annual −17%; top-ups never expire.

**Implications for us:**
1. **Retire the Claude wedge permanently** (marketing page vs app mismatch is itself quotable, but the price claim is false).
2. **Lead with predictability:** "≈33 prompts that can pause mid-month" vs our "20 prompts × 4 engines × daily, never pauses" — reframe our quota as **2,400 checks/month** (pending the 15/30 vs 20/40 decision, [[Contradictions]]).
3. Their €29→€299 is one continuous slider — there's no feature ladder below €599. **Our Standard/Pro feature split (per-LLM recs, cannibalization, freshness) is a differentiation axis they structurally lack.**
4. Unlimited seats at €29 vs our per-workspace model — expect this in sales objections; the answer is depth-per-seat, but consider seat generosity at Studio/Agency.
5. €599 agency anchor leaves a **wide gap at $149–299** for our Studio/Agency with client separation (C6) — undercut opportunity when demand is proven.
6. Their credit meter monetizes usage anxiety; our flat price monetizes trust. Say that, in those words, on the comparison page.

## 4.6 Positioning / comparison-page ammunition (all verifiable)

- "ClayHog tells you where you're invisible. It never tells you whether your fix worked." (CONFIRMED absence)
- "ClayHog's own pricing page and its in-app checkout disagree with each other." (A vs D12–14)
- "€29 buys ~33 prompts of tracking that pauses when credits run out. $29 here buys tracking that never stops." (D12 + their FAQ)
- "Given India's #1 D2C beauty brand, ClayHog defaulted every query to the United States — its database has nowhere to store your market." (B: schema + `region:"us"` ×10)
- "Asked for Pilgrim's competitors, it missed Mamaearth and listed 'Niacinamide' and 'Vitamin C' as rival brands." (B + D10 chart bars)
- "Their trial locks you to one engine after day one and won't let you add your own brand." (banner + paywall)
- "Domain Rank: '—' on all 52 rows. Trend: '—' on every brand. Citation Trends: an empty chart." (D10, B)
- Quote-of-their-style worth engaging honestly: their thin-data copy is good — we should say ours does the same *and hands you the fix button*.

## 4.7 Verdict on ICP fit — how well did it serve Pilgrim?

**Mediocre, and revealingly so.** (1) **Market correctness: weak** — US-default everywhere, no brand-level market, the India flavor came from hand-written "in India" prompts compensating for a mis-set locale. (2) **Competitive intelligence: unreliable** — ~40% precision, #1 rival missing, ingredient noise flowing uncleaned into customer-facing charts and SoV. (3) **Thin-data behaviour: genuinely good** — honest zeros, N/A not fake, names the winners, motivating copy. Net: an operator who knows their market loses trust at the competitor list before the honest zeros can earn it back. **Our onboarding should ask "primary market?" in the first minute — the cheapest moat this document identifies.**

## 4.8 The free GEO audit — full anatomy (D1–9) and our gap

Their `/tools/geo-audit`, run on boat-lifestyle.com. No signup, <30s, token-free (algorithmic).

| Section | Score shown | Depth observed |
|---|---|---|
| Overview | 61, grade **C** | Site-type detection ("Shopify", "ecommerce site"); **per-engine readiness bars** (AI Overviews 64 / ChatGPT 64 / Claude 56 / Perplexity 65 / Gemini 55); top-3 recommendations |
| Crawlers | 100 | 32/32 AI crawlers allowed |
| llms.txt | 90 | Found + llms-full.txt companion; LOW issue: missing blockquote description (spec-level nit-picking) |
| Schema | 80 | Found Org/WebSite/WebPage/BreadcrumbList; **MEDIUM: missing Product/Offer/AggregateRating "for a ecommerce site"** — site-type-aware prescription |
| Tech SEO | 92 | 12/13 weighted checks; LOW: meta description 191 chars |
| E-E-A-T | 47 | 4/9 signals; 5 severity-tagged issues (publication date, citation language, contact info, about link, first-party expertise) + 4 passed |
| Citability | 38 | 3 content blocks analyzed, avg 37.7/100 |
| Brand | 29 | 5 social / 0 review / 0 brand pages; names the missing platforms (GitHub, Wikipedia, TikTok, Reddit, Crunchbase; G2, Capterra, Trustpilot, PH, Yelp) |
| **Passages** | — | **Weakest/strongest passages ranked, per-passage grade (27/100 F), 6 sub-metrics: words, answer-block quality, self-containment, structural readability, statistical density, uniqueness signals** |

**Why it beats our /free-scan today:** letter grades + severity tags read as an expert report, not a checklist; site-type awareness makes recommendations feel personal; per-engine bars manufacture urgency per platform; the passage scorer is a visible "we read your actual content" moment. **All of it is deterministic — matching it costs engineering, not tokens.** A1+A2+A5 in the steal list = parity-plus; our differentiator on top: end the report with "these findings become tracked recommendations — here's what measurement looks like after you fix them," which their report structurally cannot say.

---

# Appendix A — Could we replicate ClayHog's UI/workflows from this doc alone?

**Largely yes.** Parts 1–3 + the UI/UX teardown's measured tokens (palette, type, spacing, radii, component anatomy) + screenshots D10–19 suffice to rebuild the dashboard, prompts flow, response detail, citations drilldown, opportunities table, creator flow, Scouts, and pricing modal to ~90% visual fidelity. Gaps: Agent internals (paywalled), article generation + E-E-A-T rubric (paywalled), KW/Domain research screens (blurred), dark theme (unverified), exact chart interactions (hover/tooltip micro-behavior). None of the gaps block the steal list — nothing in it depends on a paywalled area.

# Appendix B — Screenshot index (founder-captured, 2026-08-09)

| ID | Content |
|---|---|
| D1 | GEO audit: Overview — boAt 61/C, platform readiness 5 engines, top recs |
| D2 | GEO audit: Crawlers 100 (32/32) |
| D3 | GEO audit: llms.txt 90 (blockquote LOW issue; llms-full.txt present) |
| D4 | GEO audit: Schema 80 (missing Product/Offer/AggregateRating; 4 types found) |
| D5 | GEO audit: Tech SEO 92 (12/13; meta 191 chars LOW) |
| D6 | GEO audit: E-E-A-T 47 (5 issues w/ severity; 4 passed) |
| D7 | GEO audit: Citability 38 (3 blocks, 37.7/100) |
| D8 | GEO audit: Brand 29 (missing socials/review platforms/About/press) |
| D9 | GEO audit: Passages — weakest 27/F, 42/D, 44/D + 6 sub-metrics |
| D10–11 | Dashboard w/ brand switcher: 51% ring, 73/100 sentiment, 60/30/36%, bar chart w/ ingredient competitors, top domains (DR all "—"), 7% coverage donut |
| D12 | Pricing modal @ €29/10k: 33 prompts, Agent Included, **5 model icons incl. Anthropic**; Agency €599 card (250k, Prospect Pens); Enterprise |
| D13 | Pricing modal @ €129/45k: 150 prompts, 4.5× agent |
| D14 | Pricing modal @ €299/100k: 333 prompts, 10× agent |
| D15 | Scouts: Piligrim Scout, Daily, ChatGPT, 51%/73, next run Aug 10 2026 |
| D16–19 | Prompts list: 10 prompts, all 🇺🇸, type pills, visibility 0–100%, sentiment bars, "Piligrim" typo in seed prompts |

---
*Compiled from sources A–D, 2026-08-09. Companion files in this folder: functional-teardown prompt, UI/UX prompt, UI/UX teardown (truncated original). Vault updates: [[Competitive Landscape]] (wedge retraction + confirmed findings), [[Open Questions]] #15 resolved, [[Change History]] dated entry.*
