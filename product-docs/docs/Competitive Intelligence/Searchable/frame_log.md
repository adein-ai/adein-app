# Searchable — Frame Log (evidence record)

Source: two screen recordings by **Chris Donnelly** (Searchable), 2026-07-19.
- `main.mov` — 14 m 21 s, 2702×1440, product walkthrough. Loom-style: webcam bubble top-right, **burned-in captions** bottom-centre.
- `onb.mov` — 2 m 42 s, 2702×1440, signup + onboarding. No webcam; clean full-screen capture.

Demo workspace: **specialized.com** (Specialized, bike brand). Onboarding demo brand: **plumgoodness.com** (Plum Goodness, India beauty brand).
Screenshots referenced below live in `./screenshots/`.

> All observations are visual. **No network/API traffic was observable** (video only). Audio narration was NOT transcribable (no speech-to-text available) — caption text quoted below is read from burned-in on-screen captions.

---

## A. Global shell & navigation (observed across nearly every frame)

**Top-left:** workspace/project switcher — `specialized.com` with a pin icon and chevron.
**Two primary tabs directly under it:** `Dashboard` | `Agent`.

**Left sidebar, grouped with small-caps section labels:**
- **Analytics** — `AEO Insights`, `Shopping`, `LLM Analytics` (with a green **New** badge), `Traffic`
- **Prompts** — `Your Prompts`, `Prompt Research`
- **Actions** — `Content`, `Opportunities`
- **On Page** — `Site Health`, `Issues`
- (bottom) `Knowledge Base`
- **Footer:** user card — avatar, `Chris Donnelly`, email, chevron

**Top-right global controls:** `Cohort 4` badge, `Learn` (grad-cap icon), `Export` button. In some views also `Refresh`, `Usage`.

**Filter bar** (below tabs, on analytics views): `Specialized ▾` (brand), `Last 7 Days ▾`, `Daily ▾`, then right-aligned `Refresh`, `Unbranded` toggle, `All Models ▾`, `All Topics ▾`, `Locations ▾`.

**Tab strip inside AEO Insights:** `Visibility` · `Mentions & Citations` · `Sentiment` · `Sources` · `Topics` · `Query Fanout` · `Location`.

**Routes observed in the address bar (confirmed):**
- `app.searchable.com/ai-search-insights?tab=visibility`
- `…/ai-search-insights?tab=mentions`
- `…/ai-search-insights?tab=sentiment`
- `…/ai-search-insights?tab=sources`
- `…/ai-search-insights?tab=topics`
- `…/ai-search-insights?tab=query-fanout`
- `…/ai-search-insights?tab=location`
- `…/ai-search-insights?tab=sources&domain=tomsguide.com&url=…`
- `app.searchable.com/prompts`
- `app.searchable.com/prompts-research?generate=1`
- `app.searchable.com/shopping?tab=brands` · `?tab=products` · `?tab=prompts`
- `app.searchable.com/traffic` (LLM Analytics)
- `app.searchable.com/agent`
- `app.searchable.com/signup/select-plan?projectId=…&workspaceId=…&brandName=Plum+Goodness&websiteUrl=https%3A%2F%2Fplumgoodness.com`

---

## B. Onboarding flow (onb.mov) — the headline finding

Timeline: marketing site → signup (0–18 s) → user browses plumgoodness.com (44–62 s) → **product onboarding 63 s → 158 s (~95 s total, 6 steps)**.

