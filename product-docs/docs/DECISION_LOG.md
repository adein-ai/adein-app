# ClerAEO — Decision Log

*Running log of every locked decision across all features. Single source of truth for engineering.*

*Last updated after: LLM Matrix + Topic Visibility Deep-Dive.*

---

## Legend

- **Feature** — which cluster/feature the decision belongs to
- **Decision** — short title
- **Locked Choice** — the actual answer
- **Rationale** — one-line why (for context if debated later)

---

## Project-Level (locked before any cluster)

| # | Decision | Locked Choice | Rationale |
|---|---|---|---|
| P1 | ICP | D2C brands + D2C agencies managing 5-15 brands | Underserved by Profound (enterprise) and Otterly (weak recommendations) |
| P2 | Positioning | "Profound features. Otterly Starter pricing." | Clear wedge in market |
| P3 | Pricing — Standard | $29/mo, 1 brand, 15 prompts, no recommender | Ties Otterly Starter but daily vs weekly |
| P4 | Pricing — Pro | $59/mo, 1 brand, 30 prompts, recommender included | Cheapest with recommender in market |
| P5 | Pricing — Studio | $149/mo, 5 brands, 30 prompts | Matches Listable Labs Scale |
| P6 | Pricing — Agency | $299/mo, 10 brands, 30 prompts | 25% cheaper than Listable Labs Max |
| P7 | Refresh rate | Daily (all tiers) | Table stakes vs competitors; Standard beats Otterly weekly |
| P8 | LLM engines tracked | 5 (ChatGPT, Perplexity, Gemini, Claude, Copilot), bundled | Avoid Otterly's per-engine add-on trap |
| P9 | Frontend stack | Next.js + React + TypeScript + Tailwind | Existing dashboard |
| P10 | Backend API | Node.js + TypeScript | Existing dashboard |
| P11 | Recommender service | Python + FastAPI (separate microservice) | LLM/data tooling ecosystem |
| P12 | Database | PostgreSQL + pgvector extension | Skip separate vector DB at V1 scale |
| P13 | Job orchestration | BullMQ (Redis-backed) | Simpler than Temporal for V1 scale |
| P14 | Crawler | Playwright (existing — reuse) | Already built for dashboard |
| P15 | LLM routing | Haiku 4.5 (simple) → Sonnet 4.6 (default) → Opus 4.8 (YMYL only) | Cost/quality balance |
| P16 | Prompt caching | ON from day 1 | 40% cost reduction |
| P17 | Batch API | Use for nightly runs | 50% off async work |
| P18 | Multi-tenancy | account_id + brand_id on every new table | Enforced at row level |
| P19 | Vertical templates | Blank at V1 — customize live for first 5 clients | Avoid guessing what customers need |
| P20 | Cost target | ~$5.50/brand (Standard), ~$15/brand (Pro) after optimization | Healthy 68-81% margins |

---

## Cluster 1 — Visibility (Locked)

| # | Decision | Locked Choice | Rationale |
|---|---|---|---|
| V1 | Visibility formula | Composite: `(mention_rate × 0.50) + (position_quality × 0.30) + (llm_coverage × 0.20)` | Balanced across all 3 signals |
| V2 | Weight choice | Option A: 50 / 30 / 20 | Defensible, explainable, revisit after 3 months |
| V3 | Position decay function | Harmonic: `position_score(p) = 100 / p` | Matches click-through-rate research |
| V4 | Sample count | 2 samples per (prompt × LLM × day) | Sweet spot between cost and noise |
| V5 | Aggregation window | 7-day rolling default, 30-day toggle | Standard for AEO dashboards |
| V6 | Sample timing | Split 6am + 6pm UTC | Captures intraday variance |
| V7 | Brand alias storage | JSON column on accounts table | Simpler than separate table |
| V8 | Sentiment tracking | Deferred to V1.5 | Not core to visibility |
| V9 | Query volume weighting | Deferred to V1.5 (DataForSEO integration) | ~$0.50/brand additional cost |
| V10 | New-prompt warm-up | 3 samples days 1-2, then 2/day after | Faster convergence for fresh prompts |
| V11 | Cold-start for new competitors | "Collecting data..." badge for first 3 days | Prevents 0% misleading display |
| V12 | "I don't know" LLM responses | Excluded from denominator, tracked separately as indeterminate rate | Prevents penalizing brands for LLM ignorance |
| V13 | Confidence indicator | Low (<3 days), Medium (3-6 days), High (≥7 days) | Honest data display |
| V14 | Brand detection | Exact match + alias list (V1); fuzzy matching in V1.5 | Alias list covers 90% of variations |
| V15 | Position parsing | Rule-based in V1 (LLM-assisted for ambiguous in V1.5) | Deterministic, cheap |

