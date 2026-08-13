# ClayHog — UI/UX & Design Teardown

*Captured 2026-08-09 from a logged-in 7-day trial. Brand: Pilgrim (`discoverpilgrim.com`).
Source: browser-agent session, tokens read via `getComputedStyle` (ground truth, not eyeballed).*

> **⚠️ TRUNCATED.** The source paste ends mid-word in §5 at *"...and complete visib"*. Sections
> 6–10 (Motion & loading states, Theme handling, Scorecard vs ClerAEO principles, Steal list,
> Anti-patterns) were never received. Screenshot IDs are referenced but the images were not
> transferred — treat `ss_*` refs as pointers to a session we no longer hold.

---

## 0. Method & caveats

Read-only pass starting at `/brand/1/dashboard`. Interface only — no data model, API or credit
mechanics (those are in the functional teardown).

Design tokens and computed styles read via `getComputedStyle` on `:root` and live elements.
All hex/px/oklch values below are measured.

**Two measurement caveats.** `resize_window` did not change `window.innerWidth` (stayed 2472px,
DPR 1) — the OS window resized but the render viewport did not, so above-the-fold element counts
are **UNVERIFIED at 1440px**; reported at the true 2472px DOM viewport. Screenshot render is a
fixed 1546×784 downscale of that viewport.

Stack: **Tailwind v4** with an OKLCH semantic-token layer plus a custom `--color-theme-*` neutral
ramp. Charts are **Recharts**. Token naming (`--radius: 0.625rem`, `bg-card`, `muted-foreground`,
`shadow-xs`, `rounded-xl`) is textbook **shadcn/ui**. *(ASSUMED: shadcn — inferred from token
names, not confirmed from source.)*

## 1. Design tokens

### Semantic palette — light theme, the shipped default

