# Dashboard Redesign — Change Record

Living tracker. We redesign the dashboard **section by section** in mockups, agree each one,
then code them all locally, verify, and push **once** at the end. Presentation only: no data,
scoring, API or schema changes. Nothing decides for the user what to conclude.

- **Branch (planned):** `feat/dashboard-redesign` off latest `origin/main`.
- **Push rule:** nothing goes live until every section is coded, verified, and shown as local
  screenshots with an explicit go.
- **Status legend:** ☐ not started · ◐ in progress · ✅ **design locked** (agreed, ready for the
  final code pass) · ▣ coded locally · ⬛ verified.
- Coding happens **once at the end** for all locked sections, so "design locked" is the
  completed state during this design phase.

## Progress

| # | Section | Status |
|---|---------|--------|
| 1 | **Overview** | ▣ **coded locally 2026-09-21** |
| 2 | **Prompts** | ✅ **design locked — completed** |
| 3 | **Visibility** | ✅ **design locked — completed** |
| 4 | **Mentions** | ✅ **design locked** |
| 5 | **Competitors** | ✅ **design locked** |
| 6+ | Sources, Traffic, Recommendations, Tasks, Site Health, Workspace, Settings, shell | ☐ not started |

## Approach

1. For each section: capture the **live** view, produce a **suggested** view, agree it.
2. Log every granular change here under that section.
3. After all sections agreed → code locally, one section at a time, on one branch.
4. Verify (below) → screenshots → explicit go → push once.

## Verification gate (per the standing rule)

`tsc --noEmit`, `eslint`, `npm test` (the 411-test suite), `next build` all pass ·
adversarial logic agent + adversarial UI agent, both themes, every state (loading, first scan,
later scans, empty, error), edge + empty cases · fix all confirmed findings · round-2 re-verify
to zero.

---

## Global design system (applies to every section)

**Type scale (Sofia Sans, kept):** 11 (footnotes, table heads) · 12 (secondary) ·
13 (body, controls) · 15 (section titles) · 22 (page title) · 32 (KPI value). Weights **400 and
500 only**. Sentence case labels — no uppercase tracking.

**Spacing:** 4 / 8 / 12 / 16 / 24 / 32 / 48. Section gap 48. Page gutter 48 (desktop). Rows 44.

**Surface — one flat card:** `--card` fill, 1px `--hr` border, radius 12, 20px padding.
No shadows, no gradients (except the faint metric-hue wash on KPI cards). Cards never nest
inside cards. Radius 6 for controls/inputs; full round for dots and avatars only.

**Colour:** three greys carry hierarchy (`--t1/--t2/--t3`). Teal accent = the one primary
button + text links + active nav. One muted data hue per metric (Visibility teal, Rank purple,
SoV blue, Citations amber), used only as a 6px marker or inside a chart — never on text or
borders. Semantic pos/neg (green/red) only on trend arrows and as a 6px dot.

**Contrast:** every text pair ≥ 4.5:1 in both themes; non-text markers ≥ 3:1. Verified values
logged per section.

**Theme:** first visit follows the device (`prefers-color-scheme`); toggle overrides and
persists. Dark and light both first-class.

**Data honesty:** show real data from the **first completed scan** (baseline "N of 3" banners
were removed 2026-09-12). No "collecting data" / "Day 1 of 3" wording. Trend elements
(delta line, Change column) appear only once a previous scan exists. "No data" and "0%" are
written out and distinct.

**Deferred / not now:** extra engine cards beyond the 4 API engines (V1.5) · 1024px + phone
layouts (do later) · Google Analytics KPI card (adds one card in the same shape when GA is
connected; nothing on Overview until then).

---

## Section 1 — Overview  ✅ DESIGN LOCKED — COMPLETED

Design agreed with founder this session (cards restored, metric hues on, first-scan data,
states, contrast). Coding deferred to the final build pass with every other locked section.

Live component: `app/components/dashboard/OverviewPanel.tsx` (~580 lines) + scoped `ov8-*` CSS
in `app/dashboard.css`. New Overview-only CSS; shared `ov8-*` / `dv-*` / `pp-echip` classes
left untouched so other pages don't move.

### 1.1 Page header
- **Was:** "Good morning, Dot" as the largest text on the page.
- **Now:** same greeting kept, at 22px/weight 500. Scope on one line under it:
  `Dot & Key · 7-day window to 20 Sep 2026 · 40 answers analysed`. Filters (scan, topics) move
  to the right of the title.
- Onboarding "Set up for your goal" notice: position unchanged (left as-is, per founder).

### 1.2 KPI row (Visibility · Rank · Share of voice · Owned citations)
- **Was:** 4 tinted cards, gradients, glow dots, 42px bold numbers, delta pill, mixed anatomy;
  the Rank card carried two big numbers.
- **Now:** 4 equal cards, one flat style. Anatomy fixed and identical across all four:
  label + 6px metric-hue marker · optional text link (right of label) · 32px/weight-500 value ·
  one context line.
- Faint metric-hue wash at the top of each card only (8% → transparent by 60%).
- **Trend slot:** delta line ("▲ 4.2 pts vs last scan") appears **only from the 2nd scan**.
  First scan shows the value + context line, no delta. **No sparklines** (removed — they were
  added without request).
- **Removed invented copy:** "Next: Minimalist 20.4%", "1 place", the extra "more". Context
  lines are only ones the live page already carries: "Strong presence", "Top 3 in N% of
  analysed answers", "14.6% of 48 citations across 20 sources", "Among tracked brands".

### 1.3 Engines
- **Was:** a card containing 4 bordered sub-cards (card-in-card).
- **Now:** each engine is its own flat card in one row: icon + name · 22px value · 4px bar.
  4 API engines for now (ChatGPT, Gemini, Perplexity, Claude). Layout already grows to 7
  without rework (V1.5). "No data" vs "0%" distinct.
- Section header outside the cards: "Engines" + "Monitored daily, every prompt refreshed weekly".

### 1.4 Where you stand (brand table)
- **Was:** avatar circles, "Day 1/3" chip on every row, filled status pills, score rings,
  empty Change column.
- **Now:** one flat card holding the table. Columns: # · Brand · Mentions · Avg position ·
  Change · Visibility. Your row = subtle tint + medium weight + "You". Visibility = thin 4px
  bar + number. **Change** shows a dash until a previous scan exists, then ▲/▼ + value.
  No avatars, no chips, no rings.

### 1.5 Recent activity
- **Was:** pill-shaped notification chips in a wrap.
- **Now:** one flat card, simple rows: text left, relative time right, hairline between.
  Section link "All notifications" top-right.

### 1.6 States built
- Loading (skeletons in the exact final shape) · first scan (real data, no trend) ·
  later scans (delta line + Change filled) · no scan yet (values absent, "No data",
  table explains next step) · section error (one section fails, "Try again", others unaffected).

### 1.7 Contrast (measured, both themes; all ≥ 4.5:1 text / ≥ 3:1 marker)
- Secondary text on page 5.1 / 5.7 (light/dark) · on card 5.6 / 5.3 · on tinted row 4.8 / 4.9 ·
  link on card 5.2 / 8.0 · button text 5.2 / 6.5 · trend arrows 5.0–5.4 / 6.0–7.9 ·
  amber marker (non-text) 3.5 / 7.3. Token nudges: light `--t2/--t3` darkened, light button
  darkened, dark `--t3` lifted to `#928E87`.

### 1.8 Mockup references
- Interactive states page + final screenshots produced this session (dark + light).

---

## Section 2 — Prompts  ✅ DESIGN LOCKED — COMPLETED

Locked with founder 2026-09-20: two-object IA (Prompts | Discover), Opportunities folded in as a
"Needs attention" segment, topic grouping (adaptive cap ~8 at 30-40 / 15 at 80-100, auto-merge),
Swap advisor, Add prompt, quota, Branded comparisons, and the opportunity card (Pro-with-route,
gate off for the dry run). On the locked Overview design system.

Absorbs `docs/PROMPTS-UX-HANDOFF.md`, rendered on the **Overview design system** (same tokens,
cards, type scale, shell, theme). Scope: `Actions/Monitoring → Prompts` only. Does **not** touch
Recommendations, its routing, plan gates, or task creation.

Live component: `app/app/DashboardPageInner.tsx`, `app/components/dashboard/YourPromptsPanel.tsx`,
`app/dashboard.css` (`pf-*`). Reuse existing tokens; no new blue/teal bg, gradients, or shadows.

### 2.1 Information architecture (revised after live review + UX judgement)
Two real objects at the top, Opportunities folded in as a lens (not a third sibling):
- **Top tabs: Prompts | Discover** — the two genuine objects (prompts you track vs candidates you
  could add). Swap Advisor is the bridge between them.
- **Inside Prompts, a segment: All | Needs attention** — "Needs attention" IS the Opportunities
  content (prioritized gaps: Priority · Signal · Confidence · Potential). It is a focused view of
  your own prompts, so it lives inside Prompts rather than competing with Discover.
- Why not Opportunities as a peer tab: it would sit beside Discover and both read as
  "things to improve/add," but Opportunities = existing tracked rows re-ranked, Discover = net-new
  candidates. Different objects → Opportunities is a lens, Discover is a peer.

