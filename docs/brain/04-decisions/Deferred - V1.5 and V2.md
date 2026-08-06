# Deferred — V1.5 and V2

**Check this note before agreeing to build anything.** Much of what sounds like a good idea has
already been considered and consciously parked. The narrow launch ships the loop
(see → recommend → ship → measure) and nothing else.

## V1.5 — next after launch

**Highest priority (data-dependent, start early):**

- **Competitor movement charts + overtake alerts** — needs per-competitor daily snapshots.
  ⚠️ **History cannot be backfilled**, so the snapshot table should be the *first* V1.5 task,
  the day after launch, so data starts accumulating. → [[Competitor Analysis]]
- **Copilot + 4 more engines** (Grok, DeepSeek, Google AI Overviews, AI Mode) — Copilot needs
  scraping (Bright Data), the rest have APIs. → [[Product Overview]]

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
