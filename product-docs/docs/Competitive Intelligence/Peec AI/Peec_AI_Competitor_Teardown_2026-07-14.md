# Peec AI — Competitor Teardown & Rebuild Plan

**Prepared for:** ClerAEO AI · Competitive Intelligence
**Date:** 2026-07-14
**Analyst:** Claude (read-only, agent-assisted)
**Subject app:** Peec AI — `https://app.peec.ai`
**Account analyzed:** Project "Staud" (fashion brand, staud.clothing), 7-day trial

---

## 0. Scope, Method & Caveats

**What this is.** A structural teardown of Peec AI produced by a live, read-only walkthrough of a logged-in account, followed by a synthesized rebuild plan for an original, independent implementation.

**Method.** Four agents were run in sequence:
1. **UI & Page-Map** — every screen, route, tab, modal, drawer, and state.
2. **Feature & Workflow** — user journeys, inputs, validation, outputs, edge cases.
3. **Integration & Data-Model** — connectors, observable API surface, entities/relationships.
4. **Architecture (merge)** — synthesized the three into one rebuild plan.

**Read-only guarantees.** No forms submitted, no destructive clicks, no messages/uploads/purchases, no settings or account changes, no OAuth/connect flows completed. No credentials, tokens, cookies, API keys, or personal data were collected. Modals were opened only to view and backed out. The logged-in account email (seen in the project switcher) was deliberately not recorded.

**Fidelity caveat (important for rebuild).** This document captures **structure, behavior, data model, and API surface** — enough to build a *functionally equivalent* product. It does **not** contain Peec's CSS, design tokens, fonts, icon assets, or component source, and screenshots were taken of only a few screens. A pixel-perfect visual clone is therefore **not** possible from this document alone (and is trade-dress risky regardless). Build an original UI informed by the documented patterns. See §Appendix A for the replication assessment.

> **Confirmed** = directly observed · **Inferred** = reasonable deduction, not directly seen · **Recommendation** = our design choice, not a Peec fact · **Open** = needs validation.

---

## Executive Summary

Peec AI is a B2B analytics SaaS that measures how brands appear inside AI assistants — ChatGPT, Google AI Overview, Perplexity, and (on higher tiers) Gemini, Copilot, Claude, and others. A customer defines natural-language **prompts** (the questions their audience asks an AI), Peec runs them against multiple engines on a schedule, captures each answer ("chat"), and parses it for brand mentions, competitor mentions, sentiment, ranking position, and the **sources** (domains/URLs) the engine cited. It rolls this into visibility metrics and a competitor leaderboard, then recommends actions to improve standing. It is "SEO for the answer engines" (GEO/AEO).

**Users:** brand, growth, and SEO/"GEO" marketers at consumer/DTC companies (observed account: fashion brand *Staud*). Accounts are structured **Organization → Project/Brand → competitors**, with plan tiers gating premium engines, longer time ranges, prompt quota, and API access.

**Core value loop:** Define prompts (topics) → Run across engines on a schedule → Measure Visibility %, Share of Voice, Sentiment, Position, Mentions + cited domains/URLs + query fan-outs → Act on gap analysis and recommendations → re-measure. Two adjacent loops extend it: **Shopping** (product-catalog visibility) and **Agent Analytics** (server-log crawl insights + robots.txt crawlability for AI bots). The moat is the measurement pipeline: reliably querying many AI engines, parsing citations, and computing trustworthy time-series metrics.

---
---

# PART 1 — UI & Navigation / Page-Map

Data was sparse ("Showing data for 2 days"), so several screens surfaced onboarding/empty states.

## 1.1 Page / Route table