---

## Cluster 2 — Metrics (Locked)

### Mention Count

| # | Decision | Locked Choice | Rationale |
|---|---|---|---|
| M1 | Display format | Raw integer | Not normalized — clear tooltip differentiates from Rate |
| M2 | Multi-mention same response | Count as 1 per response | Prevents inflation from verbose responses |
| M3 | Time window | 7-day rolling (30-day toggle) | Matches visibility window |
| M4 | Per-LLM breakdown | Shown on hover | Adds detail without cluttering |

### Position Calculation

| # | Decision | Locked Choice | Rationale |
|---|---|---|---|
| M5 | Display format | 1 decimal place (e.g., 2.1) | Matches existing dashboard |
| M6 | Value when 0 mentions | "—" (em dash) | Not 0 (misleading) |
| M7 | Multi-mention same response | Best (lowest) position wins | Rewards prominence |
| M8 | Essay format parsing | Order of first mention | Deterministic V1 rule |
| M9 | Tied recommendations | Assign average position to all tied brands | Fair to ties |
| M10 | Position > 10 handling | Include but log for engineering review | Consider median in V1.5 if outliers become common |
| M11 | Brand not mentioned at all | Excluded from Position calculation | Position is mentions-only metric |

### W/W Change Calculation

| # | Decision | Locked Choice | Rationale |
|---|---|---|---|
| M12 | Baseline window | Previous 7 days (days 8-14 ago) | Standard SaaS pattern |
| M13 | Minimum data required | 14 days | Two 7-day windows needed |
| M14 | Display threshold | Show number only if \|change\| ≥ 5% | Below noise threshold, hide fake precision |
| M15 | Divide-by-zero (prev = 0) | Show "—" | Not "+∞%" |
| M16 | Insufficient data indicator | "—" in Change column (no badge) | Clean, minimal |
| M17 | Per-component breakdown | Available on hover (mention/position/coverage deltas) | Power-user detail |
| M18 | Arrow direction | ↑ positive, ↓ negative | Standard convention |
| M19 | Values below threshold | Show "—" (not "flat" or 0%) | Consistent no-signal indicator |

---

## Cluster 3 — LLM Matrix + Topic Visibility (Locked)

### LLM Matrix

| # | Decision | Locked Choice | Rationale |
|---|---|---|---|
| LM1 | Empty cell (never appeared) | "—" (em dash) | Distinct from 0; matches other empty-data patterns |
| LM2 | Empty cell (warm-up < 3 days) | "Collecting..." with grey background | Clear signal that data is coming |
| LM3 | Empty cell (LLM API failure) | Grey cell + tooltip "Data unavailable" | Differentiated from real emptiness |
| LM4 | Minimum sample size to show number | ≥ 50 samples per cell | Below this, noise too high to trust |
| LM5 | Brand row sort order | By overall visibility ↓, user brand marked "YOU" | Yours easy to spot; leaderboard framing |
| LM6 | LLM column sort order | Fixed alphabetical (ChatGPT, Claude, Copilot, Gemini, Perplexity) | Predictable across visits |
| LM7 | W/W change per cell | On hover only | Avoids visual clutter |
| LM8 | Cell trend micro-sparkline | Deferred to V1.5 | Complexity vs value; not urgent for launch |
| LM9 | Biggest-gap highlight | Bold border on lowest cell in your row, ONLY if gap ≥ 15 points | Prevents highlighting noise |
| LM10 | Cell coloring | Subtle grayscale only (no red/green) | Minimalist design; accessibility |

### Topic Visibility

