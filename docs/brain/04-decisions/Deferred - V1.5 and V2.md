# Deferred — V1.5 and V2

**Check this note before agreeing to build anything.** Much of what sounds like a good idea has
already been considered and consciously parked. The narrow launch ships the loop
(see → recommend → ship → measure) and nothing else.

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

- **Predictive citation score** ("Citation Probability", à la Menttion) — an honest version
  needs 60+ days of daily snapshots across brands. Foundation is `daily_kpi_snapshots`.
  Until then it's heuristics dressed as ML.
- **Simulator-lite** ("Influence Simulator") — ~70% already exists via estimated impact
- **Sidebar naming pass** — depth should *sound* like breadth; rename post-launch with
  positioning input → [[Competitive Landscape]]
- Cannibalization snippets / briefs / site-write automation ("Cler Agent")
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