| Screen | Route / URL | Purpose | Key sections & controls | Links to |
|---|---|---|---|---|
| **Overview** | `/` | Home dashboard: how often each brand appears in AI answers | Onboarding banner; Visibility bar chart (line/bar toggle); **Top 7 Brands** table (Visibility, SOV, Sentiment, Position); Top Domains table; Domain types breakdown (Editorial/Corporate/UGC/Other); **All Chats** table (Mentions/Sources/Features/Position/Created) + pagination | Ranking, Domains, Chat detail |
| **Ranking** | `/ranking` | Full brand leaderboard | Filter bar; sortable table #/Brand/Visibility/SOV/Sentiment/Position | Overview, Chats |
| **Chats** | `/chats` | All AI chats in the period | KPI cards (Total chats, Your brand mentioned, Web search %, Avg citation, Most common feature); All Chats table w/ All Brands/All Features/All Sources filters | Chat detail modal (`?chatId=`) |
| **Prompts** | `/prompts` | Manage tracked prompts | Left **Topics** panel (+New topic); tabs **Active/Suggested/Archived**; search; `/50` quota; **Add Prompt**; wide table (Visibility, Sentiment, Position, Mentions, Volume, Branding, Intent, Tags, Location, SOV, Web Search, Added); Archive all; column/export/settings icons | Add Prompt modal, Prompt detail |
| **Prompt detail** | `/prompts/{id}` | Single-prompt analytics | Metadata cards (Date added, Topic, Volume, Location, Status); per-prompt Visibility chart; Top 7 Brands; Top Domains; Settings modal | Prompts |
| **Fanouts (Query fanouts)** | `/query-fanouts` | Background searches AI engines run behind prompts | Metric cards (Distinct fanouts 393, Total occurrences 848); "All queries" grouped-by-Topics table (Query/Type/Occurrences); search; Group by + All types filters; export | — |
| **Domains** | `/sources/domains` | How often each domain appears in AI answers | Tabs **Domains/Hosts**; "Source retrievals over time" chart (D/W/M); **Domain movers** (Top/New/Trending/Losing); Domain types breakdown | Domain detail |
| **Domain detail** | `/sources/domains/{id}` | Single-domain drilldown | Breadcrumb; tabs **URLs/Chats**; retrievals chart; **URL movers**; URL types breakdown (Listicle/Article/Category…) | Domains |
| **URLs** | `/sources/urls` | Same as Domains at URL level | Retrievals chart; URL movers; URL types breakdown | — |
| **Gap analysis** | `/sources/gaps` | Domains where competitors are cited but your brand isn't | Tabs **Domains/Hosts/URLs**; filters Min N Competitor, All Brands, All Domain types; table Source/Domain type/Retrieved/Retrieval rate/Citation rate/**Gap score**; per-row bookmark | — |
| **Insights (Brand)** | `/insights` | Brand metric trends & comparisons | Headline callout ("You're #1 in AI Visibility"); KPI cards (Visibility, Sentiment, Position, SoV, Strongest/Weakest model); trend chart (D/W/M); **Performance matrix** heatmap (models × brands, Switch axis) | — |
| **Shopping · Overview (Beta)** | `/shopping/overview` | Product/catalog visibility (onboarding) | Onboarding: connect Shopify (staud.clothing + Fetch), CSV upload (required format/download example), or "Continue without uploading" | — |
| **Actions · Earned (Off-page, Beta)** | `/actions/earned` | Off-page content recommendations | Secondary panel (grouped Editorial/UGC); KPI cards (All/Done/Skipped/Todo); recommendation cards w/ priority (High/Med/Low), type badge, **Done/Decline/Todo** | Domains/URLs |
| **Actions · Owned (On-page, Beta)** | `/actions/owned` | On-page recommendations | Empty state: "Add more competitors" + CTA (gated) | — |
| **Actions · Impact (Beta)** | `/actions/impact` | To-do tracking of actions | Tabs **Todo/History**; empty state w/ Owned & Earned shortcuts | Owned, Earned |
| **Agent analytics · Crawl insights** | `/agent-analytics/crawl-insights/overview` | AI-bot traffic from server logs (onboarding) | Setup: "Connect your server logs" + platform picker; preview mockup (Total visits, Top folder, Visited URLs) | — |
| **Agent analytics · Crawlability** | `/agent-analytics/crawlability` | Which AI crawlers can access the site (robots.txt) | Filters (Brand/Platforms/Bot types/Bots); Reload/View robots.txt; tabs **Crawlability/URL Tester**; headline ("48 bots with restrictions, 0 fully open"); bot table (Bot/Bot type/Platform/Status=Partial) | — |
| **Profile** | `/profile` | Brand identity used to generate prompt suggestions | Cover + logo; brand name/domain; Description, Industry; Target markets map; Audience distribution personas; sticky Save changes footer | — |
| **Brands** | `/brands` | Manage tracked brands/competitors | "Your brands · 8" table (color, display name w/ "You" badge, tracked names, domains, mentions, row menu); **Add brand**; search; **Brand suggestions · 11** side rail (add/dismiss) | — |
| **Tags** | `/tags` | Tag management | Empty state: "You haven't created any tags yet" + Create tags | — |
| **Company** | `/company` | Company + account settings | Edit Company (Name/Domain); Email preferences (toggle + cadence); **Early access** flags (Synthetic Query Fanout, Command Palette ⌘K, Agent chat, AI referral/GA, Prompt Builder, Brand Perception) | — |
| **Refer & Earn** | modal (sidebar) | Referral program | "Gift a friend" — friend gets 30% off, you earn up to ~$84–93; referral link + Copy; share tabs Email/LinkedIn/WhatsApp/Slack; Track referrals | — |

## 1.2 Modals / drawers / dropdowns (view-only)

| Name | Trigger | Contents |
|---|---|---|
| **Add Prompt modal** | Prompts → "Add Prompt" | Tabs **Add Prompt / Bulk Upload**; Prompt textarea (0/2000), Topic dropdown, Location (country) dropdown, Tags multi-select; Cancel/Add |
| **Chat detail modal** | Click any chat row | Left: full AI transcript w/ model + country badges, inline citation chips (hover → source card), "View prompt" link; Right: Details (Query fanouts, Sources list w/ favicons+URLs, View all); Previous/Next nav |
| **Project switcher** | Top-left "Staud ▾" | Account email header; current project; Add new project; Logout |
| **Models filter** | Filter bar "All Models" | Active (ChatGPT, AI Overview, Perplexity — checked); Available (AI Mode, Gemini, Copilot); Upgrade-badged (OpenAI Search API, Qwen API, Claude Sonnet/Haiku, DeepSeek, Mistral…) |
| **Time-range filter** | Filter bar "All time" | Presets (7/14/30/90/180/365 — greyed on trial, Custom, All time ✓, Reset) + calendar range picker |
| **Integration picker** | Crawl insights → "Please select" | AWS CloudFront, Google Cloud CDN, WordPress, Cloudflare (Worker), Vercel, Akamai DataStream, Webhook-Generic, File Upload, + Request new integration |
| **Brand suggestions rail** | Brands page (persistent right rail) | Cards: mentions + brand + domain + add(✓)/dismiss(✕): Zimmermann, Reformation, The Row, DeMellier, NET-A-PORTER, COS, Toteme, Coach… |

## 1.3 UI states observed
- **Loading:** full-page centered spinner (Gap analysis, Shopping, Crawl insights, Tags, Company, Ranking); skeleton rows (Prompts, Ranking); Actions "Fetching your actions… Analysing…"
- **Onboarding/setup:** Overview kickoff banner (session times, dismissible); Shopping "Add products"; Crawl insights "connect server logs" w/ preview mockup.
- **Empty:** Actions/Owned ("Add more competitors"); Actions/Impact ("No actions on your to-do list"); Tags ("You haven't created any tags yet").
- **Trial / paywall:** persistent "Trial ends in 7 days" pill; Models Upgrade badges; time-range presets greyed. Sidebar "You're ready / Invite your team" progress card.
- **Beta labels:** Shopping, Actions; Company "Early access" flags for unreleased features.