| # | Decision | Locked Choice | Rationale |
|---|---|---|---|
| TV1 | Who defines topics | Customer manual at V1 (auto-clustering in V1.5) | Keep customer in control initially |
| TV2 | Auto-suggest at onboarding | Yes — Claude offers groupings from prompt list, customer approves each | Reduces friction without losing control |
| TV3 | Minimum prompts per topic | ≥ 3 to display | Below this, per-topic noise too high |
| TV4 | Prompt-topic relationship | One topic per prompt in V1 | Simpler data model; multi-tag in V1.5 |
| TV5 | Untagged prompts handling | Bucket at bottom of list with grey styling + label "(Not yet grouped)" | Distinguishable but not hidden |
| TV6 | Sort order default | By score DESCENDING (best first), with toggle for ascending (worst first) | Descending = demo-friendly; toggle = problem-solving |
| TV7 | Competitor topic comparison | On hover in V1 — only if ≥ 3 shared prompts in that topic | Prevents misleading comparisons |
| TV8 | Topic W/W change | On hover only | Avoids clutter |
| TV9 | Topic renaming | Rename affects display only; data keyed on topic_id (immutable) | Preserves historical data integrity |
| TV10 | Topic × LLM cross-filter | Available in V1 but flagged "(low confidence)" if < 50 samples | Honest about compound-filter noise |

---

## Open Decisions (Not Yet Locked)

None currently — all decisions from completed features are locked.

Pending for future clusters:

| Cluster | Decision blocked on |
|---|---|
| Recent Citations | Not yet discussed |
| Competitors panel | Not yet discussed |
| Recommendation Core | Not yet discussed |
| Audit System | Not yet discussed |
| Prompt Intelligence | Not yet discussed |
| Brief Generation | Not yet discussed |
| Attribution Loop | Not yet discussed |
| Forum Signals | Not yet discussed |
| Foundations | Not yet discussed |
| Engineering Standards | Not yet discussed |

---

## Deferred to V1.5

| Feature | From cluster | Reason |
|---|---|---|
| Sentiment analysis | Visibility | Not core; adds complexity |
| Query volume weighting | Visibility | Needs DataForSEO ($0.50/brand) |
| Fuzzy brand matching | Visibility | Alias list covers 90% |
| Multi-language / geographic | Visibility | V1 = one market per brand |
| Per-LLM position normalization | Visibility | Wait for real variance data |
| LLM-assisted position classification | Metrics (Position) | Rule-based works for 90% of cases |
| Median position (instead of mean) | Metrics (Position) | Only if outliers become common |
| 30-day / 90-day change display | Metrics (W/W Change) | 7-day sufficient for launch |
| Volume-weighted metrics | Metrics | Needs DataForSEO |
| Buy-intent visibility feature | Metrics / Visibility | Wait for customer demand signal |
| Cell trend sparklines | LLM Matrix | Visual complexity vs value |
| Per-prompt drill-down inside cell | LLM Matrix | Sub-cell noise too high |
| Auto-clustered topics | Topic Visibility | V1 keeps customer in control |
| Multi-tag prompts (multiple topics) | Topic Visibility | Data model change; wait for demand |
| Topic × LLM combined heat-map | Topic Visibility | Compound-filter noise too high |
| Red/green heat coloring | LLM Matrix | Accessibility + minimalism |
| DataForSEO integration | Project-wide | ~$50/mo total, add after 10+ paying customers |
| Free public GEO Audit tool | Project-wide | Lead-gen after V1 launch |
| White-label for agencies | Project-wide | 3-day build; add when first agency asks |

---

## Deferred to V2

| Feature | Reason |
|---|---|
| CMS auto-publish (WordPress, etc.) | Not core to recommendations |
| Agentic auto-execution | Wait for V1 usage data |
| No-code workflow builder | Profound's enterprise feature |
| ML ranker (replaces hand-tuned scoring) | Needs 3 months feedback data |
| YouTube monitoring | Reddit + Quora sufficient |
| Multi-language UI | English-only V1 |
| Mobile UX polish | Web-first |
| Public API access | Not V1 priority |
| Ahrefs/SEMrush integration | $500+/mo, only if enterprise asks |
| Industry baseline benchmarks | Needs 6+ months cross-customer data |
| Trend forecasting | Needs ML |
| Alerting on significant changes | Needs notification infra |
| Adding 6th LLM (Meta AI, Grok) | LLM Matrix expansion; enterprise ask |
| Historical topic performance timeline | Needs longer data horizon |

---

# ═══════════════════════════════════════════════════════════
# CROSS-CUTTING CHANGES AFTER FINAL REVIEW (2026-07-08)
# ═══════════════════════════════════════════════════════════

*These are the GLOBAL changes from the 3-agent Opus final review + founder decisions. Cluster-specific changes live at the bottom of each cluster's deep-dive doc under "Changes After Final Review." This section holds only the project-wide ones.*