| Token | Value | Role |
|---|---|---|
| `--background` | `oklch(1 0 0)` (#fff) | app background base |
| `--background-main` | `#fafafa` | page background |
| `--card` / `--popover` | `oklch(1 0 0)` (#fff) | card & popover surface |
| `--foreground` / `--card-foreground` | `oklch(0.145 0 0)` (~#242424) | primary text |
| `--muted` / `--secondary` / `--accent` | `oklch(0.97 0 0)` | muted fills |
| `--muted-foreground` | `oklch(0.44 0 0)` (~#707070) | secondary text |
| `--primary` | `oklch(0.205 0 0)` (~#1c1c1c near-black) | primary buttons (neutral) |
| `--primary-foreground` | `oklch(0.985 0 0)` | text on primary |
| `--destructive` | `oklch(0.577 0.245 27.325)` | error red |
| `--border` / `--input` | `oklch(0.922 0 0)` (~#e5e5e5) | borders |
| `--ring` | `oklch(0.708 0 0)` | focus ring |
| `--sidebar` | `oklch(0.985 0 0)` | sidebar surface |
| `--sidebar-border` | `oklch(0.922 0 0)` | sidebar divider |

**Brand accent is NOT a semantic token — hardcoded `#FF651A`.** Used on the top-right "Upgrade"
button, "Add Prompt / Generate Outline / Add Competitor" CTAs, active-nav icons, progress bars.

> **Inconsistency:** neutral `--primary` (near-black) and brand orange coexist as "primary".
> Black is used for "Start free" / "Upgrade to Unlock"; orange for in-app primary actions.

### `--color-theme-*` neutral ramp (Atlassian/Confluence-style; chrome + the hidden dark theme)

| Token | Hex | Use |
|---|---|---|
| `--color-theme-100` | `#ffffff` | |
| `--color-theme-200` | `#f1f2f4` | active-nav fill |
| `--color-theme-300` | `#dde0e5` | main border |
| `--color-theme-400` | `#d7d7da` | |
| `--color-theme-500` | `#b9b9bd` | |
| `--color-theme-600` | `#89898e` | section labels |
| `--color-theme-700` | `#626f86` | |
| `--color-theme-800` | `#44546f` | |
| `--color-theme-900` | `#1c1c1c` | headings, dark tooltips |

### Chart series — hardcoded hex, NOT tokenized

Recharts bypasses their own `--chart-1..5` tokens entirely:

`#06B6D4` cyan · `#34D399`/`#10B981` greens · `#A1A1AA` zinc · `#FF6B6B`/`#EF4444` reds ·
`#8B5CF6` violet · `#EC4899` pink · `#F59E0B` amber · `#2E86DE` blue

The unused `--chart-1..5` tokens are OKLCH (e.g. `--chart-1: oklch(0.646 0.222 41.116)`).

> **This is the exact mistake our standing rule #9 forbids** — no hardcoded colors, tokens only.
> They declared the tokens and then didn't use them.

### Type

`system-ui` stack only (`ui-sans-serif, system-ui, …`) — **no webfont loaded**, confirmed on both
body and headings. Body 14px / 21px line-height (1.5) / weight 400. H1 (`text-2xl`) = 21px / 28px /
weight 600, `#1c1c1c`. Muted labels 12.25px. `--font-mono` present but not observed in use.

### Spacing, radii, shadows

- `--spacing: 0.25rem` (4px), standard Tailwind. Observed gaps 7 / 10.5 / 14 / 21px.
- `--radius: 0.625rem` (10px). Cards `rounded-xl` = 12.75px; buttons `rounded-md` = 6.75px;
  callouts 8.75px; pills fully-rounded. Scale to `--radius-4xl: 2rem`.
- **Shadows compute to invisible** — `shadow-xs` resolves to all `rgba(0,0,0,0)` layers.
  Elevation is communicated by 1px borders, not shadow. Deliberate flat, border-first aesthetic.

## 2. Layout system

- **Shell:** fixed left sidebar (~252px) + main. Sidebar `--sidebar` near-white, 1px right divider.
- **Main:** `max-width: none` — **no reading-width cap.** At 2472px viewport, main is 2205px wide,
  28px top/bottom + 35px left/right padding, `rounded-tl-lg` (8.75px), `bg-theme-100` (#fff),
  1px `#dde0e5` border, `mt-3` offset. The content pane is a bordered card butting the sidebar.
- **Grid:** dashboard metric row `grid-cols-1 lg:grid-cols-3 gap-3` (10.5px). Other rows
  `grid-cols-2` and `grid-cols-2 sm:grid-cols-3 lg:grid-cols-5`. Card grids
  `repeat(auto-fill, minmax(260px, 1fr))`.
- **Breakpoints:** standard Tailwind `sm`/`lg`, column counts only.
- **Ultrawide:** because `max-width: none`, at 2472px cards balloon — top metric cards → 704px
  each, 2-col grid → 1059px columns. Stretches edge to edge; nothing re-centers or caps.
  **Clearest layout weakness.**
- **A11y:** a "Skip to content" (`#main-content`) link is present — an often-missed touch.

## 3. Component inventory

| Component | Anatomy |
|---|---|
| **Card** | `rounded-xl border bg-card shadow-xs` — radius 12.75px, 1px `oklch(0.922 0 0)`, invisible shadow, white. Metric body `p-6 pt-0`. |
| **Metric card** | ~704px × 201px on ultrawide. Header = name + `lucide-info` tooltip trigger. Body = radial ring gauge or big figure + sublabel. |
| **Primary button** | bg `#FF651A`, text `oklch(0.985)`, 12.25px / weight 500, radius 6.75px, padding 7px 10.5px, 7px icon gap, no shadow. |
| **Secondary button** | bg `oklch(0.205)` near-black, white text, radius 6.75px. ("Start free", "Upgrade to Unlock") |
| **Table row** | `border-b transition-colors hover:bg-muted/50`, 40px tall, no radius, bottom border only. |
| **Pill / chip** | transparent bg, 1px `#dde0e5`, fully rounded, 12.25px, padding 3.5px 10.5px. Status pills add a leading icon. |
| **Ring gauge** | small radial progress ring, partial arcs for intermediate values, orange fill on light track. |
| **Chart panel** | same card, `md:col-span-2`, ~416px tall, Recharts inside. |

## 4. Screen-by-screen

**Persistent on every screen:** an amber trial banner — *"You're viewing limited trial data."* /
*"On trial, full GPT web search and citations are available for your first day only. Upgrade for
ongoing access, multi-model comparison, AI-native citations, and automatic competitor discovery."*
with an orange "Upgrade" button. **It never dismisses** — a permanent ~55px vertical tax.

### 4.1 Dashboard `/brand/1/dashboard`

**Layout:** H1 + subtitle → filter row (Last 14 days / All models / All - SERP) →
`grid-cols-1 lg:grid-cols-3` metric row (Visibility Score | Brand Sentiment | stacked
Mentioned/Cited/Share-of-Voice) → full-width "Brand Visibility Over Time" chart with right-side
ranked legend → Top Cited Domains table + Your Domain Coverage donut → Brand Positioning Quadrant,
Competitor Visibility Heatmap, Top list.

**Opening move:** first heading is literally *"Dashboard"*, subtitle *"Overview of your project's
performance and AI interactions for Piligrim"* (typo'd brand), then *"Report based on 10
responses."* Eye lands on the 51% ring gauge.

> **METRIC-FIRST, not verdict-first.** There is no sentence anywhere on the dashboard that says
> what is true. It's a wall of gauges. **This is the single biggest gap vs our principle #1.**

**Density:** 523 elements above the 784px fold at 2472px (UNVERIFIED at 1440px). Breathable on a
laptop, sparse on ultrawide.

**Copy:** "Visibility Score", "Brand Sentiment", "Brand Visibility Over Time", "Top Cited Domains"
(*"The domains that are most frequently cited in your responses"*), "Your Domain Coverage"
(*"Percentage of total cited pages that belong to your domain"*), "Brand Positioning Quadrant",
"Competitor Visibility Heatmap". Honest empty state: *"No data in the previous period to compare
against."*

**Broken/thin:** Domain Rank column `—` for every row. Brand misspelled **"Piligrim"** in subtitle
and chart legend. Donut = 7% (17/241), real.

### 4.2 Prompts — list `/brand/1/prompts`

Type-summary strip ("4 organic • 3 Brand • 3 competitor" with colored dots) → toolbar (orange
"Add Prompt" left; Search + 4 filters right) → table: Visibility / Region / Prompt / Type / Resp. /
Sentiment / Brands / Scout / Actions.

**Row:** 40px, `hover:bg-muted/50`. Visibility = ring gauge + %. Region = flag (**all 🇺🇸**).
Type = colored text pill (Organic green / Brand blue / Competitor amber). Sentiment = tiny
horizontal gradient bar. **Brands = grey skeleton blocks that never fill.** Scout = "Piligrim Scout".

**Broken/thin:** Brands column reads as unstyled grey placeholders; every Region is US despite
India-specific prompts (e.g. *"best sunscreen SPF 50 for Indian weather that doesn't feel greasy"*).

### 4.3 Prompts — drawer `?prompt=1`

Right-side slide-in. Header "Prompt details" + title + "Remove" (red text) / "Pause Prompt"
(orange). Status strip: Status=Active / Type=Organic / Intent=N/A / Region=🇺🇸 / Responses=1 /
Sentiment=N/A. Then "Brand Visibility Over Time" bar chart (competitors ranked), then "Answer
History" table.

**Weakness surfacing:** for a 0% prompt, the chart shows Pilgrim at the bottom (0%) with
competitors named above it, and **a small 🥺 emoji beside "Piligrim 0%"**. It does surface the loss
visually — our principle #2, done well.

Intent and Sentiment both "N/A" — **honest null, not a fake 0.**

### 4.4 Prompts — response detail `?prompt=1&response=3` ← the key screen

**Layout:** two columns. Left (wide): model chip "ChatGPT" → "Brand Visibility" with two status
pills → red thin-data callout → "Competitor Mentions (4)" chips → full rendered markdown answer
with inline citations. Right (narrow): "Response Citations (17)" as a 2-col grid of source chips.

**Opening move:** the eye lands immediately on two red-outlined pills — **"Piligrim is not
mentioned"** and **"Piligrim is not cited"** (red minus-circle icons) — then the callout.

> **This is the one screen that opens verdict-first, and it volunteers bad news loudly.**
> Exactly our principle #2, executed well.

**The thin-data callout, verbatim:**
> **Not in Sources or Answer**
> You were not in the engine sources and not in the answer. For this question you are invisible.
> Build the content that puts you in the room.

**Callout anatomy:** bg `oklch(0.971 0.013 17.38)` (pale rose), text/heading
`oklch(0.505 0.213 27.518)` (red-600), border 1px `oklch(0.885 0.062 18.334)`, radius 8.75px,
padding 10.5px, heading weight 600.

> **The one miss:** no dedicated next-action button. The CTA ("Build the content…") is embedded in
> the sentence, not clickable. **This is the improvement we make when we adopt the pattern.**

**Citations:** page-level (full URLs + page titles), 2-col chip grid. **Noise:** several chips are
PDF/investor-deck citations (*"Investor Presentation Q2 %26 HY1…"*, *"transcript of the conference
call…"*) — irrelevant sources surfaced as citations.

### 4.5 Citations `/brand/1/citations`

Two stat cards (Total Citations 241, Unique Domains 52) beside a "Top Cited Domains" list; below,
"All Domains" expandable table (Domain / DR / Citations), *"Click to expand and view individual
URLs."* Metric-first opener.

**Drilldown:** expanding a domain reveals numbered full page-level URLs (blue links), each with the
originating prompt beneath in orange + a model icon. **Confirms URL-level granularity — Peec parity.**

**Broken/thin:** DR column `—` for all 52 rows. Favicons render as grey squares (not loading).

### 4.6 Competitive Analysis `/brand/1/competitive-analysis`

4 stat cards (Total Citations 117 / Your Citations 11 / Your Citation Share 9.4% / Competitors
Tracked 4), each with an info tooltip → "Citation Trends Over Time" chart → tabbed table
(Competitive Overview / Competitor Comparisons): Brand / Citations / Share / Avg Position /
Sentiment / Co-Mentions / Trend. Metric-first, no verdict sentence.

**Broken/thin:** **the trends chart is an empty plot area — no line drawn** (just axis labels +
legend). Trend column `—` for every brand. **Only 4 competitors here vs 18 detected elsewhere** —
inconsistent counts across screens.

### 4.7 Content Opportunities `/content/opportunities`

Tabs (Content Gaps / Cited Pages) → 4 stat cards (COVERED 0 of 10 / CITED BY AI 3 / NOT COVERED 7 /
AVG. AI VISIBILITY 51.3% ring) → table: Prompt / Coverage / AI Visibility / Top Competitor / Type /
Create.

> **The best-designed loop in the product.** Each row ends in an orange **"Create →"** CTA routing
> into Content Creator pre-loaded with that gap.

Coverage pill ("Not Covered" grey / "Cited (N)" green); Type chip with icon (Ranked List / Topic
Guide / Comparison). Honest null: `--` where no top competitor.

### 4.8 Content Creator `/content/creator/new`

Centered single-column (~420px form card, ~890px outline card).

**Opening move:** a question — **"What type of content do you want to create?"** (centered H1).
**The best opener in the app** — action-oriented, not a metric wall.

**Flow:** content-type pills (Topic Guide active dark; Ranked List; Comparison; How-to Guide 👑;
Alternatives Guide 👑 — crowns = paywalled) → "From Prompt / From Reference 👑" tabs → prompt
dropdown (**each option shows its visibility ring + %**) → "Target Audience" field appears
(placeholder *"e.g., Marketing managers, Small business owners…"*) → Settings row (Content Length:
Short / Persona: Content Strategist / Language: English) → orange "Generate Outline".

**Outline output (real, editable):** SUGGESTED TITLE, CONTENT ANGLE, TARGET AUDIENCE, ~850 words,
Key Topics (removable chips + "Add"), **Common Misconceptions (6 bullets)**, Content Sections
(8 drag-handle rows, each with editable word-count dropdown + delete, "Add Section"), **Proposed
FAQ (8 Q's, "Add Question")**. Bottom bar: "Regenerate Outline" + orange "Approve & Generate
Content". Genuinely good, India-aware output. **The strongest screen; nothing broken.**

### 4.9 Scouts `/brand/1/watches`

H1 + "Create Scout" orange button → Scout cards. Card = header (name + green status dot + chips:
Daily / 10 Prompts / 10 Responses / date + "…" menu + on/off toggle) over a 4-col mini-metric row
(Visibility ring / Sentiment / Models chip / Next Run). Semi-verdict (status dot + next run).

**Broken/thin:** brand shows correctly as **"Pilgrim"** here but **"Piligrim"** elsewhere.

### 4.10 Competitors `/competitors` (workspace-level, not brand-scoped)

Editable table: Brand Name (+ favicon) / Url / Aliases (inline input, *"Other names, comma
separated"*) / Relation (dropdown: "Direct" or "Select relation").

**Broken/thin — sharp signal:** favicons are grey placeholder squares. **Detection quality is poor
for an Indian D2C brand — it lists ingredients as brands mapped to wrong sites:**
`Niacinamide→theordinary.com`, `Vitamin C→cerave.com`, `Redensyl→redensyl.com`,
`AnaGain→anagain.com`. Real competitors partial (Minimalist, Dot & Key, The Derma Co, mCaffeine
present as "Direct"); long tail is ingredient noise + globals (Eucerin, Bioré, La Roche-Posay).
**Most rows still say "Select relation"** (unclassified).

### 4.11 Brandbook `/brandbook`

Single-column stacked form (~1130px): About the Brand, Ideal Customer Profile, Brand Point Of View,
Author Persona, Tone of Voice, Writing Rules, Brand Names & Aliases. "Save" at bottom.

**Broken/thin — the best detail in the teardown:** the "Brand Names & Aliases" placeholder still
shows a leftover banking example — **"Riyad Bank / Riyadbank / بنك الرياض"** — residue from the
GeoNudge origin, obviously wrong for a beauty brand.

### 4.12 Paywalled — Agent `/brand/1/agent`

The **real** Agent UI (left sub-nav "New session / Agent Ideas / Scheduled / My Agents" + chat
input) rendered behind a `blur(3px)` + `opacity: 0.70` + `pointer-events-none` scrim, with a
centered feature-gate card on top.

**Card:** 5 overlapping circular mascot avatars (orange ClayHog hedgehog center), heading "Agent",
description, 2-col checklist of 6 features (orange checks: Competitor analysis / Content strategy
creation / Keyword & topic research / Scheduled automated tasks / Custom agent personalities /
AI-powered insights), black "Upgrade to Unlock →" button (`oklch(0.205)`, 6.75px radius) — a
calmer, non-orange upsell.

**Leaked microcopy behind the scrim:** *"All chats are visible to all users. Private chats coming
soon."* — a real privacy caveat visible while gated.

### Pricing modal (Content Creator → Approve) ⚠️ **IMPORTANT**

Centered pricing modal (not a blur): ClayHog logo, *"Upgrade to get more out of ClayHog"*,
Monthly/Annual toggle (*"Save 17%"*), cards:

| Plan | Price | Notes |
|---|---|---|
| **ClayHog Plan** | **€29/mo** | credit slider 10k → 45k → 100k, model-icon row, "Start free" (orange) |
| **Agency** | **€599/mo** | "Start free" (black) |
| **Enterprise** | Custom | "Talk to sales" |

> **This contradicts their public pricing page** (Classic €29 / Pro €129 / Business €299).
> In-app is now **one credit-slider plan + Agency + Enterprise**. See the open contradiction note
> at the bottom of this file.

Dismissing the modal reveals the fully-editable real outline underneath — **the paywall gates
article generation, not the outline work. Clean gating philosophy.**

### 404 & loading

- **404:** two-column split — left *"404 Ooops!"* / *"You weren't supposed to see this. 🫣"* /
  *"The page you're looking for no longer exists. Return to the home page and remember, you haven't
  seen anything!"* (home = orange link); right grey panel with line-art of a puzzled person + "404"
  speech bubble. Branded and playful.
- **Full-page loader:** centered orange spinner + "Loading…" — **a spinner, not a skeleton**, for
  route transitions.

## 5. Copy & microcopy inventory (verbatim)

**Headings / subtitles:** "Dashboard — Overview of your project's performance and AI interactions
for Piligrim" · "Prompts — Create and manage prompts for your LLMs" · "Citations — View all
external sources cited by LLMs in their responses" · "Competitive Analysis — Compare your citation
performance against competitors and identify opportunities" · "Content Opportunities — Discover
content gaps, track your cited pages, and find Reddit discussions relevant to your topics" ·
"Scouts — Schedule and manage automated scouting for your prompts across AI models" · "Competitors
— All brands detected across your responses are collected here. Manage competitors, set their
relationship to your brand, and monitor how often they appear next to you in AI search results" ·
"Brandbook — Manage your brand identity settings so AI reflects your voice and style…" · "What type
of content do you want to create?"

**Verdict / weakness (the good stuff):** "Piligrim is not mentioned" · "Piligrim is not cited" ·
"Not in Sources or Answer — You were not in the engine sources and not in the answer. For this
question you are invisible. Build the content that puts you in the room."

**Empty / null states:** "No data in the previous period to compare against" · `--` and `N/A` used
for genuine nulls (**not fake zeros**) · "COVERED 0 of 10".

**CTAs:** "Upgrade" · "Add Prompt" · "Generate Outline" · "Approve & Generate Content" ·
"Regenerate Outline" · "Create →" · "Add Competitor" · "Create Scout" · "Start free" · "Upgrade to
Unlock" · "Talk to sales" · "Save".

**Upsell:** "Upgrade to get more out of ClayHog — Choose a plan to access full history, deeper
competitor insights, and complete visib…" *[TRUNCATED]*

---

## §§6–10 NOT RECEIVED

Motion & loading states · Theme handling · Scorecard vs ClerAEO's 5 principles · Steal list ·
Anti-patterns. Partial substitutes exist inline above (loader and 404 in §4; theme default in §1).

**Still unanswered:** whether the dark theme is reachable in the UI at all, its quality, and any
contrast failures. §1 states light is the *shipped default* and describes dark as "hidden" —
UNVERIFIED whether a user-facing toggle exists.

---

## Open contradiction — pricing

| Source | Structure |
|---|---|
| Public `clayhog.com/pricing` (read 2026-08-09) | Classic €29 / Pro €129 / Business €299; **Claude gated to €299** |
| In-app pricing modal (this session) | **One "ClayHog Plan" €29** w/ credit slider 10k→100k + model-icon row · **Agency €599** · Enterprise |

The in-app modal is what customers actually buy. If the €29 plan's model-icon row includes Claude,
**our "Claude at $29 vs €299" wedge is dead** and must not go on a comparison page. Resolve by
reading the model-icon row on the €29 card before publishing anything that depends on it.

---
*Provenance: browser-agent session 2026-08-09, trial account, brand Pilgrim. Tokens measured via
`getComputedStyle`. Screenshots referenced but not transferred. Truncated at §5.*