| # | Screen | Copy | Controls | Screenshot |
|---|---|---|---|---|
| 0 | Marketing site | "Visibility & Analytics from AI Search — **and the actions to drive growth**. Capture millions of clicks from customers discovering new products and brands through 🔮 Perplexity" | Start for free / Book a demo | — |
| 1 | Create your account | Sign up with Google; First name, Last name, Email, Password. Right panel: customer testimonial + a dense wall of user avatars (social proof) | — | `onb_01_create_account.jpg` |
| 2 | Google OAuth | Standard Google "Choose an account" → "Sign in to Searchable" consent | — | `onb_02_google_oauth.jpg` |
| 3 | **What's your website URL?** | "We'll use this to generate your first AI visibility report." | Single input, `Continue` (full-width dark), `Back` (plain text) | `onb_03_website_url.jpg` |
| 4 | **What's your brand called?** | "This is how we'll refer to your brand in prompts and reports." | Input **pre-filled/auto-detected from the URL**; green confirmation chip; `Continue`, `Back` | `onb_04_brand_name.jpg` |
| 5 | **A few details about your brand** | "We'll use these to tailor prompts, competitors, and content." | **Brand reach** as 5 lettered cards **A–E** (keyboard-shortcut affordance): A Global / B Primary market + international reach / C Nationwide / D Regional / E Local — each with a one-line explainer. Then **Primary location** (searchable country select w/ flag icons) and **Language** (select w/ flag icons) | `onb_05_brand_details.jpg`, `onb_06_brand_details_country.jpg`, `onb_07_brand_details_language.jpg` |
| 6 | **Scanning website** | Animated pixel-grid loader (red/dark squares) | — | `onb_08_scanning_website.jpg` |
| 7 | **Who are your competitors?** | "List your 3 main competitors (up to 5 total)" | **Auto-suggested competitor chips with favicons** (mamaearth.in, thedermaco.com, beminimalist.co, dotandkey.com, mcaffeine.com, buywow.in, earthrhythm.com, drsheths.com) + a refresh/regenerate icon. Click a chip → it fills a row below. 3 filled rows each w/ favicon + `× Remove`; 2 further rows labelled `Optional`. `Continue`, `Back` | `onb_09_competitors_suggested.jpg`, `onb_10_competitors_selected.jpg` |
| 8 | **Running your first report** | Branded card showing the detected brand (Plum Goodness logo + domain). Copy explains the report is generating and that they'll track how the brand appears "across ChatGPT, Perplexity, Claude and more." | `Go to dashboard` | `onb_11_running_first_report.jpg` |
| 9 | **Choose your plan** | "Start a 14-day trial for free, no risk. Cancel anytime." | See pricing table below. Also a `Product Tour — See How Searchable Works` card with `▶ Watch Video` | `onb_12_choose_plan.jpg` |

**Critical sequencing observation:** the plan/paywall appears **AFTER** the first report is already running and after the user has seen "Go to dashboard" — i.e. value is demonstrated before payment is requested.

**Onboarding UI characteristics:** single question per screen; centred single column; very large whitespace margins; no sidebar/chrome during onboarding; thin progress line at the very top of the viewport; consistent `Continue` (full-width, dark, high-contrast) + `Back` (plain text, low emphasis) pairing on every step; no step counter text visible.

### Pricing (from `onb_12_choose_plan.jpg`) — confirmed
Toggle: `Monthly` | `Yearly — Save 20%`

| | **Pro** | **Scale** (badged **Popular**, terracotta) | **Enterprise** |
|---|---|---|---|
| Price | **$125** /per month | **$400** /per month | **$999** /per month |
| Tracked prompts | 100 | 500 | 1250 |
| Projects | 1 | 10 | Unlimited |
| Countries per project | Unlimited | Unlimited | Unlimited |
| CTA | Start Free Trial (dark) | Start Free Trial (terracotta) | Get Started (dark) |
| BASE | 3 platform icons, `Daily` badge | same | same |
| Available add-ons | 6 platform icons | 6 | 6 |
| Unlimited users | ✓ | ✓ | ✓ |
| MCP integration | ✓ | ✓ | ✓ |
| White-label reports | ✗ | ✓ | ✓ |
| API access | ✓ | ✓ | ✓ |
| Priority support | ✗ | ✗ | ✓ |
| Dedicated CSM | ✗ | ✗ | ✓ |

Metering is on **tracked prompts** and **projects**; countries are unlimited on every tier. **MCP integration is on all tiers.**

---

## C. Product surfaces (main.mov)