## FR-1. Two old master docs RETIRED
`ClerAEO_V1_workflow.docx` and `Cleraeo Final stack.docx` are moved to `/docs/archive/` — they contradicted the deep-dives on scope, cost, cadence, build order. The 11 deep-dive docs + this DECISION_LOG are now the sole source of truth. See `archive/README.md`.

## FR-2. LLM count: V1 = 4 LLMs (Copilot DROPPED), V1.5 = 9 LLMs
- **V1**: ChatGPT, Perplexity, Gemini, Claude (all have APIs).
- **Copilot dropped from V1** — no API, requires scraping (biggest reliability + cost risk). Returns in V1.5.
- **V1.5 = 9 engines**: the above + Copilot, Grok, DeepSeek, Google AI Overviews, Google AI Mode.
- Every "5 LLMs" reference in the deep-dives now reads "4 in V1."

## FR-3. Pricing & margin floor rule
- **Rule: every tier holds a 50-60% margin MINIMUM.** Willing to raise prices to hold it.
- Honest costs corrected (the old $5.50/81% numbers were fiction):

| Tier | Revenue | Real cost UNOPTIMIZED | Cost AFTER optimizations | Margin after opt |
|---|---|---|---|---|
| Standard (1×15, 1 sample/day) | $29 | ~$11 (62%) | ~$4-5 | ~84% |
| Pro (1×30, 2 samples/day) | $59 | ~$22-24 (59%) | ~$10-11 | ~81% |
| Studio (5 brands) | $149 | ~$110-120 (⚠️ 20-33%) | ~$47 | ~68% |
| Agency (10 brands) | $299 | ~$220-240 (⚠️ 20-36%) | ~$82 | ~73% |

- **CRITICAL**: the good margins only exist AFTER the cost optimizations are built. Ship without them and Studio/Agency run near break-even. Optimizations are must-build, not nice-to-have.

## FR-4. Must-build cost optimizations (locked)
1. **Batch API on ChatGPT/Gemini/Claude sampling** — 50% off, ~$6.50/brand saved (Pro).
2. **Perplexity 1 sample/day, not 2** — its $5/1k flat fee is undiscountable/un-batchable; frequency is the only lever. ~$4.50/brand saved.
3. **Standard tier 1 sample/day** (display-heavy, capped recommender). ~$5/brand saved.
4. **Route internal classification to Haiku 4.5** (briefs stay Sonnet).
5. **Cap sampling output ~400 tokens** + truncation-retry guard.
6. **Self-host Playwright** for GEO Audit crawling; paid scraping (Bright Data) ONLY for Copilot in V1.5.
7. **Remove the "40% caching savings"** from all cost math — it does ~nothing on short sampling prompts.
8. **Single crawl + single embedding per content hash** (dedup across GEO Audit, Cannibalization, Prompt Discovery).
- **Cross-customer sample dedup → V1.5** (mainly an Agency/Studio benefit; painful retrofit noted but acceptable).

## FR-5. Attribution DEMOTED (not removed)
- Renamed "Attribution Tracker" → **"Visibility Trend Since You Shipped."**
- Window widened 28 → **60-90 days**; day-28 = interim "early signal," not final verdict.
- Reframed as **leading indicator**, not causal claim ("here's how visibility moved after you shipped").
- Data collection unchanged (cheap). Full detail in Attribution_DeepDive §13.

## FR-6. Standard tier gets a CAPPED recommender (contradiction resolved)
- Standard HAS a recommender, capped: **3 scorecard opens/week**, only **3 rec types** (Content gap, On-page rewrite, Schema fix).
- Per-LLM recs, competitor mining, cannibalization, freshness = **Pro+ only** (upgrade drivers).

## FR-7. Integrations
| Integration | Tier | Value | Cost to us |
|---|---|---|---|
| Google Analytics (GA4) | **V1** | "AI drove X traffic" | Free |
| Shopify revenue attribution | V1.5 | "AI drove $X sales" | Free |
| Google Search Console | V1.5 | Real query data + **cost optimizer** (replaces paid volume API) | Free |
- All are OPTIONAL, free to us (customer connects own account). Only GSC reduces our cost. None reduce LLM sampling cost.

