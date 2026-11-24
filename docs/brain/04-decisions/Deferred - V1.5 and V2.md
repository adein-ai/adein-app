# Deferred — V1.5 and V2

**Check this note before agreeing to build anything.** Much of what sounds like a good idea has
already been considered and consciously parked. The narrow launch ships the loop
(see → recommend → ship → measure) and nothing else.

## Deferred (added 2026-11-22): prompt intent labels, V1.5

Founder call 2026-11-22: park for V1.5, nothing built. The Claude Design Prompts table shows an
"Intent" column (Best-of, Problem-solving, Price, Comparison, Brand); the shipped table shows
Topic in its place.

- What exists: every tracked prompt has a prompt class (Discovery, Comparison, Branded;
  `lib/visibility/prompt-class.ts`) that drives the 80/10/10 score weighting. Discover candidates
  get a search intent (informational, commercial, comparison, transactional, navigational,
  support) from one batched Haiku call with a keyword fallback (`lib/discovery/classify.ts`), but
  it is not stored on tracked prompts.
- Agreed design: one taxonomy for the whole product. Brand and Comparison come from the prompt
  class so labels never disagree with scoring; only Discovery prompts get Best-of /
  Problem-solving / Price (commercial, informational, transactional renamed).
- Label once, at add time, and store it: keep the Discover label when a prompt is added from
  Discover; for typed prompts use the keyword rule first, Haiku only when it is unsure (about
  $0.001 a prompt, once). Users can correct the tag inline.
- Make it useful, not decorative: visibility by intent on Visibility, intent-matched
  recommendations, and an intent filter on Prompts.