### C1. AEO Insights → Visibility (`?tab=visibility`)
- Huge headline metric: **Visibility Score 24.7%** with **+24.4%** delta in green, above a soft red/pink **gradient-filled area chart**.
- With `Unbranded` toggle on, the same metric reads **11.1% +11.5%** — a branded/unbranded switch.
- **Rankings** table (right): #, Brand (w/ favicon), Visibility, SOV, Sentiment. Rows: Specialized, Giant, Cannondale, Trek Marlin, Trek Bikes, Canyon, REI Co-op, Aventon, Lectric eBikes, Rad Power Bikes.
- Bottom row of cards: **Avg Position** (ranked list w/ change deltas) and **Avg Share of Voice 15.3% +6.8%** rendered as a **multi-colour donut/ring chart**.
- Screenshots: `app_06_visibility_tab.jpg`, `app_07_visibility_score_chart.jpg`, `app_08_avg_position_share_of_voice.jpg`.

### C2. Decision Journey + Position Distribution
- **Decision Journey**: a 3-band **funnel chart** — `Learn (TOFU)` 6.2%, `Consider (MOFU)` 35.8%, `Purchase (BOFU)` 36.2%, each band a different tint with a label + description.
- **Position Distribution**: brand × position (P1…P5+) **heatmap table**, cells tinted red/pink by magnitude, brands down the left with favicons.
- Caption: *"ah, middle of funnel, so consideration, and bottom of funnel purchase."* / *"breakdown. Position distribution is how often you're coming up in position one."*
- Screenshots: `app_09_decision_journey_funnel.jpg`, `app_10_position_distribution.jpg`.

### C3. Mentions & Citations (`?tab=mentions`)
- List of individual AI responses (questions). Each row: the question text, then per-model columns with **green ✓ / red ✗ chips** for Mentioned and Cited, model favicon cluster, relative timestamp ("1d ago"), `Details` link.
- Filter control `Mentioned & Cited ▾` opens options: **Mentioned**, **Cited**, **Mentioned, Not Cited**, **Cited, Not Mentioned**, **Not Mentioned**. Plus `Group Prompt`, `Search prompts`, `Export`.
- Caption: *"48% of the time for Specialized, very useful"*, *"let's say mentions and cited, so this is going to pull back all the…"*
- Screenshots: `app_11_mentions_and_citations.jpg`, `app_12_mentions_filter_dropdown.jpg`.

### C4. Response detail drawer
- Right-side drawer over the list. Header: the prompt (e.g. *"Specialized Turbo e-bike tech explained"*, *"E-bikes with best real-world battery performance"*), model badge (ChatGPT), country flag, date.
- Body: the **full AI answer rendered as markdown**, with **brand names inline-highlighted** (green pill for own brand, other tints for competitors) so you can see exactly where you appear in the text.
- Right rail `Details`: `Mentioned Yes, not cited` status, list of brands present (Specialized, Trek, Giant, RadPower, Yamaha Power Assist Bicycles, Aventon), a **Fanout** section, and cited source cards with favicons + titles.
- Caption: *"and you can click here to highlight the brands, and so you can see…"*, *"it's not got the top mention, and it's not…"*
- Screenshots: `app_04_llm_answer_brand_highlight.jpg`, `app_13_response_detail_drawer.jpg`.

### C5. Sentiment (`?tab=sentiment`)
- **Brand Perception**: a **semicircular gauge** reading **76**, red→green arc.
- Beside it, a **narrative paragraph with inline colour-coded phrases** — green for strengths (*"engineering, ride quality, and innovation"*, *"flagship bikes like the Tarmac and Stumpjumper"*), red for weaknesses (*"aggressive premium pricing"*, *"customer service is inconsistent"*). Reads like an analyst summary, not a chart.
- **Sentiment Score 74.2 −0.2** with a row of **green vertical bars** (per-period bar chart).
- **Head-to-Head**: own **25%** vs `Giant` **11%**, with a red/blue **stacked horizontal bar**.
- Caption: *"If you go into sentiment, you can see how the LLM actually perceives you"*, *"your brand, and being positively viewed does have a positive effect on coming up"*
- Screenshot: `app_14_sentiment_brand_perception.jpg`.