## 1.4 Reusable components & design patterns
- **Global filter bar** (Brand, Time range, Tags, Models, Topics) — composition varies per page.
- **KPI metric cards** (label + big value + delta + info tooltip).
- **Time-series chart card** (D/W/M or line/bar toggle, "…" actions menu, legend chips).
- **"Movers" list card** with Top/New/Trending/Losing subtabs.
- **Breakdown/composition bars** (Domain types, URL types) w/ % + total count.
- **Data tables** (sortable headers, "–" deltas, row overflow menus, bookmark, column-config/export, avatar-stack "+N", inline badges).
- **Secondary left panel** (Prompts Topics; Actions content-type groups); **Right-side rail** (Brand suggestions; chat Details).
- **Recommendation cards** (priority + type badges, Done/Decline/Todo).
- **Settings pattern** (sectioned cards + sticky Save; preference/feature-flag toggles).
- **Onboarding/empty pattern** (centered icon + heading + subtext + single dark CTA, some w/ faded preview mockup).
- **Share/referral modal**; **Breadcrumbs**.

## 1.5 Navigation map (Mermaid)
```mermaid
graph TD
  subgraph General
    OV["Overview /"] --> RANK["Ranking /ranking"]
    OV --> CHATS["Chats /chats"]
    CHATS --> CHATD["Chat detail ?chatId"]
    PR["Prompts /prompts"] --> ADDP["Add Prompt modal"]
    PR --> PRD["Prompt detail /prompts/:id"]
    FAN["Fanouts /query-fanouts"]
  end
  subgraph Sources
    DOM["Domains /sources/domains"] --> DOMD["Domain detail /sources/domains/:id"]
    URLS["URLs /sources/urls"]
    GAP["Gap analysis /sources/gaps"]
  end
  subgraph Brand
    INS["Insights /insights"]
  end
  subgraph "Shopping (Beta)"
    SHOP["Overview /shopping/overview"]
  end
  subgraph "Actions (Beta)"
    EARN["Earned /actions/earned"]
    OWN["Owned /actions/owned"]
    IMP["Impact /actions/impact"]
    IMP --> OWN
    IMP --> EARN
  end
  subgraph "Agent analytics"
    CRAWLI["Crawl insights /crawl-insights/overview"]
    CRAWLA["Crawlability /crawlability"]
  end
  subgraph "Project settings"
    PROF["Profile /profile"]
    BRANDS["Brands /brands"]
    TAGS["Tags /tags"]
  end
  subgraph Company
    COMP["Company /company"]
    REF["Refer & Earn (modal)"]
  end
  OV --> DOM
  SW["Project switcher (Staud)"] --> OV
  OV --- PR --- FAN
  DOM --- URLS --- GAP --- INS --- SHOP
  EARN --- OWN --- IMP
  CRAWLI --- CRAWLA
  PROF --- BRANDS --- TAGS --- COMP --- REF
```

## 1.6 Confirmed vs Assumptions (UI)
**Confirmed:** all routes load as described; Overview "View all" → `/ranking`; Overview nav expands to Ranking + Chats; chat rows open a detail modal adding `?chatId=`; Shopping/Crawl insights are onboarding states; Owned/Impact/Tags are empty states; Models filter gates premium engines; time presets greyed on trial; Company exposes early-access flags; domain rows navigate to a dedicated route.
**Assumptions:** Hosts / URL Tester / Suggested-Archived / Crawl-insight sub-tabs seen but not deep-captured (assumed filtered variants); "Add brand", "Create tags", "New topic", Shopify Fetch, onboarding session buttons assumed to open forms — not clicked; empty screens presumably populate once data/integrations exist; greyed presets assumed tied to trial history limits.

---
---

# PART 2 — Features & Workflows

## 2.1 Feature Inventory (key rows)

| Feature | Where | Trigger | Inputs / validation | Output | States | Gating |
|---|---|---|---|---|---|---|
| **Global filter bar** | All analytics pages | Persistent top bar | Brand, Time range, Tags, Models, Topics | Re-filters widgets | — | Models = main gate |
| **Brand selector** | Filter bar | "Staud ⌄" | Multi-select (own [You] vs competitors); "+ Add brand" | Scopes dashboard | checked/unchecked | — |
| **Models filter** | Filter bar | "All Models" | Active (ChatGPT/AI Overview/Perplexity) / Available (AI Mode/Gemini/Copilot) / Upgrade-gated (OpenAI Search API, Qwen, Claude Sonnet/Haiku, DeepSeek, Mistral S/M) | Filters metrics by engine | active=checked | Premium = "Upgrade" |
| **Add Prompt modal** | `/prompts` | "+ Add Prompt" | Prompt textarea (≤2000 chars, "every line = separate prompt"), Topic, Location (country), Tags | Creates prompt(s) | Cancel/Add | Counts vs 40/50 quota |
| **Bulk Upload** | Add Prompt → tab | "Bulk Upload" | CSV drag-drop; "required format" + "download example" | Bulk import | empty drop zone | — |
| **Suggest prompts (AI)** | Prompts → Suggested | "Suggest prompts"/"Suggest more"/"Import keywords" | AI-generated by topic | Suggested prompts; "Track all"/"Reject all" | empty: "No suggestions" | — |
| **Prompt detail / Settings** | `/prompts/{id}` | Click prompt / "Settings" | Active toggle, Topic, Location (text NOT editable) | Per-prompt analytics; config update | — | — |
| **Chat detail modal** | `?chatId=` | Click chat row | read-only | Engine + country, transcript + inline citations, Query fanouts, Sources, Prev/Next | — | — |
| **Ranking** | `/ranking` | Nav | sortable | 8-brand leaderboard + deltas | skeleton | — |
| **Query Fanouts** | `/query-fanouts` | Nav | Search, Group by, All types, export | Distinct + total fanouts, queries, brands, phrases | "Updated 12 min ago" | — |
| **Domains / detail** | `/sources/domains` | Nav | Domains/Hosts, D/W/M | retrievals chart, movers, types; domain drilldown → URLs/Chats, URL types | — | — |
| **Gap Analysis** | `/sources/gaps` | Nav | Domains/Hosts/URLs; "Min N Competitor", All Brands, All Domain types | Ranked gap list by Gap score | — | — |
| **Insights** | `/insights` | Nav | metric selector, Switch axis | Dynamic headline, metric cards, model × brand matrix | — | — |
| **Shopping** | `/shopping/overview` | Nav | Shopify Fetch / CSV / Continue | Product-catalog visibility | setup/empty | Beta |
| **Actions Earned** | `/actions/earned` | Nav | content-type sub-nav | Stat cards + recommendation cards (Priority + type + Done/Decline/Todo) | "Fetching… Analysing…" | Beta |
| **Actions Owned / Impact** | `/actions/owned` `/actions/impact` | Nav | Todo/History | Recommendations / to-do list | empty states | Beta; Owned gated on competitor count |
| **Crawl insights** | `/agent-analytics/crawl-insights/overview` | Nav | Platform dropdown (8 sources) | AI-bot server-log analytics | setup/connect | — |
| **Crawlability / URL Tester** | `/agent-analytics/crawlability` | Nav | Platforms/Bot types/Bots; Reload robots.txt | "48 bots w/ restrictions"; per-bot Status; URL check | — | — |
| **Brands / Add-Edit drawer** | `/brands` | Nav / "Add brand" | Display Name, Tracked Name + aliases ("display name not used for tracking"), Advanced Regex toggle, Domains + alt domains | Adds tracked brand/competitor | skeleton | — |
| **Tags** | `/tags` | "Create tags" | — | Tag mgmt for grouping prompts | empty | — |
| **Company** | `/company` | Nav | Name/Domain; email cadence; early-access flags | Config | "Every 2 weeks · Next Fri" | opt-in |
| **Profile** | `/profile` | Nav | Description, Industry, Target markets (map), Audience distribution personas — must total 100% | Identity feeding prompt suggestions | "Saving refreshes prompt suggestions" | — |