- Needs a migration (a stored intent field on prompts), which needs founder approval.
- Related, also not built: prompt volume. Volume stays "pending" until Google Ads MCC is set up
  (see [[Prompt Intelligence]], Open Questions #6). Zerply shows a Volume column that appears to be
  US keyword data; we show no volume until it is real.

## Deferred (added 2026-10-02): date-range picker for visibility, V1.5

Founder call 2026-10-02: park for V1.5, nothing built. Competitors (Peec, Profound, Otterly) default
to a 7-day window with a preset or custom date range; Adein shows a fixed plan window (28 days
Standard, 14 Pro) and dry-run brands show the newest completed scan only.

- History: a 7/30/90 Overview picker and a Competitors 7d/30d toggle existed and were removed on
  2026-09-14 because each surface counted a different answer set (Competitors 35.71 vs headline
  33.33). See `03-architecture/Reporting Scope.md`.
- Constraint if rebuilt: one picker drives the shared reporting scope, so headline, leaderboard,
  Competitors and Insights move together and stay equal.
- Open decision for the founder: on a picked range, does the headline keep the published figure
  (only other surfaces follow) or show a live figure for that range?
- Not during the dry run: changing scope would muddy the Oct 11 results.

## Deferred (added 2026-09-30): recommendation counts follow the evidence, after the dry run

**Founder decision 2026-09-30: change after the dry run ends, not during it** (so Day 0 and later
recommendations for the dry-run brands follow one set of rules).

- **Today:** each detector in `lib/opportunities/detectors.ts` has a fixed cap. `MAX_PER_COMPETITOR = 5`
  actually means at most 5 competitor cards; every dry-run brand tracks at least 5 competitors and is
  nearly invisible on Discovery, so all 5 always appear. With the single "new brands" card that makes
  **6 quick wins for every brand**. Only content-gap cards vary (9 to 13), so totals land at 16 to 19.
  Other caps: citation sites 8, weak topics 4, decay 4, win-backs 5, overall 25 by impact.
- **Change:** a competitor card only when the gap is real (starting point: the competitor wins at least 3
  prompts and at least 20% of prompts where the brand is absent, with a show-at-3 / hide-below-2 buffer so
  cards do not flicker between scans); drop per-detector caps except as sanity limits and let the top 25 by
  impact decide; rename the cap so it says what it does.
- **Why:** counts that differ by brand carry meaning in the product and in demos; identical counts read as
  templated.
- **Risks noted:** some brands may see 0 to 2 quick wins (honest, but can feel empty); thresholds are a
  judgement call, so set them from dry-run data rather than guessing.

## Deferred (added 2026-09-29): Prompt Discovery limits and pricing by plan

**Founder decision 2026-09-29: Prompt Discovery will be limited and charged differently per plan.
Recorded now, nothing to build yet.**

- **Cost today:** about 2 to 3 cents per run (Claude Haiku brainstorm plus relevance check in
  batches of 15, embeddings; Google Autocomplete, Trends and Reddit are free). Competitor scrape in
  Discover is about 2 to 5 cents each.
- **Limits today:** one manual run per brand per day (entitlement-gated), one at onboarding, one
  scheduled weekly; competitor scrape once per competitor per day. Worst case about $0.70 to $1 per
  brand per month, normal use about 10 to 15 cents.
- **Options discussed:** (1) plan feature, e.g. Standard weekly automatic plus a few manual runs a
  month, Pro daily (recommended: the cost is too small to bill per use, daily freshness is an upgrade
  reason); (2) a paid Prompt Intelligence add-on like the Claude engine add-on; (3) credits, only
  worth it once more expensive AI features exist.
- **Mechanism when built:** a per-plan monthly cap on manual runs, the same pattern as the Run Now quota.
- **Undecided:** the exact per-plan numbers, and which option. Raise with the founder before any
  V1.5 pricing or packaging work.

## Deferred (added 2026-09-09) — a dedicated Product Mentions tab

**Founder decision 2026-09-09: build this as its own tab, not as a field inside Mentions.** A
surface dedicated to which PRODUCTS appear in AI answers, separate from brand visibility. Parked
for V1.5/V2; nothing to build now.

**The data already exists and is already paid for.** Measured on the 2026-09-09 A/B run
(Minimalist, IN, 40 prompts): ChatGPT via Oxylabs returned **180 shopping products across 33 of 40
answers (82% coverage)**. Claude, Gemini and Perplexity returned zero — they genuinely carry no
shopping cards on the API path.

**Collector-only, and that is the load-bearing constraint.** The same 40 prompts through the
ChatGPT *API* returned **0** shopping products. This feature exists only while ChatGPT is collected
through Oxylabs. If ChatGPT ever moves to the API, the tab has no data.

**Fields actually populated** (verified against stored rows, not documentation):
- `title` — the SKU, e.g. "Minimalist Oily Skincare Kit"
- `price` + `currency` — e.g. 767.6 INR
- `rating` — present sometimes, often null
- `seller` and `link` — **ALWAYS null**. Oxylabs' parse returns neither.

That last line is the boundary of the feature. **No merchant attribution and no click-path is
possible**: we cannot say which retailer AI sends buyers to. Do not promise it.

**What the tab can honestly show:**
- **SKU-level visibility.** Brand mention rate says "Minimalist appeared"; this says WHICH product.
  A brand pushing its 10% niacinamide serum while AI keeps surfacing its starter kit has a real
  merchandising gap, and nothing else in the product reveals it.
- **Price framing against rivals in the same answer**, e.g. Plum ₹672 · Minimalist ₹767.6 ·
  Foxtale ₹560. How AI positions the brand's price at the point of consideration.
- **Share of shelf** — appearance in the carousel versus competitors. A distinct metric from
  mention rate, on a distinct surface.

**Already doing quiet work today:** `shoppingMatchesAny` feeds `cardPresence`, which corroborates
an ambiguous brand mention in the evidence gate. For a brand named with an ordinary word, a
shopping card is strong proof the word is a brand and not an adjective. That stays regardless of
whether the tab is built.

**The immediate gap:** `V3RawRow` explicitly Omits `shopping` from the read model's projection, so
the data is collected, stored and never reaches a screen. Surfacing it is a read-model change with
no new collection cost.

**Extending beyond ChatGPT — collector paths only, never APIs:**
- Perplexity has shopping in its UI and Oxylabs accepts `perplexity` as a source (verified). We are
  on their API today, which returns none. Most likely next win, and one prompt tests it.
- AI Overviews and AI Mode ride on Google Shopping and may carry product data through the Bright
  Data collectors already wired.
- Copilot likewise, collector-only.

**Do not** treat this as a visibility metric. One engine, 82% coverage and no merchant make it a
secondary surface, not a headline number.

## Deferred (added 2026-09-08) — a small model for brand-span disambiguation

**Not now. Pre-launch, and the regex gate handles the brands we actually have.**

The `AMBIGUOUS_SINGLE_WORDS` list in `lib/visibility/v3/analysis/evidence.ts` is hand-written: a set
of ordinary words that are also brand names, plus rules for "name or adjective?". It works, and the
2026-09-08 validation run proved it on live data (887 raw alias hits, 5 rejected as descriptive).
Its problem is maintenance: every customer whose brand is an ordinary word (Clean, Pure, Simple,
Native, Method, Function) needs the list extended by hand, so the tax grows with the customer count.

A token-classification model tagging brand-mention spans would learn that boundary instead.

**Why it fits our design rather than fighting it:**
- `resolvePending` already takes multiple corroboration sources, so a model becomes ONE MORE
  corroborator, never a replacement. A model that is unsure falls through to the existing rules and
  can never silently count a mention.
- `ANALYSIS_VERSION` already versions detection, and the re-analysis backfill in `reanalysis.ts`
  re-scores history for free by reusing the stored extraction. A model version is just another
  analysis version.

**Hard constraint:** rule 1 requires supporting text evidence per counted mention. A sentence
classifier returns a probability, which is not evidence. The model must emit SPANS so the Mentions
drill-down still shows the customer the sentence and why it counted. That rules out the simplest
approaches.

**Training data already exists and keeps accruing:** every validation run stores answers with
labelled evidence spans and rejection reasons. As of 2026-09-08 that is 360+ analysed answers. Keep
running, keep labelling; this is a warm start whenever we choose to take it.

**Where it does NOT help:** speed. Vendor latency dominates (Bright Data ~5 min, Oxylabs ~2.3 min
for 60 prompts); analysis is a couple of minutes of an eight-minute round. And sentiment and
answer-type are already Haiku's job.

**Economics:** analysis is ~47% of per-round cost ($0.299 of $0.64 measured). Real money at 60
brands, thirty cents a round at five.

**Trigger to revisit:** when we extend `AMBIGUOUS_SINGLE_WORDS` for the third or fourth customer,
or when analysis cost becomes annoying. Not before.

## V1.5 — next after launch

**⚠️ OPEN BEFORE V1.5 OR V2 STARTS — raise this with the founder first, every time (added 2026-09-07):**

- **Why does a customer upgrade from Standard to Pro?** Not decided. The plans differ on prompts
  (30 vs 80), refresh (weekly vs every 3 days), engines (3 + Claude model-only vs 7 incl. grounded
  Claude, Google AI Overviews, AI Mode, Copilot), countries (1 vs multi) and on-demand runs (4 vs
  8 to 10). Which of these is the reason to upgrade, and how the product shows it to a Standard
  customer, has not been designed. Decide the upgrade trigger before building any V1.5 feature.
- **Recommendation, cross-sell and upsell mechanics** are undesigned: when and where the product
  proposes Pro, the $9 Claude add-on, extra countries or on-demand runs; what evidence it shows;
  what is deterministic vs paid. Recommendations themselves are deterministic and free today.
  Design this together with the upgrade trigger above.
- Source: founder instruction in the 2026-09-07 pricing session. Full plan context in
  [[Pricing Discussion]] section 9.


**Highest priority (data-dependent, start early):**

- **Competitor movement charts + overtake alerts** — needs per-competitor daily snapshots.
  ⚠️ **History cannot be backfilled**, so the snapshot table should be the *first* V1.5 task,
  the day after launch, so data starts accumulating. → [[Competitor Analysis]]
- **Copilot + 4 more engines** — SUPERSEDED 2026-09-07: Google AI Overviews, AI Mode and Copilot
  are now in the Pro launch scope via the Bright Data collector (see [[Pricing Discussion]] §9);
  Grok and DeepSeek remain deferred. → [[Product Overview]]

**Product depth:**

- ~~**Category Trend Radar**~~ — **MOVED TO V2 on 2026-09-19 by founder ruling.** Merged with the
  category-wise trending prompts and features ask into a single V2 entry; see "Category trends:
  trending prompts and features" under V2 candidates. Do not re-add here.
- Competitor content intelligence — crawl rival sites, link new pages to citation wins
  (the real "why they win" moat)
- Gap simulator — "close this gap → +N est."
- Playwright JS-rendered crawling (swap `crawlPage()`) · scheduled audit alerts ·
  competitor site audits → [[GEO Audit]]
- Google Ads volume anchor for [[Prompt Intelligence]] · Keywords Everywhere exact volumes ·
  GSC cost-optimizer · multi-locale · discovery history UI · CSV export
- Forum Monitor (Reddit + Quora) with attribution — **this is why "real Reddit monitoring"
  must not be marketed at V1** → [[ICP and Positioning]]
- Attribution: cumulative lift dashboard · day-7/14/21 snapshots · GEO-audit auto-verification
  of shipped work · email digests · confidence intervals · bulk actions · delegation
- Sentiment analysis · fuzzy brand matching · query-volume weighting (DataForSEO, ~$0.50/brand)
- Shopify revenue attribution · Google Search Console
- Team invites, roles, multi-brand — needs transactional email (Resend) + invite tokens
- White-label for agencies (3-day build; add when the first agency asks)
- Free public GEO Audit tool as lead-gen *(partially shipped early as `/ai-readiness`)*

## V2 candidates

- **Category trends: trending prompts and features.** Founder ruling 2026-09-19: this is a **V2**
  feature and it is **one** feature, not two. It absorbs the former "Category Trend Radar" entry
  that sat in V1.5 from 2026-09-18; that entry was retired the next day and must not be re-added
  to V1.5.

  A category-level view of what is rising *now* for the selected market, covering:
  - **Trending prompts** in the customer's category, plus the relevant prompt opportunity for
    the brand.
  - **Trending features and attributes** — what buyers increasingly ask the category to have.
    This is the dimension the 2026-09-19 ruling added over the original Trend Radar scope.
  - Emerging topics, questions, products and themes (the original Trend Radar scope).

  **Honesty constraint, load-bearing:** never call something "trending" from Adein's own small
  customer prompt set. The feature must show its source, geography, observation window and trend
  direction. The likely input is an external current-demand source joined with Adein's prompt
  and visibility data, which carries a **recurring data-provider cost** and a source-quality
  decision. Neither has been authorized.

  Nothing designed, nothing built, no spend approved. Gated behind the standing V1.5/V2 open
  items at the top of this note (upgrade trigger, cross-sell design): raise those with the founder
  before scoping this.

- **Predictive citation score** ("Citation Probability", à la Menttion) — an honest version
  needs 60+ days of daily snapshots across brands. Foundation is `daily_kpi_snapshots`.
  Until then it's heuristics dressed as ML.
- **Simulator-lite** ("Influence Simulator") — ~70% already exists via estimated impact
- **Sidebar naming pass** — depth should *sound* like breadth; rename post-launch with
  positioning input → [[Competitive Landscape]]
- Cannibalization snippets / briefs / site-write automation ("Adein")
- CMS auto-publish · agentic auto-execution · no-code workflow builder · ML ranker
  (needs 3 months of feedback data) · public API · multi-language UI · mobile polish ·
  YouTube monitoring · industry baseline benchmarks · trend forecasting · alerting infra ·
  Ahrefs/SEMrush integration ($500+/mo, only if enterprise asks)

## V5 / much later

- **Content Automation** (auto-generate + publish) — a real liability: mediocre AI content can
  *hurt* AEO. Needs editorial guardrails and publishing integrations. Not before the
  brief → human → ship flow proves retention.

## Explicitly rejected

- **Feature-count parity with sales-led sidebars.** The attribution loop is the retention moat;
  protect focus.
- Red/green heat colouring on the matrix (accessibility + minimalism)
- Topic × LLM combined heat-map (compound-filter noise)
- Per-prompt drill-down inside a matrix cell (sub-cell noise)
- Written-interpretation paragraph on Site Health (redundant with verdict + badges)
- Building custom PM tooling — use Excel/Linear/Notion

---
*Sources: `docs/V2_Parking_Lot.md`, `DECISION_LOG.md` (deferred tables), feature READMEs, `docs/UI_Fixes.md`. Curated 2026-08-05.*

## Idea (parked 2026-10-04): AI-sourced pipeline (identify companies ChatGPT sends you)

Founder asked for the workflow, confidence and a possible USP; parked for later.
- **Loop:** prompt tracking (mention rate) -> AI referral sessions (GA4 `ai-assistant` channel, added
  by Google 2026-05-13, plus utm_source=chatgpt.com) -> company identified from IP via a provider API
  (Snitcher / Dealfront / RB2B for US people) -> list of AI-referred companies + pages viewed -> CRM/Slack.
- **Competitors (checked 2026-10-04):** Profound (Agent Analytics + GA plugin, revenue per AI engine),
  Scrunch (agent traffic + AI referrals via CDN), Peec (AI referrals via GA4 + server logs) all stop at
  sessions/conversions. Visitor-ID tools (RB2B, Warmly, Leadfeeder) identify companies but are not
  AI-source specific. Did not find anyone joining the two; not proof nobody does.
- **Big caveat:** works for B2B clients (e.g. OnlineSurvey.ai), NOT for D2C consumers (home/mobile IPs
  do not resolve to companies). Match rates ~20-40% of company visits; privacy rules (EU consent, DPDP).
- Gate: decide the Standard to Pro upgrade trigger before any V1.5/V2 build.