## FR-8. New bugs fixed (beyond Final_Fixes)
1. **LLM Matrix single-cell formula** — was degenerate (capped at 84). Re-normalized to 0.625/0.375. Fix ALL worked examples before any demo. (MatrixTopic §C.1)
2. **Impact score formula** — no normalization, "most prompts wins." Added 0-1 query_factor. (RecEngineCore §12.1)
3. **FreeFeatures queries** averaged a nonexistent visibility column. Rewritten to compute from components. (FreeFeatures §13.1)
4. **Freshness rec** can't fire for 14 days (needs W/W) — documented. (RecTypes §12)
5. **Schema-fix + On-page-rewrite** depend on GEO Audit → onboarding auto-runs first audit. (GEOAudit §13.1)

## FR-9. PRODUCT FLOOR — confirm these exist or scope them (SHIP-BLOCKERS)
Absent from all 16 docs. A paid multi-tier SaaS cannot launch without them:
- **Billing** (Stripe subscriptions) — recommend Stripe hosted checkout, don't build custom.
- **Auth / user management** — recommend Supabase or Clerk (also gives multi-tenancy/RLS nearly free).
- **Domain ownership verification** — before crawling/auditing a customer's site.
**ACTION: confirm these already exist in the current dashboard, or add ~1-2 weeks to build.**

## FR-10. Still-OPEN decisions (NOT locked — need founder/eng input)
- **Prompt surface count** (Prompt Discovery §8.1) — how many candidates to show. Decide with engineer.
- **Google Ads MCC account owner + timeline** (Prompt Discovery §14.2) — critical-path external dependency, no owner. Start this week.

## FR-11. Launch strategy (from adversarial review)
- **Launch NARROW to design partners**, not public self-serve. Frame: "your data improves over 2 weeks."
- **Lead with the real edge**: daily 4-LLM tracking + per-LLM specific recs ("Copilot pulls from Bing" style). Hard to copy.
- **Do NOT market**: Reddit monitoring (V1.5) or attribution-as-proof (demoted). Two of four claimed moats aren't real at V1.
- **Front-load day-1 value**: make GEO Audit + Competitor Weakness Radar the onboarding centerpiece so the first session isn't an empty "Collecting…" screen (the trial-churn window).

## FR-12. Data moat strategy (long-term, deliberate)
- **Narrow ICP is a DATA strategy, not just go-to-market.** 100 customers in one vertical = a longitudinal AEO dataset nobody else has; 100 spread across verticals = weak data.
- **Preserve structured sample data FOREVER** (raw text 90 days, extracted structured data indefinitely). This accumulated dataset is the real long-term moat — enables Category Baseline (V1.5), trend prediction (Year 1-2), and eventual forecasting (Year 2+).
- Storage is cheap: managed Postgres $25-50/mo handles hundreds of brands.

## FR-13. Honest timeline
- **Narrow useful V1** (sampling + scoring + dashboard + gap detector + scorecards + briefs + GEO Audit): **6-8 weeks**, 1 engineer + founder full-time, buying infrastructure (Supabase/Clerk/Stripe) not building it.
- **Full V1 as specced**: 3-4 months realistic. Semi-full-time: 5-6 months.
- Coding tools help ~30-40% (boilerplate/CRUD), NOT the hard parts (scrapers, LLM tuning, multi-tenant edge cases).

---

## How to Use This Log

- **Before designing a new feature**: check here for related locked decisions
- **When engineering asks "why X?"**: rationale column has the answer
- **When revisiting a decision**: mark the row as "REVISITED [date] → new choice" (don't delete)
- **After each cluster deep-dive**: add all new locked decisions to this file
- **Cluster-specific post-review changes**: at the bottom of each cluster's deep-dive doc under "Changes After Final Review"
- **Project-wide post-review changes**: the FR-1 through FR-13 section above

---

## Related Docs

- `~/Claude Code/ClerAEO/docs/ClerAEO_V1_EngineeringSpec.pdf` — master spec
- `~/Claude Code/ClerAEO/docs/Visibility_DeepDive.docx` — full context for V-series decisions
- `~/Claude Code/ClerAEO/docs/Metrics_DeepDive.docx` — full context for M-series decisions
- `~/Claude Code/ClerAEO/docs/MatrixTopic_DeepDive.docx` — full context for LM-series + TV-series decisions
- `~/Claude Code/ClerAEO/docs/ClerAEO_Feature_Tracker.xlsx` — 76-feature engineering tracker
- `~/Claude Code/ClerAEO/PROJECT_MEMORY.md` — resume context for new sessions