## 2.2 Core workflow docs
- **WF1 Onboarding:** Profile identity (personas total 100%) → Brands (accept suggestions or Add brand) → Prompts→Suggested ("Suggest prompts" → Track all) → optional Shopping + Crawl-insights connect → kickoff-session banner.
- **WF2 Manage prompt:** Prompts → Add Prompt (≤2000 chars, one/line, Topic/Location/Tags) or Bulk CSV → appears Active (quota 40/50) → prompt detail analytics → Settings (Active/Topic/Location) → Archive.
- **WF3 Monitor visibility:** Overview → Ranking (leaderboard) → Insights (headline, deltas, model×brand matrix); adjust Brand/Time/Tags/Models/Topics; premium engines need upgrade.
- **WF4 Analyze chat:** Chats table → click → modal (engine+country, transcript w/ citations, fanouts + sources, View prompt, Prev/Next).
- **WF5 Source/citation:** Domains (trend/movers/types) → domain → URLs/Chats → per-URL types; Gap Analysis surfaces competitor-cited-but-not-you domains, ranked by Gap score, filter by Min N Competitor.
- **WF6 Act on recommendations:** Actions → Earned/Owned cards (Priority + type + Done/Decline/Todo); Todo → Impact/Todo; completed → Impact/History; stat cards track All/Done/Skipped/Todo.
- **WF7 Agent analytics:** Crawlability reads robots.txt → per-bot access status vs competitors; URL Tester checks any URL. Crawl insights: connect log source → AI-bot hit dashboards.
- **WF8 Manage brands/tags:** accept/decline suggestions or Add brand drawer (tracked name + aliases + regex + domains); Tags → Create → apply to prompts.

## 2.3 Workflow flowcharts (Mermaid)
```mermaid
flowchart TD
  A[Open Prompts] --> B["+ Add Prompt"]
  B --> C{Tab?}
  C -->|Add Prompt| D[Type prompt <=2000 chars, Topic + Location + Tags]
  C -->|Bulk Upload| E[Upload CSV required format]
  D --> F[Add]
  E --> F
  F --> G{Quota 40/50 ok?}
  G -->|Yes| H[Prompt Active, engines run on schedule]
  G -->|No| I[Blocked - plan limit]
  H --> J[Open prompt -> per-prompt analytics]
  J --> K[Settings: toggle Active / Topic / Location]
```
```mermaid
flowchart TD
  A[Overview / Chats table] --> B[Click chat row]
  B --> C[Chat detail modal ?chatId=]
  C --> D[Transcript + inline citations]
  C --> E[Details: Query fanouts]
  C --> F[Details: Sources -> View all]
  C --> G[Prev / Next -> adjacent chat]
```
```mermaid
flowchart TD
  A[Actions -> Earned/Owned] --> B[Recommendation cards Priority + type]
  B --> C{Decide}
  C -->|Done| D[Counted as Done]
  C -->|Decline| E[Skipped]
  C -->|Todo| F[Impact -> Todo tab]
  F --> G[Work the task]
  G --> H[Impact -> History]
```

## 2.4 Edge cases & alternate flows
Prompt quota hard cap (40/50); premium-model gating; Owned empty → needs competitors; Impact empty → needs Todo items; Suggested empty until generation triggered; async "Fetching/Analysing" states; prompt text immutable post-creation; matching uses tracked name + aliases (+ optional regex), NOT display name; audience personas must total 100%; Crawlability "0 fully open" (all 48 bots Partial); Beta surfaces + opt-in early-access flags.

## 2.5 Confirmed vs Assumptions (Features)
**Confirmed:** all routes/filters, model gating list, prompt quota, Add Prompt 2000-char + Bulk Upload, Suggested/Archived, prompt Settings modal, chat detail contents, Ranking, Fanouts, Domains + detail, Gap columns/threshold, Insights + matrix, Shopping options, Actions cards + lifecycle, Owned/Impact empties, Crawl-insight sources, Crawlability + URL Tester, Brands + Add-brand fields, Tags empty, Company fields + 6 early-access flags, Profile fields.
**Assumptions:** `/sources/urls` mirrors Domains; exact validation error messages (not triggered); whether AI Mode/Gemini/Copilot are freely selectable vs limited; admin-vs-member role differences ("Invite your team" implies roles); Impact History + suggestion output (empty in this account); Prompt Builder/Brand Perception/Agent behavior (early-access copy only).