### C6. Source Sentiment drawer
- Breadcrumb `AEO Insights › Sentiment › Source Sentiment`. Header `🟢🟠🔵 3 Platforms`.
- Four KPI tiles: **Positive 20 sources**, **Neutral 5 sources**, **Negative 4 sources**, **Total 29 across 3 platforms**.
- **Claims** table — *"21 claims about Specialized"*: #, Claim (bold claim + supporting sentence), Sentiment chip (Positive/Negative), Platform (model favicon), Source (domain link, e.g. bestbikebrands.com).
- Caption: *"and so you can look into the sources that are driving positive or negative"*, *"and obviously nowadays, Reddit, YouTube, Trustpilot are all the key sources of"*
- Screenshot: `app_15_source_sentiment_claims.jpg`.

### C7. Sources (`?tab=sources`)
- **Multi-line time-series** of top domains (several coloured lines).
- **Content Type** breakdown table with badges: Tool Guide, Ranked List, YouTube Video, Comparison, How To Guide, Reddit Thread, Review, Guide, Social Other, Facebook Post — each tagged `Owned` / `Earned` / `Social` and with Count / Growth / Content columns.
- Source list table: domain + full URL, Source Type, Content Type, Used, Growth, Content.
- **Domain drill-down** (`?tab=sources&domain=…&url=…`): page title (*"The best electric bikes of 2026: expert tested and rated | Tom's Guide"*), `Sources 260` area chart, `Sources by Model 1.0` bar, and the list of answers that cited it.
- **Page detail drawer**: shows the **scraped page content** itself (club benefits, member features, newsletters…) with a `Details` rail (Brand, Sentiment, Mentioned/Not mentioned, T&Cs, Privacy Policy, Facebook links).
- Caption: *"source is the most important part of the tool, in my opinion."*, *"this is an editorial. It's the best electric bikes of 2026."*
- Screenshots: `app_16_sources_content_types.jpg`, `app_17_source_page_detail.jpg`, `app_18_source_domain_drilldown.jpg`.

### C8. Topics (`?tab=topics`)
- **Topic Rankings**: green-tinted **heatmap grid** (topics × competitors, numeric cells).
- **Topic Distribution**: a **TREEMAP** — rectangles sized by share and tinted green: Electric Bikes 26.7%, The Compatibility with Bik… 26.2%, Electric Bike Perfo… 26.7%, Gravel Bikes, High Performance 30.0%, Performance Rate 25.2%.
- Topic list below: each topic row with a `Leading` badge and a horizontal strip of **competitor brand avatars** showing who ranks on that topic.
- Caption: *"if I go into topics, you can see here the different topics and how"*, *"So mountain bikes, you can see that you're stacking up against your competitors"*
- Screenshots: `app_22_topics_treemap.jpg`, `app_23_topic_rankings.jpg`.

### C9. Query Fanout (`?tab=query-fanout`)
- Table: Prompt, `Query Count`, `Avg/est Execution`, `Most Transformations`. Rows are the underlying sub-queries the engines run (e.g. "Affordable electric bikes under $2000", "Best electric bikes for beginners", "Specialized Turbo electric bikes review").
- Caption: *"Now, Query Fanout is part of through…"*
- Screenshot: `app_24_query_fanout.jpg`.

### C10. Location (`?tab=location`)
- **World choropleth map**, countries tinted orange by intensity, with markers.
- Region table: Canada 34.4%, United Kingdom 27.7%, United States 27%, Berlin Germany 0% — columns Visibility / Change.
- Caption: *"Location. So you can look at, I could look at Canada,"*
- Screenshot: `app_25_location_map.jpg`.