### 2.1b Scaling the list (topic grouping) — buildable, `row.topic` already exists
A flat list breaks past ~30 prompts (clients will run 80–100). Default the **All** view to
**grouped by topic**, health-first:
- **Group by** control: Topic (default) · Presence · None (flat), plus Sort ("Needs attention
  first") and Search. `row.topic` is already in the data (the "All Topics" top-bar filter uses it),
  so no new data is needed.
- **Topic cap (founder ruling 2026-09-20):** adaptive, not fixed. **~8 topics max at 30–40
  prompts; hard cap 15 topics at 80–100 prompts.** Roughly 1 topic per ~5–7 prompts, ceiling 15.
  Auto-merge the smallest/weakest-signal topics into their nearest neighbour (or "General") to
  stay under the cap. Manual topics the client creates may exceed it, with a soft nudge.
- **Topic assignment:** system auto-classifies every prompt at creation (client can override:
  move / rename / merge). One small backend change needed — the manual Add-prompt path currently
  stores no topic and falls back to "General"; it must auto-classify like discovery/analysis does.

### 2.1c Opportunity detail (click-through)
Clicking a Needs-attention row's arrow opens a **right-side detail drawer** (card style, over a
dimmed page), per the handoff's "open an opportunity" behaviour:
- Header: "Opportunity NN · <potential>", the prompt, close ×.
- Meta: presence signal · confidence · potential.
- **Supporting evidence** — aggregate, no engine names ("No assistant named your brand…", "high-
  demand commercial-intent question", "a tracked competitor appears, so the gap is winnable"),
  with **View engine evidence →** as the only path to engine names.
- **Locked bridge** (Standard/free): "Recommended next move · Turn this gap into a content plan ·
  [Unlock recommendations with Pro]". No recommendation content or task CTA lives here — that
  stays in Recommendations.
- Each group is a card with a header: chevron · topic name · a thin presence mini-bar
  (green/amber/grey/red) · "N · all strong" or "N · M need attention".
- **Auto-expand only groups that have gaps; collapse fully-strong groups.** Opening the page shows
  problems first (answer-first applied to a list); healthy topics stay tucked away one click deep.
- 100 prompts → ~8–12 topic groups on screen instead of 100 rows. Needs-attention segment stays
  the fast path to just the gaps across all topics.

### 2.2 Prompts view
- Copy — Title: **Prompts** · Subtitle: "Monitor where your brand appears across AI assistants." ·
  Summary line: `{total} prompts · {strong} strong presence · {partial} partial · {measuring} measuring`.
- Columns: **Prompt · Presence · Best position · Last checked · ›**. No engine IDs (GPT/CLD/PPX/GEM),
  no seven-engine logo/dot/bar rows.
- **Presence** = aggregate label from *measured* engines only (pending/failed never lower it):
  Strong presence (green dot) · Partial presence (amber dot) · Still measuring (grey dot).
  No `4/7` counts. Best position stays a rank (`#2`, `#2.5`, `—`), never a confidence label.
- Row expands to **aggregate-first** supporting evidence (no engine names), with
  "View engine evidence →" as the only path to full engine names (full names, never abbreviations).

### 2.3 Opportunities view
- Copy — Subtitle: "Review the gaps that deserve attention." ·
  Summary: `{opps} opportunities · {high} high potential · {toReview} to review`.
- Columns: **# · Opportunity · Signal · Confidence · Potential · ›**. Same aggregate presence
  language. No individual engines, no content brief, no task CTA, no prescribed fix.
- Opening one shows aggregate evidence + (Standard/free) a quiet locked "Unlock recommendations
  with Pro" bridge. Actual recommendation content stays only in Recommendations.

### 2.4 Design mapping to Overview system
- One flat card wraps each table (1px hairline, radius 12, no shadow). 56px rows, hairline dividers.
- Presence tone = a 6px dot + word (green/amber/grey), the same "state as word + small dot" rule.
  No metric-hue wash here (that is KPI-only).
- Sidebar/top bar/frameless canvas/theme identical to Overview. Prompts active in nav.

### 2.4b Live surface inventory (verified in-browser, Dot & Key, 2026-09-20)

Confirmed against the live signed-in account (not just the repo). The live Prompts surface is
**two tabs** and has more than the handoff covers:

**Tracked tab** (`YourPromptsPanel`):
- Verdict block: `20/20`, "Your 20 questions are your storefront, 20 are earning visibility",
  cold-start line "dead-weight calls need 3 scans of history (1/3 so far)", pills
  `20 earning · 0 weak · 0 dead weight`, segbar.
- Portfolio list: grade capsule (A/B/C/D), prompt text, sub-line "Mentioned on every engine ·
  avg rank #2", per-row engine chips **GPT / CLD**, avg rank, sparkline (— when <2 scans), chevron.
- Row expand: grade reason, per-engine list (GPT Mentioned / CLD Mentioned at #2),
  "Full answers live in Insights → Visibility → Prompt performance", **Remove**.
- **Add prompt** card (textarea + button).
- **Slots 20 / 30 · 10 slots free** (quota is 30, not 20 — correct earlier assumption).
- **Branded Comparisons** block (this was NOT in my first code read): "Branded and comparison
  prompts, where the question already names Dot & Key. Measured separately and never counted in
  visibility." → `2 prompts · 6 samples`, tiles **Misses to review / Recognised / Answer
  placement** (#1–#4+ histogram), and a per-answer list (engine · prompt · position · date).
- **Swap Advisor** exists in code but is **conditional** — only renders when there is dead weight;
  with 0 dead weight it is hidden, so it was not on screen today.

**Discover tab** (`PromptResearchPanel` = "Prompt Research"):
- Summary: "N candidates surfaced · N high priority · N competitor gaps · N commercial-intent".
- "Sources available: 3 of 4 · Search volume: Not connected · Last run (weekly) Sep 14" +
  a notice that search-volume isn't connected (score uses Autocomplete, Trends, Reddit, AI
  brainstorming, competitor-gap).
- **Run discovery** button. Filters: All / High Priority / Competitor Gap / Commercial Intent /
  Volume Pending / Reddit Signal / AI Suggested / Approved / Rejected. Sort: Tracking Priority /
  Discovery Signal / Competitive Gap / Highest Confidence.
- Candidate cards (empty today): Discovery Signal Score, Tracking Priority, category, competitor
  context, Reddit threads, variants, **Approve and Track**, quota impact.
- "Scan competitor content for target prompts (1 per competitor per day)": per-competitor Scan
  buttons. Footer "Tracking 20/30 prompts…".

### 2.4c Gap: what the mockup must NOT drop (redesign, don't delete)

| Live feature | Plan |
|---|---|
| Discover tab (Prompt Research, candidates, Run discovery, competitor scans) | **Keep** — restyle on the system as its own view. Missing from mockup. |
| Add prompt | **Keep** — quiet card at the foot. Missing from mockup. |
| Slots / quota (20 / 30) | **Keep** — small line by Add prompt. Missing from mockup. |
| Remove prompt (arm→confirm) | **Keep** — in row expand. Missing from mockup. |
| Swap Advisor (retire dead weight ⇄ track a Discover candidate) | **Keep** — calm card atop Tracked when dead weight exists. This IS "replace a prompt with a trending one," live today. Missing from mockup. |
| Branded Comparisons block | **Decide** — keep as a distinct card under the list, restyled, or fold into a filter. Missing from mockup. |
| Grade A/B/C/D + verdict + earning/weak/dead | Handoff replaces with Presence + summary. **Confirm** we drop grade language. |
| Per-row engine chips (GPT/CLD) + sparkline | Handoff removes. OK. |
| "Invisible → See what to fix" → Recommendations | Handoff bans routing to Recommendations here. **Remove** that shortcut; Opportunities' "Unlock with Pro" is the replacement. |

**"Replace with a trending prompt" — answer:** the mechanism is **live** (Swap Advisor + Discover's
Discovery Signal). The **category-trending source** ("trending prompts and features") is the **V2**
item, so richer trend data arrives later and feeds the same Swap/Discover flow. My mockup deleted
Swap + Discover, so we would have *removed* a shipped feature — must fold both back in.

### 2.4d Plan gating (founder ruling 2026-09-20)
- **Dry run: everything open, no rules.** No locked opportunity card, no Pro/Standard limits, no
  upsell. Build the gate as a **flag that is OFF for the dry run**.
- **On license deployment**, the gate switches on: the opportunity card shows the locked
  "Unlock recommendations with Pro" state for Standard/free; Pro sees the unlocked card.
- **Opportunity card = Pro-with-route (locked in):** on Pro, "View recommendation →" **deep-links
  to the exact recommendation** in Actions → Recommendations (needs a prompt↔recommendation id
  link so it opens that recommendation, not the list top). The card never contains the full brief
  or a create-task button.

### 2.4e Confirmations (2026-09-20)
- Topic groups: prompts are hidden until the group is expanded. Gap groups auto-open on load,
  healthy groups collapsed. Needs attention + Search surface prompts without opening any group.
- Design system: identical to the **locked Overview system** — same tokens, flat card, type scale
  (11/12/13/15/22), weights 400/500, sidebar/top bar/theme. Nothing new introduced.

### 2.5 Acceptance (from handoff) — to verify when coded
Existing light/dark tokens only · no engine abbreviations in list states · scan a prompt's state
without reading a bar or logos · pending engines never lower Presence · best position is rank data ·
Prompts/Opportunities don't duplicate Recommendations · no create-task CTA introduced ·
full engine evidence is progressive disclosure only.

---

## Section 3 — Visibility  ✅ DESIGN LOCKED — COMPLETED

Locked with founder 2026-09-20. Live component: `app/components/dashboard/VisibilityHero.tsx`,
`VisibilityQuadrant.tsx`, `LLMMatrixCard.tsx`, `MetricTrendCard.tsx`, `TopicVisibilityCard.tsx`
and the Insights panel wiring in `DashboardPageInner.tsx`. Mockup: scratchpad `vis-bd.html`.

### 3.1 The core idea — one reusable "breakdown" module, not 8 chart grammars
The live page was 8 co-equal blocks, each a different chart type (orbit, line, ranking table,
prompt tiles, heat matrix, scatter, topic bars, citation list) → high cognitive load, no story,
and it duplicated Overview/Competitors/Sources/Prompts. Redesign separates two questions:
- **"How am I doing?"** → a slim headline + trend.
- **"Where / why?"** → these are the *same* visibility metric sliced by different dimensions, so
  they collapse into **one module with a dimension toggle**, same ranked-bar grammar every time.
Cognitive win: learn one control, reuse it four ways. Comparison (the core act) is native to a
ranked bar list. Clearly distinct from Overview.

### 3.2 Page structure (top → bottom)
1. **Headline band** — NO orbit, NO verdict sentence, NOT the Overview 4-KPI cards. Just: big
   number (33.33%), a low-presence dot, **one simple progress bar**, and a plain facts row
   (#3 of 5 · 3 answers · 3 of 4 engines · flat vs previous). Founder rejected the verdict line;
   simple bar kept.
2. **Visibility over time** — the trend line as its own graphical block (a line is the right shape
   for change over time; can't be a bar). Upgraded: real y-axis with % labels + gridlines, hollow
   data-point dots, solid endpoint with a value chip, soft gradient area fill.
3. **Break my visibility down** — the ONE module. Toggle: **By engine · By competitor · By topic ·
   By source**. Same layout each time: ranked bar list, sorted, your row highlighted (accent bar +
   tint + "You"). Factual caption per dimension (e.g. "Named on Gemini; not yet on Perplexity or
   Claude") — fact, not verdict.
4. **Where you sit** — the quadrant as its own graphical block (a scatter is the right shape for
   two variables at once). Upgraded: soft zone tints (green Leaders / amber Laggers), clear axis
   cross + quartile grid, 0–100 ticks, a labelled callout card for your point, honest
   "7 of 8 not plotted" note.

### 3.3 What each original block became (nothing lost)
| Live block | New home |
|---|---|
| Hero orbit | Dropped (decorative) → simple-bar headline |
| AI Visibility trend | Section 2 "Visibility over time" (kept + upgraded) |
| Visibility matrix (brand×engine) | Drill-down under **By competitor** ("Open matrix →") |
| Industry Ranking | **By competitor** view |
| Prompt performance | **By topic** view → drills into Prompts |
| Topic Visibility | **By topic** view |
| Recent Citations | **By source** view |
| Visibility Quadrant | Section 4 "Where you sit" (kept + upgraded) |

### 3.4 Rules honoured
- Same locked design system (tokens, card, type scale, sidebar/top bar/theme). Charts use only
  `--vis` line / muted tints / `--hr` grid / printed numbers — no orbit, neon or 3D.
- Kills the leaked internal label `v3_neutral_two_stage` (never show clients).
- Data honesty: real from first scan; "No data" vs "0%" distinct; collection-method labels
  (consumer vs API) move into the By-engine drill-down; coverage note stays in the facts row.
- No imposed verdicts. Dry-run: no gates.
- Light theme: dark verified this pass; run the same polish render in light before coding.

### 3.5 Open when coded
- Deep-dives (competitor matrix, quadrant detail, per-engine answer evidence) are the click-through
  from each bar / the "Open matrix" link.
- Confirm ordering: trend above breakdown above quadrant (as shown), or trend collapsed as a 5th
  "Over time" toggle inside the module (alternative considered, not chosen).

---

## Section 4 — Mentions  ✅ DESIGN LOCKED

**Locked with founder 2026-09-21.** Design-system conformance confirmed before locking: §1 tokens
pasted verbatim (dark + light, no hardcoded hex in app content), §4 base + shell reused verbatim,
§5 components reused (`.cd`, `.seg`, `.sk`, `.dot`); new work uses `mn2-*` classes only, the same
per-section-prefix pattern as `ov8-*`/`pf-*`. Sofia Sans, weights 400/500; type scale, spacing,
one-flat-card, three-grey/teal colour rules all honoured.

**BUILD TODO (must correct at code time — founder-agreed 2026-09-21):** the attention-group hairline
in the mock tints its border with `--warn` (`color-mix`), which breaks the §1 rule that semantic
colours are for arrows and 6px dots only. When coded, use a plain `--hr` border for the attention
group and carry the attention signal on the existing warn 6px dot in the consensus row. One-line
change, no layout impact. This is the only known deviation; everything else is on-system.

Proposed 2026-09-20 on the locked Overview design system (same tokens §1, shell §4, components §5).
Presentation only: no data, scoring, API or schema change. Live surface captured signed-in against
Dot & Key (latest scan 16 Sep 2026, 9 stored answers, Claude/Perplexity/Gemini — ChatGPT absent
because the Oxylabs trial is expired). Mockup: scratchpad `mentions-final.html` (dark + light + all
§6 states); a throwaway copy was served at `public/mentions-mock.html` for the review and **must be
deleted before any code/commit** (rule 5, no dummy files in the app).

Live component: `app/components/dashboard/MentionsPanel.tsx`. Two code paths exist — the legacy
summary feed (`MentionsPanel`) and the v3 verbatim view (`VerbatimMentions`), which is what a v3
workspace renders. This redesign targets the **v3 verbatim view** (the live one); the legacy path is
superseded and folds into the same layout when coded.

### 4.1 What the live page is today (verified in-browser)
- A one-line verdict, then two filter rows (presence · engine), then a flat scroll of answer cards.
- Each card: engine + collection method + date · a strip of up to ~9 chips (branded prompt, brand
  hit, position, no card, no citation, sentiment) · the prompt · the full answer text · a "why this
  counts" expander · and **every citation inline as a chip** (Perplexity answers carry 16–20).
- Verbatim honesty is the page's strength and is kept. Its weaknesses, from a client's seat:
  1. **The verdict contradicts its own filter.** Header reads "1 of 3 analysed discovery answers
     mention Dot & Key" while the filter chip reads "Mentioned (7)" — because 6 branded comparisons
     are excluded from the discovery verdict but counted in the filter. Two true numbers, no
     reconciliation on screen.
  2. **No synthesis.** "What are they saying about me?" needs reading 9 long answers. Tone is one
     chip per card, never summarised; the single negative answer looks identical to the 8 positives.
  3. **Citation overload.** 20 verified domain chips per card bury the signal; the owned citation
     (dotandkey.com, the AEO win) is lost in the pile.
  4. **Competitors named but not surfaced.** The v3 path highlights only the brand (competitors were
     dropped); "who got named instead of me" — the whole point of an absent answer — is invisible.
  5. **No cross-engine view.** The same question answered by 3 engines is scattered down the scroll,
     so consensus vs disagreement is impossible to see.
  6. **Read-only.** The v3 path has no next step (the QuickTask action exists only on the legacy path).

### 4.2 Redesign thesis — "read the room, then read the receipts"
Lead with synthesis so value lands in ~5 seconds; keep the verbatim answers as the proof beneath.
Same data, reorganised. No new metric, no new API.

### 4.3 Page structure (top → bottom)
1. **Header** — `h1` Mentions + one factual scope line:
   `Dot & Key · latest scan 16 Sep 2026 · 9 answers across 3 engines`. No imposed verdict.
2. **Synthesis band — three flat cards** (KPI-card grammar, one metric-hue 6px marker each).
   **Founder edit 2026-09-21: each card is header + number (+ bar) only — the descriptive line
   below the bar was cut as unnecessary.** The detail those lines carried is not lost; it lives in
   the answer feed below (the branded/open-market split is visible per group; the "named instead"
   competitors sit in the absent-answer block).
   - **Presence in answers** — "7 of 9 answers name you" + a thin `--vis` bar. The later-scan trend
     delta shows as a compact chip in the card header ("▲ 2 vs 14 Sep"), from the 2nd scan only —
     never as a line below the bar.
   - **How answers describe you** — tone of the 7 mentioned answers as a segmented bar
     (pos `--pos` / neg `--neg`). (The negative answer is still surfaced in the feed: the contested
     group's consensus row flags "Gemini named #1, favours rival".)
   - **Named alongside you** — count of rival brands co-mentioned (number only). Facts, not verdicts.
3. **Answers, grouped by question** — one flat card per prompt (engine rows *inside* the card, not
   nested cards, per the "no card-in-card" rule):
   - Group header: the prompt, a topic tag (Branded comparison / Open-market question), and a
     **cross-engine consensus row** — one dot + label per engine (`Claude named #1 · Perplexity
     named #1 · Gemini named #1`), dot coloured by sentiment (pos/neu/neg) or warn when absent.
   - Per-engine rows: quiet meta line (engine · method · date) + a **slim** chip set (position,
     sentiment as dot+word) + a 2-line answer preview with **brand (teal) and competitor (neutral)
     highlighting both restored** + "Show full answer · why this counts (N)".
   - **Citations collapsed to a summary:** "20 sources cited · 1 owned · dotandkey.com · See sources
     →" replaces 20 inline chips; owned sources surfaced distinctly in `--c-cit`.
   - **Absent groups** get an attention accent (warn-tinted hairline) and a plain-language block:
     "You're missing from 2 of 3 answers to this question. When AI answered it, it named Re'equil,
     Cetaphil, Bioderma, CeraVe and Neutrogena — not Dot & Key." + a "Turn into a task" action
     (dry-run: open; gated behind the same OFF-for-dry-run flag on license deployment, like Prompts).
4. **Filters kept, restyled** on the segmented control: presence (All/Mentioned/Without you) ·
   engine · and a new **By question / Flat** toggle (grouped default; Flat = today's per-answer list
   for power users). Filters select groups, never amputate an engine from a comparison.

### 4.4 Chip reduction
From ~9 chips per card to: position, sentiment (dot+word), and a quiet "branded comparison" tag when
relevant. `no card` / `no citation` fold into the citation summary line ("no sources cited") instead
of two negative chips; method/date drop to the meta line. Evidence stays behind "why this counts (N)".

### 4.5 States built (§6)
- **Loading** — skeletons in the exact final shape (3 synthesis cards + grouped list).
- **First scan** — real data, no trend line (Mentions is a snapshot).
- **Later scans** — presence card gains a delta line ("▲ 2 more answers name you vs the 14 Sep
  scan") and the scope line names the compared scan. Delta appears only from the 2nd scan.
- **No scan yet** — one card: "No answers stored yet. They appear here as each engine returns them."
- **Section error** — each synthesis card and the answers list fail independently ("Try again"); the
  rest of the page stays up.
- **Empty filter** — "No answers match these filters."

### 4.6 Honesty rules honoured
Verbatim answers shown unedited; branded vs discovery split stated, never merged; "not named" is its
own state, never a zero; `brandMentioned === null` (still analysing) is neither mentioned nor absent;
no internal labels leaked; every figure uses fields already in `V3DashboardExtras` / `V3VerbatimAnswer`
(`verbatim`, `verbatimTotal`, `brandMentioned`, `brandPosition`, `sentiment`, `isBranded`,
`citations`, `methodLabel`, `mentionEvidence`). "Named alongside / instead" reuses the competitor set
already parsed for highlighting on the legacy path — one small change: re-enable competitor
highlighting in the v3 answer text (the v3 path currently passes `[]` for competitors).

### 4.7 Open for founder
- Confirm the three synthesis cards and their copy (esp. the reconciled presence sub-line).
- Confirm "Turn into a task" belongs on Mentions (it routes to Tasks; dry-run open, flag OFF), or
  keep Mentions read-only and leave actioning to Recommendations.
- Confirm grouping-by-question as the default (vs today's flat per-answer list).
- Contrast measurement pass + light-theme polish render logged when coded (dark + light verified
  visually this pass).

---

## Section 5 — Competitors  ✅ DESIGN LOCKED (2026-09-21)

Proposed 2026-09-20 on the locked design system (tokens §1, shell §4, components §5). Presentation
only: no data, scoring, API or schema change. Live surface captured signed-in against Dot & Key
(latest completed scan 16 Sep 2026, 5 mentions across 3 AI responses; Claude/Perplexity/Gemini —
ChatGPT absent, Oxylabs trial expired), dark + light. Mockup: scratchpad `competitors-redesign.html`
(dark + light + all §6 states); a throwaway copy was served at `public/competitors-redesign.html`
for the review and **must be deleted before any code/commit** (rule 5, no dummy files in the app).

Live components in scope: `app/components/dashboard/CompetitorsPanel.tsx` (leaderboard + detected
brands) and `CompetitorBattleground.tsx` (verdict strip · prompts-they-win · head-to-head · citation
share), with the `cb-*` block in `app/dashboard.css`. `CompetitorRadarCard.tsx` is not rendered on
this page (confirm drop).

### 5.1 What the live page is today (verified in-browser)
Top→bottom: verdict strip (`#3 of 8 · 20% SoV` + amber "Biggest threat" pill) · **Prompts they win**
· **Head-to-head** (picker, VS scoreboard, stats, engine-edge bars, why-they-win) · **Citation share**
· **Brand leaderboard** (table) · detected-brands toggle. Its verbatim/real-data honesty is a strength
and is kept. Weaknesses, from a client's seat:
1. **The page leads with the same prompt four times.** "Prompts they win" printed one prompt
   ("alternatives to Minimalist skincare…") once per engine/competitor combo — one problem looked
   like four, and the real signal (you're *absent*) was buried in repetition.
2. **Share of voice — the section's headline metric — is a number in a table at the very bottom,**
   below citation share. SoV is a proportion; showing it without a visual proportion wastes the one
   thing it is for.
3. **Citation share rendered 0 / 0 / 100 % as a full grey bar** — an empty module dressed as data.
4. **Dead columns.** Visibility and W/W were "—" on every row (no history yet), taking width and
   signalling nothing.
5. **Off-system chrome:** brand avatar circles, uppercase tracked labels (`PROMPTS WON`,
   `THEIR AVG POSITION`…), engine abbreviations (GPT/CLD/PPX/GEM), red used decoratively (the rival's
   big number, edge bars, a gradient citation bar), 600/700 weights, and nested stat boxes
   (card-in-card) — all disallowed by the locked system.

### 5.2 Redesign thesis — one comparison grammar, worst-first, promote the proportion
Turn five co-equal blocks into a top→bottom narrative and make **share of voice the hero**, rendered
in the system's reusable ranked-bar grammar so the split is readable in ~3 seconds. Same data, no new
metric, no new API.

### 5.3 Page structure (top → bottom)
1. **Headline band** (replaces the verdict strip). Big `#3` / "of 8 tracked brands"; facts row
   `20% share of voice · 5 mentions across 3 AI responses · <trend or "No earlier scan to compare
   yet">`. The amber "Biggest threat" alarm becomes a calm, factual, tappable line —
   "Most often ahead of you: **Minimalist**, in 3 answers →" (jumps to head-to-head). Neutral grey
   dot, no amber. Fact, not verdict (honours no-imposed-verdicts).
2. **Share of voice — the ranked-bar module** (promoted to the top). System `.rows/.r` grammar,
   **one continuous table** (founder ruling 2026-09-21: no category grouping — an earlier
   "In the running / Not named yet" split was rejected for breaking the table). Row = rank · brand
   (your row highlighted, `--acc` bar + `--hl` tint + "You") · proportional bar (rivals `--c-sov`,
   you `--acc`) · %. **Rank is the leftmost number (1..N) — that is the leaderboard rank.** Secondary
   line under the bar is **mention count only** ("3 mentions" / "0 mentions") — the founder rejected
   any "ranked #X" / avg-position text under the bar; within-answer average position lives in the
   head-to-head, not this list. Sorted SoV desc; zeros honest (empty `--track` + "0 mentions" + "0%").
   **Add competitor** is a filled teal CTA (`--btn`) at the card foot (moved from the header, 09-21),
   with detected brands as quiet quick-adds beside it ("Also seen in answers, not tracked: … Add
   these"). Dead columns removed, replaced by one honesty note: "Week-over-week and visibility appear
   once a second scan gives something to compare."
3. **Prompts you lose** (was "Prompts they win"). **Accordion, one collapsed row per prompt**
   (founder ruling 2026-09-21, replacing an earlier always-open grouped layout that was rejected):
   the collapsed row is only the prompt text + a chevron, and every losing prompt is listed (no
   "show more" cap). Clicking a row opens a dropdown with the engine-by-engine breakdown: full engine
   name · rival + their rank · "You ranked #N" / "You are absent" (`--neg` text only), then the
   **Create task** button at the foot of the dropdown, a filled teal CTA (`--btn`/`--on-btn`, same as
   Add competitor; one per prompt, was one per row). No
   engine-abbreviation badges (GPT/CLD/PPX/GEM or their 3-letter replacements) anywhere. Worst-first
   ordering kept (absent before out-ranked). Multiple rows can be open at once.
4. **Head-to-head** (kept — it's strong — de-escalated + on-system). Picker as a segmented control;
   scoreboard neutral (your number `--acc`, rival `--t1`, no red big number); stats as plain
   label/value pairs (no nested boxes). **Per-engine mention rate = the "tug-of-war" diverging bar
   (founder pick 2026-09-21, Option 1 of 4 mocked):** each engine bar splits from a centre line, your
   share (`--acc`) grows left, the rival's (`--t3`) grows right, value labels at each end, a
   "← Dot & Key | Rival →" caption. No red. "Why they rank ahead" (renamed from "Why they win").
5. **Citation share: REMOVED from this page** (founder ruling 2026-09-21). The live page's bottom
   "Citation share" block is dropped; citations live under Sources. The Competitors page ends at
   Head-to-head.
6. **"See how this moved"** (Share-of-voice header link, later scans only, toggles Hide). Opens a card
   under the ranked list: "How share of voice moved" — a line chart of share of voice across the last
   completed scans (you `--acc` weight 2.5, top rival `--c-sov`, others `--t3`; hollow prior points,
   solid latest, end-of-line brand labels, 0-60% gridlines `--track`, axis text `--t3`), then a table
   Brand · Previous scan · Latest scan · Change (▲/▼ pts, `--pos`/`--neg`, dash when unchanged). Needs
   at least 2 completed scans; never shown on a first scan. The mock's numbers are illustrative only.

### 5.4 States built (§6)
- **Loading** — skeletons in the exact final shape (headline band + ranked rows + grouped list).
- **First scan** — real data, no trend (Dot & Key today).
- **Later scans** — headline "▲ up 1 place", SoV "See how this moved →" + your row "▲ N pts vs last
  scan". Trend appears **only from the 2nd scan**.
- **No scan yet** — one card: "No scan data yet" + "Run a fresh check".
- **Section error** — one section (e.g. Prompts you lose) shows an inline "This section couldn't load
  · Try again"; the rest of the page stays up to date.
Dark + light verified visually this pass.

### 5.5 Tokens / type / contrast
- Migrate the `cb-*` block off legacy tokens (`--ink-*`, `--accent-deep/-bright`, decorative `--neg`)
  to system tokens (`--t1/2/3`, `--hr`, `--acc`, `--c-sov`, `--vis`, `--track`, `--pos/--neg` for
  arrows only). Weights **400/500 only**. Contrast measured both themes at code time (target ≥ 4.5:1
  text / ≥ 3:1 marker).

### 5.6 Decided / open
- **Decided 2026-09-21:** head-to-head engine visual = tug-of-war (Option 1); Share-of-voice stays
  one continuous table (no category grouping); mention count only under the bar (no rank/avg-position
  text); rank = the leaderboard row number; Add-competitor = colored CTA at the card foot; Create task
  = same colored CTA; Citation share removed; "See how this moved" = share-of-voice line + change table.
- Still open: naming "Prompts you lose" vs "Prompts they win"; rival hue consistency (`--c-sov` in SoV
  bars, `--t3` grey in the tug-of-war); confirm `CompetitorRadarCard.tsx` is unused and can be dropped.

---

## Section — Traffic  ✅ DESIGN LOCKED 2026-09-21

Presentation only: no data, scoring, API or schema change. On the locked design system (tokens §1,
shell §4, components §5; new work uses `tv-*` classes only). Live surface captured signed-in against
Dot & Key, dark + light. Mockup PNGs (dark + light + states) in the session scratchpad
`traffic/01–06`; nothing was added to `public/` or the repo.

Live component: `app/components/dashboard/InsightsPanel.tsx` (541 lines, old `dash-*` / `tf-*` /
`pp-echip` classes) rendered from `DashboardPageInner.tsx` for `activeTab === "traffic"`.
Data: `/api/workspace/ga4` (`Ga4Traffic`: visits, users, previousVisits, momChangePct,
trafficSharePct, bySource, topPages, unknownAiLikeSources, fetchedAt) + `/api/workspace/insights`.

### T.1 What the live page is today (verified in-browser, Dot & Key)
- Page is called Traffic but is four pages in one: Executive summary, AI search traffic (GA4),
  LLM ranking, Competitor weakness radar, Prompt performance ranking. Only the GA4 card is traffic.
- Dot & Key has **no GA4 data**: the GA4 card reads "GA4 integration isn't configured on ClerAEO's
  side yet." (the local env has no `GA4_SERVICE_ACCOUNT_JSON`; `/api/workspace/ga4` returns
  `not_configured`). The connect form is not even reachable in this state. So the client's Traffic
  page today shows zero traffic.
- The rest of the page repeats other sections: visibility % and "strongest platform" (Overview /
  Visibility), LLM ranking (Visibility by engine), weakness radar (Competitors), prompt ranking
  (Prompts). It also carries advice and verdicts ("Consider doubling down there", "Take Action →",
  "Confidence: High"), an internal `insight_v1` string, GPT/CLD abbreviation chips and an amber-bar
  card. All disallowed by the design system.

### T.2 Redesign thesis
The client's question is "is AI sending me customers, from which assistant, to which pages?" The
page answers only that. Everything else goes back to the section that owns it.

### T.3 Page structure (top → bottom)
1. **Header:** `h1` Traffic · "Visits AI assistants sent to your site, and the pages they landed
   on." · scope line `Dot & Key · Google Analytics 4 · last 30 days to <date> · synced <ago>`.
   No date-range control (only 30 days exists; the old 7/30/90 stubs are dropped, not shown dead).
2. **KPI row (4 cards, KPI grammar, no hue wash) [v2 2026-09-21]:** AI visits (delta line "▲ 33
   (18.2%) vs previous 30 days" only when `previousVisits` exists; absolute change always printed
   next to the %, so 3 to 6 does not read as a bare "+100%") · Users · Share of all traffic (only
   when `trafficSharePct` is non-null) · Top assistant (name + "55% of AI visits", from `bySource`).
   "AI sources sending visits" was demoted from a card to the footnote under the assistants list.
3. **Answers, citations and visits** (renamed from "From answer to visit": that title implied a
   causal funnel, which we do not observe; caption now says "not steps of one funnel"): one flat card, three columns, three separate real counts, no
   conversion rate computed between them: answers that name you (Overview visibility, links to
   Visibility) · citations that point to your site (Sources owned-citation count, links to Sources) ·
   visits from AI sources (GA4). Works with **no GA4**: the third column reads "No data · Connect
   Google Analytics to count them", so the client sees the first two facts today.
4. **Visits by AI assistant:** `.rows` ranked bars from `bySource`, source domain mapped to a plain
   name (chatgpt.com to ChatGPT). **Older addresses of the same assistant are summed into one row**
   (chat.openai.com into ChatGPT, bard.google.com into Gemini), domains listed in `--t3`, label
   truncates with ellipsis, then share % and visits. One line under:
   "The other N AI sources we track sent no visits in this period." No abbreviation chips.
5. **Where AI visitors land:** one flat card table from `topPages`: Page · Share of AI visits (4px
   `--vis` bar + %) · **Cited in AI answers** ("4 answers" / "None", the count of stored answers whose
   citations point at that page; only rendered when the workspace has at least one owned citation) ·
   Visits. This join of two existing payloads (topPages x Sources citations, paths normalised: no
   query string, no trailing slash) is the highest-value use of data we already hold. **Founder
   decision needed:** it is a UI-layer join of two API results, not a schema change, but it is more
   than restyling. Section sub-line "Top 8 pages · X of Y AI visits".
6. **"These counts are a floor"** (was the amber-bar "Your AI traffic is undercounted"): one flat
   card, same honest copy tightened, plain `--hr` border (no accent bar), "Read more" link. Any
   `unknownAiLikeSources` shown as one plain sentence when present.
7. **Not connected state [v2]:** the **Connect Google Analytics 4** card is now FIRST (it is the only
   path to the value this page exists for), then the three-count card, then the floor note. Steps:
   add the service-account email as Viewer (Copy field) · paste the numeric property ID + the one
   filled `Connect` button, with the hint "Numbers only. This is not the measurement ID that starts
   with G-." · "Not the Google Analytics admin? Copy these steps for them" (copies plain text, for
   the common case where the marketer cannot add users) · "What you will see" list. The setup form
   is always reachable when `state` is anything but connected (today it is hidden by
   `not_configured`).

### T.4 Removed from Traffic (each has an existing home; flagged for founder)
| Live block | Goes to |
|---|---|
| Executive summary (visibility %, "Improving", strongest platform) | Overview / Visibility already show it |
| LLM ranking | Visibility, "By engine" |
| Competitor weakness radar | **Correction 2026-09-21: it has NO home in the locked Competitors design.** Head-to-head shows per-engine rates for you vs one picked rival, so the raw facts exist, but nothing ranks where each rival is weakest. Recommendation: retire the radar and its invented "potential gain" High/Medium/Low label; optionally add one fact line "Weakest on <engine>" to the head-to-head rival header, only when the rival's engine rates differ. Live data is degenerate today (0% vs 0%, yet it says "Consider doubling down"). Founder to decide; Competitors is not edited here. |
| Prompt performance ranking (top / weakest / momentum, 14-day lock) | **No home in the locked Prompts spec** (open, see T.7) |
| "Today's biggest opportunity … Take Action →" | Already removed by founder; Recommendations owns it |
| `insight_v1` version string, "Confidence: High" | Dropped (internal label / imposed verdict) |

### T.5 States built (§6)
Loading (skeletons in final shape) · connected first sync (no earlier period, no delta) ·
connected later period (delta line) · connected with **0 AI visits** (written out, distinct from
"No data") · not connected (live today) · access removed / property not found (`Reconnect`) ·
sync failed, last numbers kept (`api_error`, stale) · one section fails ("Try again", rest stay up) ·
not available on our side (`not_configured`, nothing for the client to do) · landing pages empty.

### T.5b Stress test 2026-09-21 (all fixed in the v2 mocks unless noted)
- **Extreme magnitudes** (1,284,392 visits, +349%, 12.4% share, all 10 sources sending, 130-character
  landing path with query string): thousands separators keep tabular alignment; long path
  truncates with an ellipsis (full path in the tooltip); KPI value truncates instead of wrapping.
  Found: "ChatGPT (older address)" rows wrapped and cluttered, so older addresses are now summed into
  the assistant. Found: a long assistant name crowded the Top-assistant card, so name is "Copilot"
  and `.kv` truncates.
- **Tiny bases:** absolute change printed beside %; a jump from 3 to 6 reads "▲ 3 (100%)".
- **Single source / zero sources:** one row is valid; zero visits shows the written-out "0" state.
- **Mixed scopes on one page:** the top-bar scan and topic filters do not affect GA4 (fixed 30
  days). Each figure states its own scope ("Latest scan, 16 Sep" vs "Last 30 days"). **Open, shell
  pass:** hide or disable the scan/topic filters on Traffic so they do not imply a filter.
- **Setup friction:** property-ID vs measurement-ID confusion, non-admin marketers, and a failed
  connect now each have a designed answer (hint, "copy these steps", inline error under the field).
- **Contrast** (computed, both themes): secondary text on card 6.8 / 6.9, tertiary on card 5.3 / 5.6,
  on page 5.7 / 5.1, link on card 8.0 / 5.2, button text 6.5 / 5.2, pos 7.9 / 5.0, neg 6.0 / 5.4;
  markers: bar on track 6.0 / 3.1, warn dot 7.4 / 4.6 (all ≥ 4.5 text, ≥ 3 marker).
- **Not covered:** 1024px and phone (deferred by the system); real GA4 data (no credentials locally).

### T.6 Honesty rules honoured
Every number is a field already returned by `Ga4Traffic` / the Overview and Sources figures. No
trend line and no sparkline: GA4 is fetched as one 30-day aggregate, so there is no real time
series (rule 6). Per-assistant change is not shown: only the total has a previous period. The
"From answer to visit" columns are never divided into a conversion rate. Illustrative visit numbers
appear only in the connected mock PNGs, banner-labelled; nothing is added to the live app.

### T.7 Founder decisions (2026-09-21) and what stays open
**Decided:**
- **Competitor weakness radar: RETIRED**, not moved. Also drops its "potential gain" High/Medium/Low
  label. The optional "Weakest on <engine>" line in Competitors head-to-head is NOT adopted.
- **"Cited in AI answers" column: APPROVED** on Where AI visitors land (UI-layer join of `topPages`
  and Sources citations, paths normalised, column hidden when the workspace has no owned citation).
- Design locked, coded once in the final build pass with the other sections. Nothing coded, pushed
  or deployed.

**Still open (carried over):**
- Prompt performance ranking (top / weakest / fastest improving, 14-day lock): removed from Traffic
  and still has no home in the locked Prompts spec. Retire or place; undecided.
- Shell pass: hide or disable the scan/topic top-bar filters on Traffic (GA4 is fixed at 30 days).
- Follow-up needing a fetch change (outside presentation-only): GA4 visits by day for a real 30-day
  line and per-assistant change.
- Production: confirm `GA4_SERVICE_ACCOUNT_JSON` is set in Vercel.

**Build notes for the code pass:** sum older addresses into their assistant (chat.openai.com into
ChatGPT, bard.google.com into Gemini); absolute + % change; `.kv` and path truncate with ellipsis;
`tv-*` classes only, old `dash-*` / `tf-*` / `pp-echip` usage removed from `InsightsPanel.tsx`;
setup form reachable for every non-connected `state`; no internal `insight_v1` string shown.

### T.7-old Open for founder (superseded above)
1. Confirm dropping the four repeated blocks from Traffic (T.4), and pick a home for **Prompt
   performance ranking** (top / weakest / fastest improving) or retire it.
2. Confirm "From answer to visit" (facts side by side, no conversion rate) belongs on Traffic.
3. **Recommended follow-up, not in this pass (needs a fetch change, so outside "presentation
   only"):** ask GA4 for visits by day so Traffic can draw a real 30-day line and per-assistant
   change. Free tier, no new service.
4. Production check: confirm `GA4_SERVICE_ACCOUNT_JSON` is set in Vercel. If not, every client sees
   the "not available on our side" state.

## Section 6 — Sources  ✅ DESIGN LOCKED (2026-09-21)

Locked with founder 2026-09-21 (all four open decisions answered yes). On the locked design system
(tokens §1, shell §4, components §5 pasted verbatim; new work uses `sr-*`-style scoped classes only,
tokens only, weights 400/500). Presentation only, with one small read-only exception (6.6 #3).
Live surface captured signed-in against Dot & Key (7-day window, 113 citations, 69 domains, 18
answers; Claude + Perplexity citations, Gemini via a redirect wrapper), dark + light. Mock PNGs:
`docs/Dashboard Redesign/sources-mock/` (main, By type, loading, states; dark + light). The HTML
source was scratchpad-only and is not in the repo (rule 5: no mock files in the app).

Live components in scope: `app/components/dashboard/SourcesPanel.tsx` (448 lines), fed by
`/api/workspace/sources`; logic in `lib/citation-analysis.ts`, `lib/source-types.ts`,
`lib/page-check.ts`. `CitationsCard.tsx` is not the live view (confirm at build time).

### 6.1 What the live page is today (verified in-browser and against the API payload)
1. **Headline is a circular verdict.** "Most of your AI story is told by other sites" pill plus the
   insight banner ("largest missed opportunity: Other"). "Other" = no classification rule matched
   (45 of 69 domains, 63.7% of citations), so the verdict is unactionable and imposed.
2. **Source health scores are misleading.** `buildSourceHealth` sets "brand occurrences" to *every*
   citation of that type (`lib/citation-analysis.ts:292`), not citations that mention the brand. UGC
   reads 100/100 while own-site citations are 0.
3. **The table is per page, not per domain.** smytten.com and skinsort.com repeat 6 to 7 times;
   15 of 69 domains have several rows, hiding who dominates.
4. **Brand on page is N/A on every row** (a dead column), and "Domains to Win" never renders
   because it depends on that column.
5. **Citation gaps** (the most actionable block) sits at the bottom as a wall of repeated
   "Example prompts" and "→ Investigate…" lines.

### 6.2 Redesign thesis
Lead with facts, rank who AI cites in the system's ranked-bar grammar, promote the actionable gap
list above the raw table, and roll pages up into domains. Same data, no new metric.

### 6.3 Page structure (top → bottom)
1. **Header** — `h1` Sources + scope line `Dot & Key · 7-day window to 21 Sep 2026 · 113 citations
   across 69 domains · from 18 answers`. 7 days / 30 days on the `.seg` control at the right.
2. **KPI band, four flat cards** (Overview KPI anatomy: label + 6px `--c-cit` marker, 30px value,
   one context line): **Citations** 113 "From 18 answers" · **Domains** 69 "Top 10 supply 44
   citations (38.9%)" · **Your own site** 0 "0 of 113 citations" (a measured zero) · **Pages that
   mention you** "No data" "Checked weekly, none complete yet" (not a zero).
3. **Who AI cites** — the one ranked-bar module, toggle **By domain · By type**. Row = rank ·
   domain (chevron) with a quiet sub-line `type · engines (full names) · N pages` · proportional
   `--c-cit` bar · count and share. Rival-owned domains carry "Rival site: <brand>". Row expands
   in place (no nested card) to its cited pages with per-page counts. Footer states two facts:
   "49 of 69 domains are cited exactly once. 10 are cited by more than one engine." Default top 10,
   "Show all 69 domains". **By type** is the same grammar, sorted by count, six rows, "Not classified"
   with "no classification rule matched" and a "How types are assigned" link.
4. **Where rivals are cited and you are not** (was Citation gaps, promoted above the full table).
   Accordion, one collapsed row per domain: domain + type · rivals named (first 3, "+N") · prompt
   count. Open row shows the exact prompts with the engine's full name, a fact line ("2 rival
   citations · 3 rival brands · you are not cited on this domain") and one filled **Create task**
   button (`--btn`), as on Competitors. Existing rank order kept; existing `displayed` cap kept.
5. **All cited pages** — the URL-level table, moved to the bottom, with search and a type `.seg`.
   Columns: Page · Type · Engines · Citations · Prompts. "Show more" paging (10 of 100 shown).
   The dead Brand-on-page column is removed and replaced by one honesty note: "Whether each page
   mentions you is checked weekly. That filter appears here once a check completes." When checks
   exist, a "Doesn't mention you" filter appears here and absorbs the old "Domains to Win".

### 6.4 What each live element became (nothing useful lost)
| Live element | New home |
|---|---|
| Verdict pill + insight banner | **Removed** (imposed, circular). Facts sit in the KPI context lines and module footer |
| Citation summary stats | KPI band |
| Stacked source-mix bar + legend | **By type** view of the module |
| Source health score chips | **Removed** (mislabelled, see 6.1 #2). No formula change |
| All sources table | "All cited pages" + domain rollup in the module |
| Type "Why?" tooltip | "How types are assigned" link and rule text on the expanded page rows |
| Brand-on-page column / Domains to Win | Weekly-check note; "Doesn't mention you" filter once data exists |
| Citation gaps + per-gap action label | "Where rivals are cited and you are not" + Create task |

### 6.5 States built (§6)
Loading (skeletons in the exact final shape) · first scan (real data, no trend; this is the live
render) · **small sample** (under 20 citations: keep the existing cold-start guard, show the
count with "Small sample, so ranks can shift with one answer") · later scans (Citations card and
rows gain "▲ N vs previous 7 days") · no scan yet ("No citations yet" + Run a fresh check) ·
empty window ("No citations in this window") · section error (one section shows "couldn't load ·
Try again", the rest stays up). Dark + light rendered.

### 6.6 Decided (founder, 2026-09-21)
1. **Drop the Source health scores** from the UI. The formula is untouched (fixing it would be a
   data change, out of scope).
2. **Rename "Other" to "Not classified"** everywhere it is shown.
3. **Later-scan deltas included.** Needs a **read-only prior-window query** on the existing stored
   data (no schema change, no new API). Delta appears only from the second scan.
4. **Create task on Sources = yes**, open for the dry run, behind the same flag that is OFF for the
   dry run and switches on at license deployment (same rule as Mentions and Prompts).

### 6.7 Honesty and system rules honoured
No verdicts (facts only) · "No data" vs "0" distinct · no dummy data in the app · full engine names
(no GPT/CLD/PPX/GEM) · citation hue `--c-cit` only as 6px markers and bar fills inside the module
· type shown as plain text, no coloured chips · no red/green except delta arrows.

### 6.8 Data issues found, not fixed (open, none are presentation)
- **Gemini citations arrive as `vertexaisearch.cloud.google.com`**, a redirect wrapper, so the real
  site is hidden and it shows as a "source" in the gap list. Needs a resolver (data work).
- **beminimalist.co (a rival's own site) is not tagged competitor-owned**; only The Derma Co and
  Mama Earth are. Alias detection gap.
- **Classification coverage is weak**: 63.7% of citations fall in Not classified.
- Verify at build time that `CitationsCard.tsx` is unused.
- Contrast pass (measured, both themes) and the adversarial logic + UI agents run at code time.

---

## Section — Recommendations  ✅ DESIGN LOCKED (2026-09-21)

Presentation only: no data, scoring, API or schema change. On the locked design system (tokens §1,
shell §4, components §5; new work uses `rc-*` classes only). Live surface captured signed-in against
Dot & Key (16 Sep scan, 22 open recommendations, 9 locked, 0 of 3 opens used), dark. Mock PNGs (dark +
light, main, drawer, states): `docs/Dashboard Redesign/recommendations-mock/`. The HTML source was
scratchpad-only (rule 5: no mock files in the app). No card was opened during capture (an open uses a
weekly quota and starts a brief-generation LLM call).

Live component: `app/components/dashboard/OpportunitiesPanel.tsx` (1,123 lines, old `dash-*` / `kse-*` /
`cb-verdict` classes) rendered from `DashboardPageInner.tsx` for `activeTab === "recommendations"`.
Data: `/api/workspace/opportunities` (`OpportunityRow`: recType, title, whyThisExists, recommendation,
fixSteps, evidence, impactBreakdown, effort, confidence, displayPriority, critical, status, locked,
affectedPrompts, fixedButtonLabel), `/api/workspace/tasks` for proof.

### R.1 What the live page is today
- Called "Opportunities" while the sidebar says "Recommendations".
- The same items appear four times: "This week's plan", the "Where to spend effort" quadrant, the
  Quick wins chips and the full list. The quadrant dots stacked on top of each other (all 22 sit at
  three effort values, impact 89 to 100, ten tied at 100), two of four quadrants were empty, and it
  used emoji as icons.
- 19 of 22 carry "critical"; three cards share the title "3 untracked brands appearing in your prompts".
- "+8.0 pts" is capped at 8 and its tooltip cites the old composite's 50% weight; the Track-prompt
  cards show "Very High gain" while touching 0 prompts.
- Opportunity score 73 (average of top-10 rank scores) means nothing to a client.
- Brand Kit form sits in the middle of the page and pushes the list down.
- Seven identical "Content Gap detected · Upgrade to unlock" rows.
- The proof sparkline (`kse-proof-spark`) draws a hard-coded curve from `aggregatePp`, not a real
  time series (breaks rule 6).
- Off-system: emoji icons, uppercase tracked labels, star ratings, 600/700 weights.

### R.2 Page structure (top to bottom)
1. **Header:** `h1` Recommendations, "What to change so AI assistants name you more often.", scope
   line `Dot & Key · from the 16 Sep 2026 scan · 22 open, touching 6 of your 20 tracked prompts`.
   `Refresh recommendations` as a quiet `.fb` button at the right (the one filled button stays "Run a
   fresh check" in the top bar).
2. **Four KPI cards** (Overview KPI anatomy, metric-hue 6px marker, no wash): **Open** 22 ("Across 5
   types of change") · **Critical** 19 ("Impact score 80 or higher", View link) · **Quick wins** 9
   ("15 minutes or less each", View link) · **Done** 0 ("Measured 28 days after you mark one done").
   Replaces the 5-stat block, the "+8.0 pts" banner and the opportunity score.
3. **Quick wins | Highest impact,** two flat cards side by side, top 3 each, "See all 9" / "See all 22".
   Row = recommendation title, the asset to create in teal text, and (Quick wins only) the effort at
   the right. Quick wins order: impact, then prompts reached. Highest impact order: impact, then
   prompts reached (ten tie at 100). No score number is printed on the cards.
4. **Visibility over time** (concept B, founder pick 2026-09-21): the real visibility line across
   completed scans with a dashed vertical marker on the day each recommendation was marked done; the
   area after the first marker is tinted; hollow prior points, solid latest point with its value; y
   axis 0 to 60% (`--track` grid), x axis scan dates (`--t3`). Caption: "Dashed lines mark the day you
   marked a recommendation done. Movement is observed next to the action, not proof it caused the
   change." **RULE (founder, 2026-09-21): the line appears only from the 3rd completed scan.** With 1
   or 2 completed scans the section shows a **single bar** instead: the latest visibility as one `--vis`
   bar on a `--track` (the `.r` ranked-bar grammar), with its value and scan date, and no line, no
   markers, no "collecting data" wording. From the 3rd scan the line replaces the bar. Never a drawn
   or smoothed curve without real points. (Ship markers appear once at least one recommendation is
   done.)
5. **All recommendations:** status tabs on `.seg` (To do 22 · In progress · Done · Dismissed, replaces
   nine filter buttons) · lens `.seg` (All · Critical 19 · Quick wins 9 · Highest impact) · grouping
   `.seg` (By type default · By effort · Flat) · search · Sort. Groups are flat cards (no card in card),
   named by what you would build: Get cited on other sites (11) · Win prompts a rival holds (6) ·
   Track brands AI names (3) · Fix one engine (1) · Cover a weak topic (1). Empty and small groups
   collapse; the first three show 3 to 5 rows with "Show N more".
   Row columns: **Recommendation** (title only, no sub-lines, no bullets) · **Asset to create** (teal
   text, `--acc`) · **Priority** (6px dot + "Critical" when `critical`, and "Quick win" when
   `displayPriority` is Quick Win) · **Effort** · **Confidence** (6px dot + word) · **Prompts**
   (count, dash when 0) · chevron.
6. **Brand Kit removed from this page.** It moves to Settings (founder, 2026-09-21); the drawer's
   brief section links to it.

### R.3 Detail drawer (opens from any row, right side, card style over a dimmed page)
Same pattern as the Prompts opportunity drawer (§2.1c). Header: recommendation title, "Asset to create:"
in teal, then Critical · effort · confidence · owner; close. Sections in order: **What you can get**
(two lines: the outcome from `expectedOutcome`, and reach "N of your 20 prompts, on N AI engines") ·
**Why this exists** (`whyThisExists`) · **What to do** (`recommendation` + numbered `fixSteps`) ·
**The N prompts behind it** with each engine's full name (from `evidence`, basis line from
`confidenceSources`) · **How this was scored** (prompts affected, rival dominance, visibility gap bars
from `impactBreakdown`, formula line) · **Brief** (generate/regenerate, Brand Kit link to Settings).
Footer: one filled button using the row's own `fixedButtonLabel` ("Mark as published", "Add to
tracking") · Start working · Not relevant.

### R.4 States built (§6)
Loading (skeletons in final shape) · first and second scan (live today: real data, the single
visibility bar instead of the line, no arrows) · 3rd scan onward (line with ship markers; rows gain ▲/▼ "impact 89 to 94" only when `previousImpact` differs) ·
no scan yet · nothing open · section error (list fails, summary stays) · empty filter · Done tab with
no measured result ("Nothing marked done yet", day 28 / day 60 explained) · Done tab once measured
(real before → after only, "No data" when no baseline) · plan gate ON (opens meter + one "9 more
detected · Unlock with Pro" row; flag OFF for the dry run, per the same rule as Prompts, Mentions,
Sources).

### R.5 Removed, and why
| Live element | Decision |
|---|---|
| "Where to spend effort" quadrant | Removed. Dots stacked, two quadrants empty, emoji icons, duplicated the list. Quick wins + Highest impact cards answer the same question |
| "+8.0 pts" and "Very High gain" / "EST. GAIN" | Removed (capped fudge; stale 50% weight; shown on 0-prompt recommendations) |
| Opportunity score | Removed (founder, 2026-09-21) |
| Hero "This week's plan" tiles, Quick wins chips | Replaced by the two side-by-side cards |
| Star ROI, emoji, uppercase labels, "Strategic" / "Nice to have" labels, "Impact 100" numbers | Removed from rows and cards (never requested) |
| Brand Kit form | Moved out of this page to Settings |
| Proof section with hard-coded sparkline | Removed. Real before → after appears on the Done tab only once measured |
| Seven identical locked rows | One "N more detected" row, behind the gate flag |

### R.6 Founder decisions (2026-09-21)
- Drop the opportunity score; drop the "+8.0 pts" claim; drop the fake proof sparkline.
- Asset to create is shown as **teal text**, not a tile or icon (a first attempt with icon tiles was
  rejected). This is a founder-approved exception to "teal = button + links + active nav".
- Rows show the title only; no sub-lines or bullets. The two "what you can get" lines live in the
  drawer only.
- "Strategic" and "Impact N" are not shown. Critical and Quick win are.
- Proof concept **B** chosen (visibility line with ship markers), shown only from the 3rd completed scan; a single bar until then. Concepts A (coverage strip "up to
  +N pts"), C (before/after bars) and D (prompt × engine grid) were mocked and **not adopted for now**.
- Brand Kit moves to Settings.
- Points claim, if ever added: only a ceiling ("up to", prompts touched ÷ tracked prompts) before
  acting and measured before/after after; never "because you did this".

### R.7 Open (data or later, not presentation)
- 3 of 11 "Get cited on…" items are unactionable: `thedeconstruct.in` and `drsheths.com` are rival
  brands' own sites, and `vertexaisearch.cloud.google.com` is a redirect wrapper (same resolver gap
  as Sources 6.8). Detector fix.
- `recommendation` text and `fixSteps` disagree on content_gap rows ("Pitch journalists" vs "Create a
  page…"). Data.
- Sources ("Where rivals are cited and you are not") and Competitors ("Prompts you lose") both carry a
  Create task for the same gaps; Recommendations should own the action. Their specs are locked and
  were not edited here.
- The drawer's "Blocked by: Cannibalization recommendation" string is hard-coded regardless of the
  real blocker (`OpportunitiesPanel.tsx:804`).
- The top 3 by impact ÷ effort would be three setup "Track brands" items that touch 0 prompts; the
  Quick wins card uses impact then prompts reached instead.
- Brand Kit needs its new home in Settings (BrandPanel or a Settings section).
- Concept B needs the scan history query and the ship dates (`fixedAt`); read-only, no schema change.
- Shell pass: the top-bar scan/topic filters do not scope this page's line chart.
- Contrast pass (measured, both themes) and the adversarial logic + UI agents run at code time.
- Vault: `docs/brain/02-features/Recommendation Engine.md` and `Change History.md` to be updated when
  coded (rule: work is not done until its note is).

## Section — Tasks  ✅ DESIGN LOCKED (2026-09-21)

Locked with founder 2026-09-21 ("looks fine, lock this one") after two design rounds. On the locked
design system (tokens §1, shell §4, components §5 pasted verbatim; new work uses `tk3-*`-style scoped
classes only, tokens only, weights 400/500). Presentation only: no data, scoring, API or schema
change. Live surface captured signed-in against Dot & Key on the deployed app (0 tasks, so the live
reference is the empty state, dark + light). Mock was built as a throwaway in-browser overlay with 56
illustrative tasks (banner-labelled "Mock, illustrative data only"); nothing was added to `public/` or
the repo and no HTML source is kept (rule 5).

Live component in scope: `app/components/dashboard/TasksPanel.tsx` (672 lines, old `dash-*` / `tk-*` /
`cb-verdict` classes), fed by `/api/workspace/tasks`; logic in `lib/tasks/store.ts` and
`lib/tasks/attribution.ts` (untouched).

### T2.1 What the live page is today (verified in-browser)
1. **Empty state points nowhere:** "Click Fixed on a scorecard in Opportunities". Opportunities was
   folded into Recommendations and Prompts, so the instruction is stale.
2. **Five zero-count boxes** (verdict line, four summary chips, filter buttons) for an empty list; the
   page never explains what a task is for.
3. **Clutter when populated:** the verdict strip, chip row, final-measurements line, five filter
   buttons, a card per task with dot, origin, status pill, stepper and a trend card all compete at once.
4. **The headline claim is biased:** "Shipped work has moved visibility +X pp on average" averages only
   tasks whose result is not "no measurable change", so it drops the flat ones and reads as causation.
5. **Data we hold and never show:** the affected prompts of each task (`affectedPromptsAtShip` and the
   opportunity snapshot are already in the API payload), and per-prompt before/after (`perPrompt` on
   the result) is hidden behind a toggle.

### T2.2 Redesign thesis
One control, one list, columns that fit the stage, detail in a drawer. The client's questions are
"what do I do next", "is it working", "what exactly did it touch", "when will I know". Each is answered
once, in the place it belongs. No KPI cards, no invented numbers.

### T2.3 Page structure (top → bottom)
1. **Header:** `h1` Tasks · "Fixes you commit to, and what happened to AI visibility after you shipped
   them."
2. **One segmented control with counts:** All · To do · Measuring · Results (`.seg`, tab counts carry the
   summary that four KPI cards used to). "Archived N" is a small text link on the right. **To do** =
   pending + in progress, **Measuring** = shipped and not yet final, **Results** = final measured
   (including low confidence and unmeasurable, labelled as such).
3. **Toolbar:** Search tasks · Source filter · Sort (default: stage, then date). Client-side over the
   loaded tasks; no API change.
4. **One flat list card, 68px rows, two lines each:** title, then a quiet subline
   `<origin section> · <N> prompts` (plus "early signal <date>" while no signal exists, or
   "measured <date>" in Results). One chevron. **All** view groups the rows under plain headers
   (To do · sorted by deadline, Measuring · baseline captured at ship, Results · most recent first), all
   groups fully expanded as shown in the mock (56 tasks tested; about four screens of scroll).
5. **Right-hand cell changes by stage (no dead columns):**
   - To do: `Overdue, was 18 Sep` or `Due 24 Sep`, with a 6px warn dot when overdue or due within
     5 days, and the status (Pending / In progress) beneath.
   - Measuring: 4px `--vis` progress bar and `Day 38 of 60`; once an early signal exists,
     ` · early signal ▲ +8 pp` (or "no measurable change") on the same line.
   - Results: `20% → 29%` with `▲ +9 pp`, `▼ −8 pp` or `No measurable change` beneath.
6. **Results tab** carries one plain line above the list: `12 up · 7 no measurable change · 5 down`
   (6px dots, counts from the existing `measurementSummary`). The locked methodology sentence is a
   footnote under the Results and All lists.
7. **Row click opens a right-side drawer** (520px, card style, `--bg` scrim), same pattern as the
   Prompts opportunity drawer, in this fixed order:
   - Header: task title, stage line (`Measuring · day 28 of 60`, `Measured 18 Sep`, `In progress`), close.
   - **Outcome:** `Day-60 final` or `Day-28 early signal, not final`, before → after, arrow and points,
     one context line ("Visibility on the N prompts this task affects"). Locked copy shown verbatim
     for decline and for no measurable change (see T2.6). Not shipped: "Not shipped yet" plus the
     baseline sentence. Shipped, no signal yet: "Waiting for the first signal" with the two dates.
   - **Prompts affected:** with a result, one row per prompt with a before (hollow) and after (solid)
     dot line and its own change in points; without one, a plain list.
   - **Timeline:** Created · In progress · Shipped · Day 28 · Day 60 with real dates.
   - **Details:** Came from (origin section and label, a link back to that section), Owner, Deadline,
     Notes.
   - **Footer actions, stage-aware:** To do: **Mark shipped** (the one filled `--btn`), Start (Pending
     only), Archive. Measuring: Un-ship with hours left, Archive. Results: Archive.
   - Existing rules stay: Recheck trend for low-confidence results (7-day cooldown), the
     expiring-soon fact line, overlap facts (superseded / partial overlap) and the supplemental recheck
     line render inside the drawer as plain sentences, not banners.

### T2.4 What each live element became (nothing useful lost)
| Live element | New home |
|---|---|
| Verdict strip (open / measuring / measured) | Tab counts |
| Pending / In progress / Waiting / Measured chips | Tab counts and row status text |
| "+X pp on average so far" | **Removed** (biased and causal-sounding). Replaced by the up / no change / down line on Results |
| Final-measurements line | Same line, now on the Results tab |
| Filter buttons All/Pending/In progress/Shipped/Archived | Segmented control + Archived link |
| Per-task card with dot, origin chip, status pill | Two-line row |
| Stepper | Drawer Timeline, with real dates |
| Trend card + per-prompt toggle | Drawer Outcome + Prompts affected |
| Methodology copy | Footnote under Results and All, and inside the Results drawer |
| Notes, Archive, Un-ship, Recheck, Start, Mark shipped | Drawer (unchanged behaviour) |
| Origin chip ("Sources · Where rivals are cited...") | Row subline and the "Came from" link |

### T2.5 States built (§6)
Loading (skeletons in the exact final shape) · first scan (tasks exist, none measured: To do and
Measuring only, Results tab reads 0) · later scans (results and early signals fill in) · **no tasks
yet** (one card: "No tasks yet", a 3-step loop Create / Ship / See what moved, one filled button
**Open Recommendations**; the four zero-boxes and empty filters are gone) · section error (one card
"Tasks couldn't load · Try again", rest of the dashboard unaffected) · empty filter (one line naming the
filter). Dark and light rendered.

### T2.6 Honesty rules honoured
- Locked client copy kept verbatim: the methodology sentence, "No measurable movement yet. Visibility
  changed by less than 5 percentage points during the measurement window.", and "Visibility declined
  during this period. Model updates, competitor activity, changing source coverage and the shipped
  work may all influence the result."
- No average across tasks, no conversion rate, no "on track" or advice text, no priority score, no
  count of "wins". Early signal is labelled "not final". Null is never shown as zero.
- Every figure is an existing field: `taskStatus`, `measurementStatus`, `deadlineAt`, `shippedAt`,
  `day28DueAt`, `day60DueAt`, `measuredAt`, `createdAt`, `suggestedOwner`, `origin`, `recType`,
  `affectedPromptsAtShip`, `result.beforePct/afterPct/aggregatePp/display/perPrompt`,
  `canUnship/unshipExpiresAt`, `expiryState`, `overlapStatus`. "Day N of 60" is computed in the UI
  from `shippedAt`; "overdue" from `deadlineAt`.
- The mock's per-prompt deltas are invented so they average to the task total; real ones come from
  `result.perPrompt`. Per-prompt baselines for tasks with no result are not exposed by the API, so the
  drawer lists their prompts without numbers until a result exists.

### T2.7 Build notes for the code pass
- Replace `dash-*`, `tk-*`, `cb-verdict-*`, `dash-trend-*` usage in `TasksPanel.tsx` with scoped
  classes; keep every `act()` call and its API contract as is.
- The drawer's "Came from" needs a section deep link from `origin.section`; for opportunity tasks use
  `recType` and the opportunity snapshot. Falls back to plain text if no route exists.
- Add `affectedPromptsAtShip` and `opportunitySnapshot` to the `TaskPayload` type (already returned,
  not typed in the component).
- Search, source filter and sort are client-side over the returned list; the status query parameter
  is no longer used to switch tabs (or is kept only for Archived).
- `.kv`-style truncation on titles (ellipsis, full title in the drawer header); tabular numerals.
- Group headers stay static (not sticky) unless testing shows lost context on long lists.
- Contrast pass (measured, both themes) and the adversarial logic + UI agents run at code time.

### T2.8 Open (does not block the lock)
- **Long lists:** the mock shows All fully expanded. Recommended, not adopted: open on To do by
  default and cap Measuring and Results at 5 rows with "Show all N" inside All. Revisit when a real
  workspace passes about 30 tasks.
- Whether Archived becomes its own tab or stays a link (mock: link).
- Shell pass: the top-bar scan and topic filters do not scope Tasks.
- Vault: `docs/brain/02-features/Tasks and Attribution.md` and `Change History.md` to be updated when
  coded (rule: work is not done until its note is).

## Section — Site Health  ✅ DESIGN LOCKED (2026-09-21)

Locked with founder 2026-09-21 ("good, lock it and finalise it") after the crawler-copy and
no-trend rulings and a review of both layouts. **Layout A (one page) is the locked layout**, on the
recommendation shown in the review; the founder locked the design as viewed and did not pick B.
On the locked design system (tokens §1, shell §4, components §5 pasted verbatim; new work uses
`sh3-*`-style scoped classes only, tokens only, weights 400/500). Presentation only, plus one copy
change (T3.6 #1) approved by the founder. No data, scoring, API or schema change. Live surface
captured signed-in against Dot & Key on the deployed app: it has **no stored audit**, so both live
sub-tabs (Audit and Issues) are the empty state; the populated design comes from the component code,
`lib/geo-audit/types.ts` and the feature note. Mock PNGs (dark, one light, all main states):
`docs/Dashboard Redesign/site-health-mock/` (8 images, illustrative data, banner-labelled). The HTML
source is not kept in the repo (rule 5).

Live components in scope: `app/components/dashboard/SiteHealthPanel.tsx` (533 lines, sub-tab
"Audit") and `IssuesPanel.tsx` (437 lines, sub-tab "Issues", including the duplicate-page duels),
wired in `DashboardPageInner.tsx` (`SITE_SUBTABS`); data from `/api/workspace/audit`,
`/audit/run`, `/audit/llms-txt`, `/audit/dismiss-pair`; helpers in `audit-shared.ts`. Scoring and
crawling in `lib/geo-audit/*` are untouched.

### T3.1 What the live page is today
1. **The ring and the score are decorative and coloured:** a glowing SVG ring, and the score, page
   scores, dimension bars and status words painted red / amber / green by threshold.
2. **Imposed verdict:** a tiered sentence ("Your site is hard for AI to read, fixing the basics below
   is the fastest visibility win available") tells the client what to conclude.
3. **One job split in two:** Audit and Issues both open with a verdict strip, so the score and issue
   counts appear twice.
4. **Clutter:** three-column Strengths / Needs attention / Open issues, a positives list with ticks,
   a "Score impact" line that repeats the dimension badges, and per-row Task buttons scattered across
   pages, bots and fixes.
5. **Cards inside cards and coloured pills** on the Issues tab; the llms.txt card leads with a raw
   file preview beside a filled Download button.
6. **Overstated copy:** "a blocked crawler can never cite you" is untrue for training crawlers.

### T3.2 Redesign thesis
One page that answers "can AI read my site, and what should I fix first". Lead with the score as a
fact, explain it by area, then one control for the four working views. Detail lives in a right-side
drawer (same pattern as Tasks and Prompts). No verdict sentence, no colour on scores.

### T3.3 Page structure (Layout A, top → bottom)
1. **Header:** `h1` Site Health · "How readable your site is to AI assistants, and what to fix
   first." · scope line `<domain> · audited <date, time> · static HTML analysis`. A quiet
   **Re-run audit** button at the right (no filled button on this page; the filled one is Create task
   in the drawers).
2. **Headline band** (Visibility grammar, not the Overview KPI cards): big `64` and `/ 100 health
   score`, one plain 8px `--acc` bar, and a facts row: `30 pages checked · 12 fixes · 2 critical ·
   ● 4 of 16 AI crawlers blocked · llms.txt detected · Confidence 78%`. Score is `--t1`, never
   coloured. A null score reads "No score · Audit incomplete, re-run" (never a 0).
3. **Score by area:** the six areas in the ranked-bar grammar (`.rows/.r`), weakest first, one
   `--vis` hue, printed number, and `−N pts` (from `scoreDrivers`) as a quiet fact beside it. Footer
   link **What's working well (N)** expands in place (T3.4) with one plain line per positive.
4. **One segmented control:** Fixes · Pages · AI access · Duplicates, with counts. **Duplicates
   appears only when pairs exist** (existing rule: zero pairs, zero pixels).
5. **Fixes:** one flat list card, grouped by priority under plain headers with a 6px dot and a fact
   line (`Critical · 2 fixes · 15 findings`), sorted as today (findings count within priority). Row:
   rule title, then `<area> · <site-wide | N pages> · N cited by AI · <effort> · <impact> impact`.
   Rules spanning priorities still show once at their highest priority, so group counts sum to the
   headline. Click opens the fix drawer.
6. **Pages:** search, "show" filter (all / cited by AI), sort (weakest first). Table Page (title + url)
   · Score (4px `--vis` bar + number) · Cited by AI (`Cited` / `Not cited`). First 12 rows, then
   "Show all N pages". Click opens the page drawer.
7. **AI access:** (a) **AI crawlers**: table Crawler · Used for (Search / User question / Training) ·
   Status (6px dot + word: Allowed / Partial / Blocked) · Rule matched (mono, from
   `matchedRule`) · a small **Create task** on blocked search and user-question crawlers only.
   (b) **llms.txt**: status sentence, a quiet **Download llms.txt** button and the generated file in
   a flat `--hl` block (first ~600 characters, as today).
8. **Duplicates** (conditional): one row per pair ("A and B", the trigger sentence). Click opens the
   pair drawer.
9. **Footnote:** "Scores describe how readable a page is to AI assistants. They do not measure
   whether an assistant will mention you."

### T3.4 Drawers (right-side, 540px, card style, `--bg` scrim; close on × or scrim)
- **Fix drawer:** header (rule title; `Priority · Area · site-wide | N pages · N cited by AI`);
  **What to do** (`recommendation`); **Why it matters** (`whyThisMatters`); **What we found**
  (`evidence`); **Affected pages** (url list, "Cited by AI" marked, per-page recommendation when it
  differs, "Show all N pages"; omitted for site-wide rules); **Details** (area, effort, estimated
  impact). Footer: one filled **Create task** (same origin signature as today's
  `site-health:rule:<ruleId>`).
- **Page drawer:** title, url, "Cited by AI"; **Page score** with the sentence "AI assistants
  already cite this page, so issues here cost you directly" when cited; **Score by area** (the page's
  dimension scores); **Issues on this page** (matching issues, each with its priority); the entity
  check finding and fetch error when present. Footer: **Create task** (signature
  `site-health:page:<url>`).
- **Pair drawer:** the two pages side by side (title, url, score, cited), the existing `judgePair`
  verdict and its explanation ("keep the stronger page" or "give each its own question"). Footer:
  **Create task** and **Dismiss** (existing `dismiss-pair`).
- **What's working well (expanded in place, not a drawer):** one plain line per
  `audit.positives` item (finding, with its detail beneath in `--t3`), no ticks, no colour.

### T3.5 What each live element became (nothing useful lost)
| Live element | New home |
|---|---|
| Health ring and coloured score | Plain number + one bar in the headline band |
| Verdict sentence, "Top fix" strip | Removed (imposed). Facts row and the Fixes list carry it |
| Strengths / Needs attention / Open issues columns | Score by area + What's working well + Fixes |
| Score impact line, `−N pts` badges | `−N pts` beside each area |
| Positives list with ticks | What's working well expander |
| Confidence line | Confidence in the facts row; method in the scope line |
| Dimensions card | Score by area |
| Pages card (top 5 + show all) | Pages tab (12 + show all) and page drawer |
| llms.txt card | AI access tab |
| Robots matrix with per-row Task | AI access crawler table; Create task on blocked search / user-question bots |
| Issues tab, fix groups, per-rule cards | Fixes tab + fix drawer |
| Duplicate-page duels | Duplicates tab + pair drawer |
| Audit / Issues sub-tabs | One page, one control (Layout B rejected, see T3.8) |

### T3.6 Copy change (founder-approved 2026-09-21) and honesty rules
1. **Crawler sentence reworded.** Was: "N of M AI crawlers are blocked, a blocked crawler can never
   cite you." Now: "N of M AI crawlers are blocked in robots.txt. Blocked search and user-question
   crawlers cannot fetch your pages to cite them; blocked training crawlers only affect model
   training." Create task is no longer offered on blocked **training** crawlers.
2. **No trend line.** Only the latest audit is stored, so there is no "vs last audit" figure and none
   is invented. Adding audit history would be a data change, out of scope.
3. Existing honesty fixes are kept: a restored audit without an issue list (`issuesOmitted`) shows
   "Re-run the audit to see the fix list", never an empty "no issues"; a null score is never painted
   or shown as 0; `audit.warning` renders as one plain line under the header.
4. Copy stays in the rule registry (`dimensions.ts`); this redesign changes no rule text.
5. Static-HTML limit is stated in the scope line and the empty state (content that only appears
   after JavaScript runs is not seen).

### T3.7 States built (§6)
Loading (skeleton band and six area rows) · **audit running** (one card "Auditing <domain>, about
2 minutes", bar, "you can leave this page") · first audit (real data, no trend, this is the only
state that exists until history is stored) · **no audit yet** (one card, what it checks in one
sentence, one filled **Run audit**, static-HTML note; live today for Dot & Key) · **domain not
verified** (plain copy pointing to Workspace → Brand, filled "Open Workspace · Brand", quiet "Run
audit") · restored audit without issues (T3.6 #3) · section error (one tab's content fails with
"couldn't load · Try again", the rest of the page stays up) · empty filter (one line). Dark rendered
for all; light rendered for the main view.

### T3.8 Build notes for the code pass
- Replace `dash-*`, `cb-verdict-*`, `dash-exec-*`, `dash-health-ring`, `dash-dim-*`, `sh-*` colour
  classes in both panels with scoped classes; remove `scoreColor()` usage from the score, dimension
  bars and page scores (single hue). Status is dot + word only.
- Merge `SiteHealthPanel` and `IssuesPanel` into one panel; remove `SITE_SUBTABS` and the `siteSub`
  state in `DashboardPageInner.tsx`. Keep `loadSessionAudit`, `saveSessionAudit`, `storedToResult`,
  `runAudit`, `dismissPair` and `judgePair` unchanged in behaviour.
- Drawer and the segmented control reuse the Tasks / Prompts drawer pattern; Create task keeps the
  `QuickTaskButton` contract and origin signatures listed above.
- Crawler "Used for" labels map `training` → Training, `search` → Search, `userQuery` → User
  question.
- Search, cited filter and sort on Pages are client-side over the stored pages.
- Contrast pass (measured, both themes) and the adversarial logic + UI agents run at code time.

### T3.9 Rejected and open
- **Layout B (Audit and Issues as two tabs) rejected:** repeated title and Re-run on both tabs, and
  two levels of navigation for one job. Its one advantage, the fix list starting higher on the page,
  can be recovered by tightening the six area rows into a compact grid at code time if the list feels
  too low (open, presentation only).
- Audit history / trend line: needs stored history, a data change (see T3.6 #2).
- Shell pass: the top-bar scan and topic filters do not scope this page.
- Vault: `docs/brain/02-features/GEO Audit.md` and `Change History.md` to be updated when coded
  (rule: work is not done until its note is).

## Section — Settings (Brand · Team · Billing · Integrations)  ⬛ VERIFIED 2026-09-23

On the locked design system (tokens §1, base + shell §4, components §5 pasted verbatim; new work
uses `st-*` classes only, tokens only, weights 400/500). Presentation only, plus the copy
corrections listed in S.5 (flagged, not silently made). Live surface captured signed-in against
Dot & Key (dummy03 account, Standard plan, manual pilot trial), all four tabs. Mockup lives in the
session scratchpad (`settings/index.html`, served locally; views `#brand #team #billing
#integrations` + `-loading/-error/-verified/-active/-grace/-cancels/-locked/-empty/-multi`,
`?t=light` for light). Nothing was added to the repo. PNG export into `settings-mock/` happens on
approval (rule 5: no mock files in the app).

Live components in scope: `BrandPanel.tsx` (774 lines), `TeamPanel.tsx` (127), `BillingPanel.tsx`
(405), `IntegrationsPanel.tsx` (327) + `EngineStatusCard.tsx`, rendered from the `workspace` hub in
`DashboardPageInner.tsx` behind the in-page `TabStrip` (`HUB_TABS.workspace`). Old classes to retire:
`dash-*`, `cb-verdict`, `br-*`, `bl-*`, `tm-*`, `pp-echip`.

### S.1 What the live page is today (verified in-browser + against the API payloads)
Settings is four unrelated pages under a tab strip, each opening with a different "verdict" card
whose big number means something else: Brand `1/3`, Team `1/1`, Billing a green `Standard`,
Integrations `3`. From a client's seat:
1. **Brand has two completeness measures** ("1 of 3 ready" and "Brand Kit 13% complete") plus a
   "Domain not verified" pill, so the client cannot tell what to do first. The domain-ownership
   record, the thing that unlocks site audits, sits below five other blocks.
2. **Privacy/collection copy is a 90-word paragraph inside a checkbox label.** Three separate Save
   contexts (identity, aliases, kit) with no unsaved-state signal.
3. **Uppercase tracked labels** ("OPTION 1 · DNS TXT RECORD ON DOTANDKEY.COM"), pills, `ENTITLED` /
   `NOT ON YOUR PLAN` chips, red/green big words: all disallowed by the system.
4. **Team leaks an internal id:** "Everyone with access to dot-key" (the workspace slug).
5. **Billing copy contradicts the product.** The footnote and both plan cards say scans cover
   "ChatGPT and Claude" and that Perplexity is "not live yet", while Integrations shows Gemini,
   Perplexity and Claude Active. Plan cards say Standard "20 tracked prompts" while the live limit
   is 30 (`V3_PLAN_LIMITS.standard.prompts`), and Pro "40" vs code 80. Plan cards only appear when
   the plan is not active, so a subscribed client can never compare Standard with Pro. Dates print
   `10/15/2026` (ambiguous for an India-based client).
6. **Integrations lists engines twice** (Engine status: ENTITLED / NOT CONFIGURED; AI engines:
   ACTIVE / MISSING) in two vocabularies, and the "3 data sources connected" figure is really 3
   engines. It also prints server env-var names to clients (`GA4_SERVICE_ACCOUNT_JSON`,
   `REDDIT_CLIENT_ID`), which a client cannot act on.
7. Data quality worth a look: the "Other domains" value stored for Dot & Key is `.in`, not a
   domain (`domainVariations: [".in"]`), so citations to dotandkey.in would not be matched.

### S.2 Redesign thesis
Settings answers three client questions, one per page: **"Is my brand set up so the numbers are
right?"** (Brand), **"What can I do and how much have I used?"** (Team + Billing), **"Is every
engine actually feeding me?"** (Integrations). Same page shell for all four (h1 Settings + scope
line + segmented tab control), the same row grammar, no verdict cards. The value comes from data we
already hold and were not showing.

### S.3 Page structure
**Shell:** `h1` Settings · scope line `Dot & Key · Standard plan` (Integrations adds
`India (IN) · Monitored daily, every prompt refreshed weekly`). Tabs become the system `.seg`
control (Brand · Team · Billing · Integrations). Top-bar scan/topic filters are irrelevant here
(same shell-pass item as Traffic).

**Brand — cut down twice, 2026-09-22.** First pass checked what Peec, Otterly and Profound ask for
on this page (name + aliases, a domain, market/language, competitors — none show a domain
*verification* step or a Brand Kit) against what our six original blocks actually drive in code.
Language was its own row and drives nothing (fixed to English); the browser-collector switch is an
engine setting, not a brand one (`collectorOptOut` feeds the roster tiles); the 3-column status card
duplicated the sections below it once trimmed to three.

**Second pass — domain verification briefly removed, then restored (founder call, 2026-09-22).**
Re-checked what the verification actually protects: `runGeoAudit` only crawls public pages
(robots.txt, sitemap, page fetches) — the same thing any SEO crawler does on a public URL, no
ownership needed to *read* it. The code's own comment says the real reason is abuse/cost
prevention ("otherwise anyone could aim our crawler at a third party"), not a data-sensitivity
requirement, and confirmed the backend gate (`isDomainVerified` in `audit/run/route.ts` and
`geo-audit/runner.ts`) only fires for Site Health audits, never the visibility scan — Dot & Key has
been scanning unverified the whole time. **Founder ruling: keep it as its own feature, restored to
Brand**, same as the original page (status row, collapses when verified, expands to DNS TXT / Meta
tag instructions on Verify) — just no longer bundled into the old 3-column "setup status" card.

Market/Language dropped from Settings entirely for now (founder: "we'll see it later"); no
replacement location proposed yet.

(top to bottom, one card per section, `.sh2` headers outside the cards):
1. **Brand:** one card — 2-column identity form (name, industry, website full-width with the
   reset-verification hint, description) · **Also known as** and **Other domains** as two labelled
   tag rows in the same card. One Save footer, disabled until something changes.
2. **Domain ownership:** its own card — a status row (dot + "Verified" / instructions expanded on
   Verify), DNS TXT / Meta tag segmented switch, one code block + Copy, one Verify button; verified
   state collapses to a single row ("Verified by DNS record · date") with Check again.
3. **Brand Kit:** unchanged — list of the 8 fields, each `Not set · Add` or `Added · Edit`, header
   "1 of 8 fields filled" + "Edit all 8 fields". No second percentage.

**Moved out of Brand:** the browser-collector switch and its privacy sentence move to the
Integrations engine table (S.3 Integrations, unchanged from the first pass) — it turns AI Overviews/
AI Mode/Copilot collection on or off, which belongs next to the engines it affects, not on the brand
form.

**Team — locked 2026-09-22.** Close to the live page already; the redesign is mostly the internal-
slug fix plus §5 tokens. `Members` card = seat meter row ("1 of 1 seat in use" + 4px bar) then
member rows (avatar, email, "You", joined date, role). "Everyone with access to this workspace"
replaces "Everyone with access to dot-key" — **checked against the API:** `workspace.team` returns
only `workspaceSlug`, no display name, so the copy is now name-agnostic rather than promising a
workspace-name field that doesn't exist. `Invite teammates` is one quiet row ("Not available on your
plan yet…") with a disabled **"+ Add teammate"** button (founder addition, 2026-09-22 — visible
affordance even though it's inert today) instead of only a Contact-us link; becomes a live invite
form (email, role select, "+ Send invite") when `invitesAvailable` is true.

**Corrected from the first pass:** `seatLimit` is hardcoded to `1` and `invitesAvailable` to `false`
in `app/api/workspace/team/route.ts` — Studio/Agency multi-seat isn't built. The multi-member mock
is kept only as an **illustrative preview**, not a designed state, and other members never get
invented emails in it — the API only knows the requesting user's own email, so non-you rows read
"Workspace member" (matches the code's own comment: "never invent addresses for the others"). Roles
shown as a select only in that illustrative preview. Dry run: no gate, flag off, same as Prompts.

**Billing — locked 2026-09-22.** Screenshots shown: pilot-trial (live state), payment-issue, no-plan/
locked, both themes. Approved as drawn, no changes requested.
1. **Current plan:** one card, plan name 30/500 in `--t1` (no green), status dot + word + the one
   sentence the live page already builds (`Pilot trial · ends 15 Oct 2026 · 23 days left`, `Renews`,
   `Payment failed · access ends`, `Cancels`, `No active subscription`). Buttons only for stripe
   sources. Dates written `15 Oct 2026`.
2. **Usage:** the system ranked-bar rows (`.r`), one row per meter with the reset moment under the
   label from fields already returned (`weekStart`, `monthStart`): "this week · resets Mon 28 Sep",
   "this month · resets 1 Oct". Value `20 of 30`; a full meter turns `--warn`, no gradient.
3. **Plans:** always visible, one comparison table (Standard · Pro · Studio & Agency), your plan
   column tinted `--hl` and labelled "your plan". Rows: price · tracked prompts · refresh cadence ·
   markets · fresh checks · scorecard opens · site audits · briefs. Footer line states plan changes
   open once billing is configured (today's real state, `configured: false`), with Subscribe buttons
   only in the locked state.

**Integrations — cut down 2026-09-23 (founder call), locked as one list.** First draft was an engine
table (collected-via, plan, 7-day answer count, last answer, model) plus separate Data sources and
Planned cards. Founder ruling: drop all of that — "just show which engines are connected, nothing
else" and "one list of all the connectors." Final: **one card, one list, 13 rows** — the 4 wired
engines (ChatGPT, Gemini, Perplexity, Claude), the 3 unwired engines (Google AI Overviews, Google AI
Mode, Copilot), GA4, Reddit signal, and the 4 roadmap connectors (Google Search Console, Shopify,
Slack, Webhooks/API) — each row just a name, a 6px dot, and Connected / Not connected. No collection
method, no answer counts, no model names, no plan column, no browser-collector switch, no roadmap
descriptions. "Connected" = entitled and wired (ChatGPT counts as connected even though its last
Oxylabs answer is stale — connection status, not answer freshness).

**Note:** the browser-collector switch and its privacy sentence, which the first Integrations pass
had moved here from Brand, is dropped along with everything else in this cut — it has no home right
now (same open-item status as Market/Language). Flagged in S.5.

### S.4 States built (§6)
Loading (skeletons in final shape, all four tabs) · Brand: saved / unsaved, per-card error (Brand
card / Domain ownership / Brand Kit each fail alone, "Try again", rest stays up) · Team: single
seat (live), illustrative multi-member preview · Billing: pilot trial (live), stripe active,
payment issue (grace), cancels at period end, no plan (locked, Subscribe buttons), section error ·
Integrations: connected / not connected per row, section error (whole list fails, "Try again").
No trend states: Settings has no time series.

### S.5 Open items carried past lock (not blocking; each needs a home later)
0. **Domain verification — decided 2026-09-22: kept as a Brand section**, unchanged from the live
   page's shape (status row, DNS TXT / Meta tag instructions on Verify). Confirmed it only gates
   Site Health audits (`audit/run/route.ts`, `geo-audit/runner.ts`), never the visibility scan
   itself. No backend change.
1. **Billing copy correction — done.** The plan comparison now takes its rows from the live limits
   (`V3_PLAN_LIMITS`, `SCORECARD_WEEKLY_OPENS`, audits/briefs per plan), correcting the stale
   "20 prompts / ChatGPT & Claude" cards. Prices ($29 / $59) still come from `PLAN_CARDS` — confirm
   at code time they haven't changed since.
2. **Market/Language has no page.** Dropped from Settings 2026-09-22 ("we'll see it later"); no
   replacement location proposed. `market`/`markets`/`language` fields in `brand-profile` are
   unedited by the client until this gets a home.
3. **Browser collector switch has no home.** Was going to move from Brand to Integrations, then cut
   along with everything else in the Integrations simplification (2026-09-23). `collectorOptOut`
   stays server-set / unreachable from Settings for now.
4. **`.in` other-domain value — validation fixed at code time, data left alone.** Added a
   domain-shape check (`DOMAIN_SHAPE_RE`, mirrored client-side for inline feedback) to the
   `domainVariations` PATCH path in `app/api/workspace/brand-profile/route.ts`, so a new bare
   `.in`-style entry can no longer be saved. Dot & Key's existing live `.in` record was **not**
   touched — fixing stored data is a write outside presentation-only scope and needs its own call.
5. **Integrations "Connected" is coarse by design** (founder call): a connector is Connected once
   entitled + wired, regardless of whether it has answered recently (ChatGPT reads Connected today
   even though its last real answer predates the expired Oxylabs trial). If that reads as
   misleading once live, the fix is copy/logic, not layout.
6. **Tabs vs sidebar rows.** Every other hub is one sidebar row per page; Settings keeps one row
   with the `.seg` tab control (the only remaining in-page tab strip). Not raised again after the
   first pass — treat as accepted unless flagged.

### S.6 New controls (scoped `st-*`, tokens only)
Form input (32px, `--hr` border, radius 6, `--bg` fill) · secondary button (32px hairline) ·
primary button = existing `.rb` look, disabled at **60% opacity** (raised from the spec's 45% at
code time — measured contrast of the button's own label against its own fill was 1.94:1 in light
theme / 2.33:1 in dark at 45%, well under what every other shipped section uses for the same
pattern (0.5–0.6); 60% brings it to 2.50 / 3.16 and matches precedent) · tag chip (`--hl`, radius 6) ·
code block (monospace, the only non-Sofia face) · 4px seat meter (accent fill always — a full "1 of
1" meter reads `--warn` nowhere here, since V1's hard 1-seat plan makes "full" the permanent, not
alarming, state). **Not built:** the switch listed in the original draft has no control in the final
page — the browser-collector switch it would have driven was cut from Integrations (S.5.3), so
nothing in Settings needs one. Everything else is §5 (`.cd`, `.sh2`, `.seg`, `.r`, table, `.dot`, `.sk`).

### S.7 Honesty rules honoured
No new metric, endpoint or schema. Every figure comes from `brand-profile`, `domain-verification`,
`brand-kit`, `team`, `billing` (capabilities + usage + `weekStart`/`monthStart`), `engine-status`
roster and the dashboard `v3.roster`. "23 days left" and reset dates are computed from returned
dates. Nothing decides for the client (no "you should upgrade", no "at risk"). Null is "—" or
"No data", 0 is written as 0. Illustrative values appear only in states the live account cannot
show (verified domain, stripe plans, multi-member team) and are labelled as mock.

### S.8 Not covered / at code time
Contrast measured both themes at code time: `--t1`/`--t2`/`--t3` on `--card` range 5.3–16.8:1 in
both themes; the light `--warn` dot on `--card` (flagged unmeasured at lock) is 4.55:1, clearing the
3:1 non-text minimum — closed. Disabled-button opacity was under-legible at the spec's 45% and was
raised to 60% (S.6). 1024px and phone deferred by the system. Real Stripe states (payment-issue,
cancels, locked) cannot be produced locally (`configured: false`) — reviewed from source only, not
screenshotted against a live state.

### S.9 Code pass (2026-09-23)
Live components rewritten in place: `BrandPanel.tsx`, `TeamPanel.tsx`, `BillingPanel.tsx`,
`IntegrationsPanel.tsx`; `EngineStatusCard.tsx` deleted (Integrations no longer needs it, confirmed
no other importer); `TabStrip.tsx` restyled to the `.st-seg` segmented control (it's now Settings'
only remaining consumer); shell (`h1` Settings + scope line + tab strip) added inline in
`DashboardPageInner.tsx`'s `workspace` branch. Retired from `dashboard.css`: `br-*`, `bl-*`, `tm-*`,
`int-tile*`, plus the narrower `dash-mention-badge` / `dash-integration-row` / `dash-plan-*` /
`dash-window-toggle` / `dash-insight` / `dash-tabstrip` / `dash-tab` / `dash-brand-grid` /
`dash-brand-field` / `dash-brand-label` — each grepped across the repo first; `cb-verdict` and
`pp-echip` kept, still used elsewhere (`IssuesPanel.tsx`, `MentionsPanel.tsx`, etc).

**Two judgment calls made at code time, neither pre-approved, both worth a look:**
- **GA4 stayed clickable.** S.3's "one list, just name + dot + status, nothing else" read as
  covering every row including GA4's own connect flow, but that would have deleted the only way to
  connect GA4 from the UI. Kept the flat list for every row at rest; only the GA4 row (the one row
  with a real, unbuilt action) expands on click into the same property-ID form the old page had.
  Reddit and the four roadmap rows stay inert.
- **Reddit's row is a static "Not connected"**, not a live check. No API exposes whether
  `REDDIT_CLIENT_ID`/`REDDIT_CLIENT_SECRET` are set server-side, and adding one would be an API
  change outside presentation-only scope. This carries forward the exact same (lack of) claim the
  old page made with its non-committal "Server env" badge — just restated in the new
  Connected/Not-connected vocabulary. If Reddit is actually configured on a given server, this row
  will read wrong; fixing it needs a small, explicit API addition someone should sign off on.

**Verification gate:** `npx tsc --noEmit`, `npm test` (411/411), `npm run build` all pass. Adversarial
logic pass found and fixed 3 bugs (Billing: post-checkout "Confirming…" banner was swallowed by the
new error early-return; Brand: a failed domain re-verification after the first verify showed no
error once already verified; Integrations: the loading-skeleton gate used AND instead of OR and
could clear before both fetches actually resolved). Adversarial UI pass measured contrast in both
themes (see S.8) and found the disabled-opacity issue (fixed, see S.6); GA4-row discoverability was
flagged and intentionally left as-is. Both passes at zero open findings as of this entry. Screenshots
shown and push held for explicit go per the standing rule.

## Sections still to do

Sources · Traffic · Recommendations · Tasks · Prompts · Site Health ·
plus the shell (sidebar, top bar, frameless canvas) as a final cross-cutting pass.
(Settings/Workspace — Brand/Team/Billing/Integrations — is done, see its section above.)