---
---

# PART 3 — Integrations & Data Model
*All secrets/tokens redacted; logged-in email withheld.*

## 3.1 Connector / Integration table

**A. AI engines (the measured channels).** Active — ChatGPT, AI Overview (Google), Perplexity. Available — AI Mode, Gemini, Copilot. Upgrade-gated — OpenAI Search API, Qwen API, Claude Sonnet, Claude Haiku, DeepSeek API, Mistral Small/Medium. Appear in the "All Models" filter + per-chat engine badge + Performance matrix. Peec sends prompt text and receives answer + citations.

**B. Shopping (product-catalog).** Shopify (store-domain field prefilled + Fetch button; no OAuth observed), Peec CSV / Google Merchant CSV upload (required format / download example), Continue without uploading.

**C. Crawl-insights log sources.** Cloudflare (Worker) — Automated (paste API Token → "Deploy worker") or Manual; AWS CloudFront; Google Cloud CDN; Vercel; Akamai DataStream; WordPress; Webhook-Generic; File Upload; + "Request new integration". Preview fields: Total visits, Top folder, Visited URLs (URL/Folder/Bot visits per model).

**D. Robots.txt AI bots.** 48 tracked, each with bot_type (training/search/userQuery/other), Platform, Status (Partial/etc.), "Following global rules". Examples — training: GPTBot, anthropic-ai, Google-Extended, Meta-ExternalAgent, Applebot-Extended, Amazonbot, Bytespider, CCBot, cohere-ai, DeepSeekBot; search: OAI-SearchBot, Claude-SearchBot, PerplexityBot, AzureAI-SearchBot; userQuery: ChatGPT-User, Claude-User, Claude-Code, Perplexity-User, Gemini-Deep-Research, MistralAI-User; other: ClaudeBot, Claude-Web, YouBot.

**E. Peec outbound.** REST API (`/api-keys`, Pro+/Enterprise gated, Docs link, Create API Key); MCP server + Personal Access Tokens ("Connect Peec to Claude Desktop, Cursor, or any MCP client").

**F. Referral / share.** Email, LinkedIn, WhatsApp, Slack (friend gets 30% off, you earn up to ~$84–93).

**G. Embedded third-party services / telemetry (from network capture).** `img.logo.dev` (logo/favicon service, API token in URL — functional); `t.peec.ai` (PostHog-style product analytics `/i/v0/e/`); `y.clarity.ms` (Microsoft Clarity session analytics); `*.cloud.gist.build` (Gist in-app messaging/changelog, SSE); HubSpot + Google Analytics (reported in an earlier pass, not reverified).

## 3.2 Observed API surface (`https://backend.peec.ai/app/...`, all POST + JSON)
- **Bootstrap/filters:** `organizations/active-countries/get`, `model-channel-ids-for-filter/get`, `topics/prompt-counts/get`, `products/v1/filters`, `keyword-suggestions/list`, `prompts/creation-days`
- **Prompts:** `prompts/overview/get` (UI fields: prompt text, visibility, sentiment, position, mentions, volume, branding, intent, tags, location, SOV, webSearch, addedAt); ids `pr_…`
- **Chats:** ids `ch_…` (engine, location, answer markdown, sources title/host/path, query fanouts, mentions, position, features, created)
- **Fanouts:** `products/overview/query-fanouts/get` (query text, type e.g. "Shopping", occurrences)
- **Sources–Domains:** `source-domains-trend/clickhouse/get`, `sources-by-domain/clickhouse/get`, `source-domains-type-counts/clickhouse/get`, `sources-by-domain-gap-analysis/clickhouse/get`, `domains/domain-type-overrides/list`, `organizations/custom-domain-types/list`
- **Sources–URLs:** `source-urls-trend/clickhouse/get`, `sources/clickhouse/get`, `source-urls-type-counts/clickhouse/get`, `sources-by-url-gap-analysis/clickhouse/get`, `organizations/custom-url-types/list`
- **Shopping:** `products/v1/filters`

**Key structural finding:** a **ClickHouse analytical tier** (`/clickhouse/get`) is separate from the transactional endpoints — retrieval/citation/metric aggregates are served from ClickHouse.

## 3.3 Inferred entity-relationship model (Mermaid)
```mermaid
erDiagram
    ORGANIZATION ||--o{ PROJECT : owns
    ORGANIZATION ||--o{ MEMBER : has
    ORGANIZATION ||--o{ APIKEY : issues
    ORGANIZATION ||--o{ CUSTOM_SOURCE_TYPE : defines
    PROJECT ||--|| BRAND_PROFILE : has
    PROJECT ||--o{ BRAND : tracks
    PROJECT ||--o{ TOPIC : has
    PROJECT ||--o{ PROMPT : has
    PROJECT ||--o{ TAG : has
    PROJECT ||--o{ ACTION : generates
    PROJECT ||--o{ LOG_SOURCE : connects
    PROJECT ||--o{ PRODUCT : imports
    PROJECT ||--o{ BRAND_SUGGESTION : suggests
    BRAND ||--o{ BRAND_ALIAS : "tracked names"
    BRAND ||--o{ BRAND_DOMAIN : has
    TOPIC ||--o{ PROMPT : groups
    PROMPT }o--o{ TAG : tagged
    PROMPT ||--o{ CHAT : "run on engines"
    PROMPT ||--o{ QUERY_FANOUT : expands
    AI_MODEL ||--o{ CHAT : answers
    CHAT ||--o{ CITATION : contains
    CHAT }o--o{ BRAND : mentions
    CITATION }o--|| SOURCE_URL : cites
    SOURCE_URL }o--|| SOURCE_DOMAIN : "belongs to"
    SOURCE_DOMAIN ||--o| SOURCE_TYPE : "classified as"
    CHAT ||--o{ METRIC_SNAPSHOT : produces
    BRAND ||--o{ METRIC_SNAPSHOT : "measured by"
    ACTION }o--o| SOURCE_DOMAIN : targets
    ACTION ||--o{ ACTION_EVENT : "todo/done/declined"
    PROJECT ||--o{ CRAWL_VISIT : records
    CRAWL_BOT ||--o{ CRAWL_VISIT : makes
    CRAWL_BOT ||--o{ CRAWLABILITY_RULE : "robots.txt status"
    LOG_SOURCE ||--o{ CRAWL_VISIT : ingests
```