### C11. Your Prompts (`/prompts`)
- Table of tracked prompts with per-model metric columns and topic tags on the right (colour-coded: "Active and Fitness Bike Categories", "Advanced Trail and Enduro Guides", "Best Accessories and Component Up…", "Bicycle Component Upgrades and…").
- Header note: *"the specialized.com configuration includes 756 visibility prompts across 82 topics, which are run daily."* → **756 prompts / 82 topics, run daily** (confirmed on-screen text).
- `Go to Prompt Research` button, `Filter`, `Columns`, `Last 30 days`, `Usage`.
- Prompt detail modal: title, date, Rankings table (Brand, Visibility, SOV, Sentiment, Avg Position), Visibility chart, `Mention Sources` / `Citation Sources` panes, and a colour heatmap grid.
- Screenshots: `app_02_your_prompts_list.jpg`, `app_03_prompt_detail_rankings.jpg`, `app_05_prompt_detail_heatmap.jpg`.

### C12. Prompt Research (`/prompts-research`)
- Large worksheet-style table of candidate prompts, rows tinted green, with `All topics`, `Add topic`, `Columns`, `Filter`, search, and status filters `Active` / `Proposed` / `Archived`. Right column shows topic chips.
- **`Generate Prompts & Topics`** opens a 3-tab modal:
  - **Your brand** — "Choose from your existing topics, pick from suggested topics based on your brand, or add new ones manually." Panels: Your brand / Seed Research / Competitors; Suggested topics; Manual entry; a Tips list. **Callout: "Google Search Console connected: Topic suggestions are enriched with the queries your site already ranks for."**
  - **Competitors** — checkbox list of competitors (Giant, Cannondale, Canyon, Aventon, Life EV, Life Electric Vehicles) → `Suggest topics`.
  - **Review generated prompts** — buckets **Selected · Active**, **Unselected · Proposed**, **Discard**, each explained, with counts and a progress bar.
- Caption: *"If I click Generate Prompts, it's now going to take 20 to 30 seconds"*
- Screenshots: `app_30_prompt_research.jpg`, `app_31_generate_prompts_from_brand.jpg`, `app_32_generate_prompts_from_competitors.jpg`, `app_33_review_generated_prompts.jpg`.

### C13. Shopping (`/shopping`)
- Sub-tabs: `Brands & Merchants` · `Products` · `Prompts`.
- **Product Share of Voice 13.5%** as a thick **multi-colour donut**; `Top Competitors` ranked list w/ favicons, Share %, and counts (specialized.com, Trek Bikes, Cannondale, Aventon, Giant, Canyon, Lectric Ebikes, Velotric). Also `Shopping Visibility` and `Vendor Share` panes.
- **Products**: card grid with **real product images**, product name, **star ratings**, review counts, occurrences (e.g. Lectric XP Lite 2.0, RidiUp Roadster V3, Lectric XP 3.0, Velotric Discover 2, Aventon Soltera 2.0, Marcio Motor Drift-E).
- **Product Categories** table: Category, Products, Occurrences, Avg Rating, Top Vendor (Electric Bikes 927/1653, Mountain Bikes 740/1200, Gravel Bikes 384/822…).
- Screenshots: `app_26_shopping_share_of_voice.jpg`, `app_27_shopping_products.jpg`, `app_28_shopping_categories.jpg`.

### C14. LLM Analytics / Traffic (`/traffic`) — badged **New**
- Sub-tabs: `Overview` · `Topics` · `Pages` · `Sources` · `Directions` · `Visitors` · `Logs` · `Setup`.
- KPI row: **AI Citations 60.8K +5.4K**, **AI Topics 11.6K +1.4K**, **AI Referrals 259**, **% AI Referrals 0.2%**. Toggle `Sitemap Only`.
- Single-line time-series; `Pages` and `Referrers` tables below (referrer `chatgpt.com`).
- Empty state observed too (all zeros, blank chart placeholder).
- Caption: *"And then LLM analytics, new on the tool."*
- Screenshot: `app_29_llm_analytics.jpg`.