## 3.4 Known vs Inferred (Data model)
**Known:** all route paths, nav taxonomy, 13 engines + tiers, 8 log-source options + Cloudflare token/manual auth, 48 crawlability bots, Shopify+CSV import UI, 4 referral channels, REST+MCP surface, brand list + aliases/domains/mentions, brand-profile fields, prompt columns, chat modal structure, source domain/URL types, Actions cards + lifecycle, the listed `backend.peec.ai/app/...` endpoints, telemetry hosts.
**Inferred:** exact JSON body field names (read UI labels + URL paths only, not payload bodies); FK cardinalities; that metric time-series live in ClickHouse (strongly implied by `/clickhouse/get`); action status machine; that Shopify uses store-domain not OAuth.

## 3.5 Open questions
Shopify Fetch OAuth vs storefront pull; exact clickhouse JSON fields; where connector secrets are stored + failure states; AI Overview vs AI Mode distinction; HubSpot/GA presence; Webhook/File-Upload log schema; referral backend; whether keyword-suggestions/products filters are shared across Prompts + Shopping.

---
---

# PART 4 — Merged Rebuild Plan (Architecture)

## 4.1 Recommended architecture (layer-by-layer)

| Layer | Recommendation | Rationale |
|---|---|---|
| **Frontend** | React + TS SPA (Next.js App Router or Vite+React Router); TanStack Query; URL-param filter state; Recharts/visx | Dashboard-heavy, deep-linkable filtered views |
| **Backend/API** | TS (NestJS) or Python (FastAPI) modular monolith, REST/JSON gateway | Mirrors single `/app` backend; fast to build, splittable later |
| **Transactional DB** | PostgreSQL (orgs, projects, brands, prompts, chats, actions, config) | Relational integrity, tenant scoping |
| **Analytical DB (OLAP)** | ClickHouse (citation/retrieval/mention events, metric time-series) | Confirmed `/clickhouse/get` tier; columnar aggregation |
| **Auth & multi-tenancy** | JWT/session + org-scoped RBAC; every row keyed by `organization_id` (RLS/middleware) | Org→project→brand confirmed |
| **Media/file storage** | S3-compatible (CSV uploads, exports, cached logos) | Bulk upload + File-Upload connector + exports |
| **Workers/queues** | Temporal (or BullMQ/Celery+cron): prompt-run scheduler, answer ingest/parse, log ingest, metric compute, suggestion refresh, robots.txt crawler | Core engine + riskiest subsystem |
| **Connector layer** | Adapter interface per family (AI engines, Shopify/CSV, log sources, robots.txt); secrets in vault | Isolates flaky third parties |
| **Logging & monitoring** | Structured logs, OpenTelemetry, Sentry, per-connector health/last-run/failure dashboards | Connector failure states are first-class |
| **Outbound** | Public REST API (Pro+ gated) + MCP server w/ PATs | Confirmed outbound surface |

```mermaid
flowchart TB
  subgraph Client
    UI[React SPA - dashboard + filters]
  end
  subgraph Edge
    GW[API Gateway - REST /app, authz, tenant scope]
  end
  subgraph Services
    APP[Core App Service]
    SCHED[Scheduler / Orchestrator - Temporal]
    ING[Answer Ingest & Citation Parser]
    METR[Metric Compute - rollups]
    LOGI[Log Ingest]
    CRAWL[robots.txt Crawler]
  end
  subgraph Connectors
    AIE[AI Engine Adapters]
    SHOP[Shopify + CSV]
    LOGS[CF Worker/CloudFront/GCDN/Vercel/Akamai/WP/Webhook]
  end
  subgraph Data
    PG[(PostgreSQL)]
    CH[(ClickHouse OLAP)]
    OBJ[(Object Store)]
    VAULT[(Secrets Vault)]
  end
  UI --> GW --> APP
  APP --> PG
  APP --> CH
  APP --> OBJ
  SCHED --> AIE --> ING
  ING --> PG
  ING --> CH
  METR --> CH
  SCHED --> METR
  LOGS --> LOGI --> CH
  CRAWL --> PG
  SHOP --> APP
  Connectors --> VAULT
  APP -->|public REST + MCP| EXT[Claude Desktop/Cursor]
```

## 4.2 API contract (grouped; **[OLAP]** = ClickHouse-backed)
- **Auth/org:** `POST /auth/login|logout`, `GET /me`, `GET/PATCH /organizations/:orgId`, `GET/POST /organizations/:orgId/members`, `GET/POST/DELETE /organizations/:orgId/api-keys`, `GET/POST/DELETE /me/pats`
- **Projects/brands:** `GET/POST /projects`, `GET/PATCH /projects/:id`, `GET/PATCH /projects/:id/profile`, `GET/POST /projects/:id/brands`, `PATCH/DELETE /brands/:id`, `GET /projects/:id/brand-suggestions`, `POST /brand-suggestions/:id/accept|dismiss`
- **Prompts/topics/tags:** `GET /projects/:id/topics`+`/topics/prompt-counts`, `GET /projects/:id/prompts/overview` [OLAP], `POST /prompts`, `POST /prompts/bulk-upload`, `GET/PATCH /prompts/:id`, `POST /prompts/:id/archive`, `GET /projects/:id/prompt-suggestions`+`/keyword-suggestions`, `POST /prompt-suggestions/track-all|reject-all`, `GET/POST/PATCH/DELETE /tags`
- **Chats:** `GET /projects/:id/chats` [OLAP], `GET /projects/:id/chats/kpis` [OLAP], `GET /chats/:id`
- **Sources:** `GET /projects/:id/sources/domains|urls` [OLAP] (+ `/trend`, `/type-counts`, `/movers`), `GET /sources/domains/:id` [OLAP], `GET/POST /projects/:id/custom-domain-types|custom-url-types|type-overrides`
- **Gap/fanouts/insights/metrics:** `GET /projects/:id/gaps/domains|hosts|urls` [OLAP], `POST /gaps/:sourceId/bookmark`, `GET /projects/:id/fanouts` [OLAP], `GET /projects/:id/insights` [OLAP], `GET /projects/:id/insights/matrix` [OLAP], `GET /projects/:id/metrics/timeseries` [OLAP], `GET /projects/:id/ranking` [OLAP]
- **Actions/agent analytics:** `GET /projects/:id/actions?kind=earned|owned`, `POST /actions/:id/status`, `GET /projects/:id/actions/impact?tab=todo|history`, `GET/POST /projects/:id/log-sources`, `GET /projects/:id/crawl-insights/overview` [OLAP], `GET /projects/:id/crawlability`, `POST /projects/:id/crawlability/reload|url-tester`
- **Shopping/integrations/referrals:** `GET /projects/:id/shopping/overview` [OLAP], `POST /projects/:id/shopping/shopify|csv`, `GET /projects/:id/products/filters`, `GET /integrations/models`+`/model-channel-ids`, `GET/POST /referrals`

## 4.3 Database schema (consolidated)

**Transactional (PostgreSQL):**
`organizations`(id, name, billing_plan[trial/pro/enterprise], active_countries[]) · `members`(id, org_id, user_id, role[owner/admin/member]) · `projects`(id, org_id, company_name, domain, email_cadence, feature_flags jsonb) · `brand_profiles`(id, project_id, description, industry, adjectives[], products jsonb, personas jsonb, target_markets jsonb, audience_distribution jsonb — sum=100) · `brands`(id, project_id, is_own, color, display_name, mentions_cache) · `brand_aliases`(id, brand_id, tracked_name, regex_enabled) · `brand_domains`(id, brand_id, domain, is_primary) · `brand_suggestions`(id, project_id, name, domain, mentions, status[pending/accepted/dismissed]) · `topics` · `tags` · `prompts`(id pr_, project_id, topic_id, text, intent, branding, location, volume, status[active/suggested/archived], added_at) · `prompt_tags` · `ai_models`(id, name, channel_id, tier[active/available/upgrade]) · `project_models` · `chats`(id ch_, project_id, prompt_id, model_id, location, answer_md, position, features[], created_at) · `query_fanouts`(id, chat_id, query_text, type, occurrences) · `source_domains`(id, domain, type[Editorial/Corporate/UGC/Reference/Institutional/Other], type_override) · `source_urls`(id, domain_id, url, host, type[Listicle/Category/Homepage/Article/Other], type_override) · `custom_domain_types`/`custom_url_types` · `actions`(id, project_id, kind[earned/owned], priority[high/med/low], content_type, target_url, suggestion_text, status[pending→todo→done/declined]) · `action_events` · `products`(id, project_id, external_id, title, attrs jsonb, source[shopify/csv]) · `log_sources`(id, project_id, platform, auth_mode, secret_ref, status[connected/error/pending], last_run_at) · `crawlability_rules`(id, project_id, bot, bot_type[training/search/userQuery/other], platform, robots_status[allowed/partial/blocked], checked_at) · `api_keys` · `personal_access_tokens` · `referrals`

**Analytical (ClickHouse):**
`citation_events`(project_id, chat_id, source_url_id, domain_id, model_id, brand_id, retrieved_at Date, cited Bool) · `mention_events`(project_id, chat_id, brand_id, model_id, sentiment, position, is_own, occurred_at Date) · `metric_snapshots`(project_id, brand_id, model_id, metric∈{visibility,sov,sentiment,position,mentions,citation_rate,retrieved}, resolution[D/W/M], bucket_date, value) — time-series design: `ReplacingMergeTree` keyed on (project, brand, model, metric, resolution, bucket), materialized-view rollups per resolution, partition by month for idempotent recompute · `crawl_visits`(project_id, bot, model, url, folder, visited_at)

*Split rationale:* config/entities in Postgres (integrity + cheap list caches); high-volume append-heavy citation/mention/metric facts in ClickHouse (confirmed by `/clickhouse/get`).

## 4.4 Frontend structure
Route tree matches observed `/`, `/ranking`, `/chats`, `/prompts(/:id)`, `/query-fanouts`, `/sources/domains(/:id)`, `/sources/urls`, `/sources/gaps`, `/insights`, `/shopping/overview`, `/actions/earned|owned|impact`, `/agent-analytics/*`, `/profile`, `/brands`, `/tags`, `/company`. Modals are URL-param driven (`?addPrompt`, `?chatId=`).
**Shared components:** GlobalFilterBar, MetricCard, TimeSeriesChartCard, MoversListCard, BreakdownBars, DataTable, PerformanceMatrix, DetailDrawer/Modal, RecommendationCard, OnboardingBanner/EmptyState, SettingsForm w/ sticky Save, Breadcrumbs, SecondaryLeftPanel, RightRail, ShareModal.
**State:** server-state via TanStack Query keyed by resource+filters; client filter state lives in URL search params (brand/time/tags/models/topics/sort/page) as the single source of truth → deep-linkable; thin session/context provider for current org/project + feature flags + plan tier.

## 4.5 MVP plan