### C15. Agent (`/agent`)
- Hero: **"Let's turn specialized.com's search data into wins."** with a large chat input, `Set up your agent`, and **suggested prompt chips** (*"Why does AI trust canyon.com over us?"*, *"Why is Trek Roscoe 7 fast in Hardtail Mount…"*, *"What is AI missing about Artichoke Luxe Joinery?"*, *"Which prompts expand product surface?"*).
- Left rail: `New Chat` + `History` of prior analyses (long list of saved analysis titles).
- **Agent output is a structured analyst report**, not a chat blob: prose findings with **bolded key claims**, then tables — e.g. *"Highest-frequency fan-out prompts to add"* (Priority / Query fan-out prompt / Intent / Why track it) and *"High-impact gravel sources"* (Source / Domain / Cited / Content / Usage) with priority colour dots.
- Caption: *"So you run the prompt and you can see it's come out with this"*
- Screenshots: `app_19_agent_home.jpg`, `app_20_agent_fanout_analysis.jpg`, `app_21_agent_competitor_analysis.jpg`.

### C16. Agency / multi-client model
- Workspace switcher lists many client projects: 1-800-Flowers, 247 Digital, 303 Demo, andrewthomasblake.com, Avani Beauty, Box Office, Coach, Crowbar… with `View all projects` and `+ New Project`.
- Two tabs in that switcher: **`Projects`** and **`Pitches`**.
- A pitch workspace shows a persistent banner **"Viewing Pitch for Artichoke"** with a `Draft` chip, plus a left panel **"Convert this pitch to a client"** and a **`Convert to Client`** button in the top bar.
- Caption: *"different projects and therefore are able to use the tool really as an amazing…"*, *"And to deliver value to your customers."*
- Screenshots: `app_34_agency_pitch_view.jpg`, `app_35_workspace_projects_pitches.jpg`.

---

## D. Visual / information-design observations (for the "infographic-strong, less content" goal)

- **One hero metric per view**, set very large (Visibility Score 24.7%), with a coloured delta chip immediately beside it. The number is the headline; the chart is support.
- **Chart vocabulary is deliberately varied and fit-to-purpose**, not one chart type reused:
  - gradient **area chart** → trend over time
  - **donut/ring** → share of voice composition
  - **funnel** → decision journey (TOFU/MOFU/BOFU)
  - **heatmap tables** → position distribution, topic rankings (colour encodes magnitude so you scan, not read)
  - **treemap** → topic distribution (size + colour)
  - **semicircular gauge** → brand perception score
  - **stacked horizontal bar** → head-to-head
  - **choropleth map** → geography
  - **vertical bar series** → sentiment over time
- **Colour is semantic and consistent**: green = positive/own-brand/leading, red/terracotta = negative/attention, neutral greys for chrome. The accent/brand colour is a warm terracotta used sparingly (Popular plan badge, primary chart fill).
- **Favicons everywhere** as identity anchors — every brand, domain, competitor and model is shown with its favicon, so tables are scannable without reading text.
- **Status is encoded as chips, not prose** — green ✓ / red ✗ for Mentioned/Cited, `Leading` badges, `Owned`/`Earned`/`Social` tags, Positive/Negative sentiment pills.
- **Prose appears only where it adds interpretation**, and even then it is **colour-annotated inline** (the Brand Perception paragraph highlights strengths green and weaknesses red). This is the clearest "less content, more infographic" pattern in the product: the narrative *is* the visualization.
- **Drawers over navigation** — detail opens in a right-side drawer/overlay rather than a page change, keeping context.
- **Dense but not cluttered** — tables carry many columns, but whitespace, light row separators, and small-caps section labels keep hierarchy legible.
- **Onboarding inverts the density**: near-empty screens, one decision each, huge margins — maximum focus during setup, maximum density once the user is productive.

---

## E. Evidence gaps (what the video could NOT show)

- No network/API traffic → **no endpoint paths, request/response schemas, or field names**.
- No settings/admin screens, no user/role management, no billing management UI beyond plan selection.
- No error or validation states (nothing failed on camera).
- `Content`, `Opportunities`, `Site Health`, `Issues`, `Knowledge Base` sidebar items were **never opened** — their existence is confirmed, their contents are not.
- Shopping `Prompts` sub-tab and LLM Analytics `Topics/Pages/Sources/Directions/Visitors/Logs/Setup` sub-tabs were seen in the tab strip but not all opened.
- No mobile/responsive views.
- Audio narration was not transcribable; only burned-in captions were read.