| Milestone | Ships |
|---|---|
| **M0 Foundations** | Auth, org/project/brand model, tenant scoping, brand profile, Postgres schema, UI shell + filter bar |
| **M1 Prompts & one engine** | Topics, prompts CRUD + quota, Add Prompt/bulk CSV, one engine adapter (Perplexity — clean citations), scheduler stores chats |
| **M2 Measurement core** ⚠️ | Citation parser + mention/sentiment/position → ClickHouse events; metric compute → snapshots; Overview + Ranking + Chats. **The crux.** |
| **M3 Sources & gaps** | Domains/Hosts/URLs, trends, movers, types + overrides, Gap analysis, Fanouts |
| **M4 Insights & multi-engine** | ChatGPT + AI Overview adapters, Insights + model×brand matrix, time-range, model filter + plan gating |
| **M5 Actions** | Earned/Owned recommendations, lifecycle, Impact |
| **M6 Agent analytics** | Log-source connectors (Cloudflare Worker + File-Upload first), crawl insights, robots.txt crawler + crawlability |
| **M7 Shopping + platform** | Shopify/CSV ingest, Shopping overview; public REST API + MCP; referrals |

**MVP cut line = M0–M3** (define → run one engine → measure → sources/gaps = the full core loop). Everything from M4 is "later."

**Stack:** React+TS+Vite/Next + TanStack Query + Recharts; NestJS or FastAPI; PostgreSQL + ClickHouse; Temporal (durable, rate-limit-aware orchestration of flaky AI calls); S3-compatible storage; OTel + Sentry + connector-health board.

**Hardest/riskiest = the AI-engine querying + citation parsing + metric pipeline.** De-risk: adapter interface per engine, start with the cleanest-citation engine, make engines individually toggleable; golden-set regression tests on captured answers; store raw `answer_md` and recompute metrics idempotently (ReplacingMergeTree + materialized views) so metrics are auditable; central scheduler with per-engine concurrency/rate/cost budgets.

## 4.6 Main workflow (Mermaid)
```mermaid
flowchart LR
  A[Define prompts + topics/tags/location] --> B[Scheduler runs prompts x AI engines x locations]
  B --> C[Capture chats: answer + citations + fanouts]
  C --> D[Parse: mentions, sentiment, position, sources]
  D --> E[Compute metrics Visibility/SOV/Sentiment/Position]
  E --> F[Measure vs competitors: Ranking, Insights, Sources]
  F --> G[Gap analysis + Recommended actions]
  G --> H[Act: Earned/Owned]
  H --> A
```

## 4.7 Consolidated Confirmed / Inferred / Recommendation / Open

**Confirmed:** product measures brand visibility in AI engines; routes/pages as listed; metrics Visibility/SOV/Sentiment/Position/Mentions (+ citation/retrieval rates, gap score); hierarchy Org→Project/Brand→Competitors; ids `pr_`/`ch_`/`kw_`; POST/JSON backend + separate ClickHouse tier; engine tiers Active/Available/Upgrade; prompt quota /50; presets greyed on trial; 393 distinct / 848 total fanouts; 48 crawlability bots; connector families (engines, Shopify+CSV, 8 log sources, robots.txt bots, REST+MCP, referral 4 channels); tracked-name (not display-name) matching; personas total 100%.
*Conflicts reconciled:* "Top 7 Brands" is a table cap vs 8 tracked brands total; domain-type taxonomy = superset (Editorial/Corporate/UGC/Reference/Institutional/Other + custom); "AI Overview" vs "AI Mode" treated as two separate Google channels pending confirmation.

**Inferred:** scheduler cadence (daily/periodic); Postgres caches vs ClickHouse history split; sentiment/position via answer parsing; connector secrets in a vault w/ health tracking; plan tiers gate engines/quota/time-range/API.

**Recommendation (our design, not Peec fact):** Postgres+ClickHouse; Temporal; adapter-per-connector; proper REST verbs (Peec uses all-POST); URL-param filter state; ReplacingMergeTree + materialized views for auditable metrics; store raw `answer_md`; start MVP on cleanest-citation engine; first-party analytics for privacy.

**Open questions:** Shopify Fetch OAuth vs storefront pull; exact clickhouse JSON field shapes; connector secret storage + failure-state UX; AI Overview vs AI Mode; HubSpot/GA presence; Webhook/File-Upload log schema; referral backend; whether keyword-suggestions/products filters are shared across Prompts + Shopping.

---
---

# Appendix A — Can we replicate Peec's UI / workflows from this doc?

| Aspect | Reproducible from this doc? | Notes |
|---|---|---|
| **User workflows / logic** | ✅ Fully | Every flow, input, validation, state, and transition is documented (Part 2). |
| **Information architecture / routes** | ✅ Fully | All routes, nav grouping, tabs, modals (Part 1). |
| **Data model / API shape** | ✅ Functionally | Entities, relationships, endpoint paths, field names (Part 3). Exact JSON bodies inferred, not captured. |
| **UI layout / component structure** | ✅ Structural | What's on each screen and how it's arranged + reusable components. Enough to build an original, equivalent UI. |
| **Exact visual design (pixel-perfect)** | ⚠️ Partial only | No CSS/tokens/fonts/icon assets/component source captured. Screenshots exist for only a few screens. A byte-for-byte clone is not possible from this doc — and would be trade-dress risky anyway. |

**Recommendation for ClerAEO:** build an **original** UI that mirrors the documented *patterns and IA*, not a visual clone. This doc is sufficient to spec and build a functionally equivalent product.

**Time-sensitive note:** analyst access to the live Peec app is tied to a logged-in trial session and will expire. If higher visual fidelity is wanted (per-screen screenshots, exact spacing/colors), capture it **while the login is still active** — it cannot be recovered from this document later.

---

*End of record. Read-only teardown; no data in the subject app was modified. Companion per-report `.docx` files (00–03) from an earlier run also exist in the parent Competitive Intelligence folder.*
