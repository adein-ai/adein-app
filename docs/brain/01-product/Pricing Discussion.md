# Pricing Discussion

*Working record of the pricing and COGS discussion of 2026-09-06, decisions finalised 2026-09-07 (section 9). Supersedes the cost assumptions in [[Cost Economics]], the scan-redesign handoff and the stale margin table in `docs/costing/EXPENDITURES.md` where they conflict. Every number here is either MEASURED (from a run on that date) or ESTIMATE (list-price arithmetic, not yet run). Decisions marked LOCKED were confirmed by the founder in chat; OPEN items still need a call.*

Companion notes: [[Competitor Pricing 2026-09]], [[Pricing and Plans]], [[Cost Economics]]. Raw data and reports: `dry-run/cost-probe/` (REPORT.md, DOWNGRADE.md, COLLECTOR-PILOT.md, COLLECTOR-vs-API-differences.md, VENDORS-collection.md, results.json, downgrade-comparison.json).

## 1. What was measured on 2026-09-06

Three studies, same 30 neutral buyer prompts (mixed category, India market, English), three fresh repetitions each, every answer analysed separately by Haiku. Total spend about $13.50.

| Study | Answers | Finding |
|---|---|---|
| Four-engine API benchmark | 360 | $0.073 per prompt across four engines incl. analysis; ChatGPT half of it |
| Model downgrade test | 450 | Cheaper OpenAI and Claude models change what is measured; rejected |
| Bright Data collector pilot for ChatGPT | 90 | 90/90 delivered, $0.0015 per record, India-correct, closer to the consumer app |

### Per-answer cost, generation plus Haiku analysis

| Engine | Generation | Analysis | Total | Basis |
|---|---|---|---|---|
| ChatGPT, API gpt-5.4-mini + web search | $0.0350 | $0.0014 | $0.0364 | MEASURED. 13,300 input tokens per answer because OpenAI bills the pages read |
| ChatGPT, Bright Data collector, country IN | $0.0015 list, $0 inside 5,000 free records/month | $0.0015 | $0.0030 | MEASURED |
| Google AI Mode, collector | $0.0015 | $0.0015 | $0.0030 | ESTIMATE, same vendor price, not yet run |
| Google AI Overviews, collector | $0.0015 to $0.003 | $0.0015 | $0.003 to $0.0045 | ESTIMATE, SERP price unverified |
| Copilot, collector | $0.0015 | $0.0015 | $0.0030 | ESTIMATE, same vendor price |
| Gemini, collector | $0.0015 | $0.0015 | $0.0030 | ESTIMATE; docs say no web-search control, country support untested |
| Gemini, API gemini-3.8-flash grounded | $0.0034 tokens + $0.0156 grounding | $0.0024 | $0.0214 | MEASURED. 73% is Google's $14 per 1k queries; 5,000 free per month at account level |
| Perplexity sonar, located | $0.0054 | $0.0015 | $0.0068 | MEASURED, provider-reported |
| Claude sonnet-5, model-only | $0.0066 | $0.0018 | $0.0084 | MEASURED |
| Claude sonnet-5, web search + location | about $0.028 | $0.0018 | about $0.030 | ESTIMATE, never measured; $10 per 1k searches plus pages as input tokens |

### Rejected downgrades (MEASURED)

| Configuration | Cost | Why rejected |
|---|---|---|
| gpt-5.4-mini, search context low | $0.0363 | no effect, setting ignored |
| gpt-5.4-mini, no reasoning parameter | $0.0160 | searches on 66% instead of 88%, top pick matches baseline 35% |
| gpt-4.1-mini | about $0.013 billed | every dated search said 2024, polluted citations, question-fit 13/24 vs 21/24 |
| claude-haiku-4-5 | $0.0031 | flipped India skincare top pick to global brands, more hallucination |

Noise floor: the same configuration agrees with itself on brand sets only about 0.54 between repetitions. A prompt needs four or more samples per window before its trend means anything. Cadence is about samples per prompt per window, not freshness.

## 2. Decisions

| Item | Status | Value |
|---|---|---|
| ChatGPT collection | LOCKED | Bright Data collector primary; API as labelled control and non-silent fallback; separate series, method stamped on every row |
| Other engines | LOCKED in principle | Perplexity API located; Gemini via collector pending a free pilot, else API; Google AI Mode and AI Overviews via collector on Pro; Copilot deferred until reliable |
| Claude | LOCKED for launch | model-only with market hint, labelled "no search, market hint"; grounded Claude revisited after launch |
| Prompts | LOCKED | 30 Standard, 80 Pro (founder's latest shape; earlier 60) |
| Standard | LOCKED shape | $29, weekly refresh, daily rolling monitoring, 1 country, customer picks 3 engines, 4th engine (mostly Claude) at +$19 |
| Pro | OPEN on engine count and Claude | $99, every 3 days, daily rolling monitoring, multi-country, 7 engines proposed (ChatGPT, Gemini, Perplexity, Claude, AI Mode, AI Overviews, Copilot); alternative 4 base engines plus optional engines at $19 each |
| Cadence copy | LOCKED | "monitored daily, every prompt refreshed weekly / every 3 days"; never "daily scan"; never a score without its sample count |
| Dry run | LOCKED | 10 Indian and 10 US brands, market-specific collection, after the rebuild |
| Brand Battle | proposed | branded comparison prompts as a separate score, 6 of 30 on Standard, 12 of 80 on Pro |

## 3. COGS, all engines on the collector where possible

Assumptions: infra share $2.33 per customer at 20 customers (Vercel Pro $20, Supabase Pro $25, domain; $46.50 at 1 customer, $0.47 at 100); briefs and database $0.21 Standard, $0.57 Pro; recommendations $0 (deterministic). Stripe scenarios below.

### Stripe

| Setup | On $29 | On $99 | Applies when |
|---|---|---|---|
| India account, Indian card in INR | 2.36% = $0.68 | $2.34 | Indian customers billed in rupees |
| India account, foreign card in USD (3% + 2% FX, 18% GST on fees) | 5.9% = $1.71 | $5.84 | US customers on the Indian account |
| US account, foreign card | 5.4% + $0.30 = $1.87 | $5.65 | only with a US entity |

The vault's earlier 2.9% figure is the US domestic rate and does not apply. Tables below use the foreign-card rate; Indian-card margins are about 3 points higher.

### Standard, $29, 30 prompts weekly, 130 answers per engine

| | Typical pick: ChatGPT, Gemini, Perplexity | Worst pick for us: Perplexity, Claude, one collector | 4th engine added, Claude, +$19 |
|---|---|---|---|
| LLM | $1.66 | $2.37 | $3.47 |
| COGS | $5.91 | $6.62 | $8.84 on $48 |
| Margin | 80% | 77% | 82% |
| Margin, Indian card | 83% | 81% | 85% |

With Gemini on the API instead of the collector: LLM $4.07 for three engines, $5.17 for four, margin 71% and 68%; stress 62% and 56%.

### Pro, $99, 80 prompts every 3 days, 800 answers per engine

| Pro shape | LLM | COGS | Margin | Stress margin |
|---|---|---|---|---|
| All 7 engines, Claude model-only | $24.16 | $32.90 | 67% | 64% |
| 4 base engines, 3 optional at $19 each | $16.96 base | $25.70 | 74% base | 71% |
| All 7 plus Claude with web search | about $41.40 | about $50.20 | 49% | 40% |

Earlier Pro shapes for reference (60 prompts, Gemini and everything but ChatGPT on APIs): every 3 days $79 margin 60%, every 4 days 68%, every 5 days 72%; the founder's 7-engine spec with Gemini on the API and grounded Claude came to 34%.

Stress test definition: output tokens up 50%, Gemini queries up 50% where on the API, 10% of answers regenerated, collector records at list price, no free tiers.

Free tiers: Bright Data 5,000 records per month covers about one Pro brand at four or five collector engines; Google's 5,000 free grounding queries are worth about $70 per month at account level and are treated as a shared credit, never a per-brand saving. At about 100 Pro brands Bright Data's $499 Scale plan (384k records) beats pay-as-you-go.

Each optional collector engine on Pro costs about $2.40 per month against $19 revenue. The Standard 4th engine (Claude model-only) costs $1.10 against $19.

## 4. Claude: model-only versus web search

Not a contradiction, two different bills for the same model. Model-only is the second cheapest engine ($0.0084, measured). Web search adds $10 per 1k searches plus the pages read as Sonnet input tokens (about $0.030, estimate). Claude without web search costs $1.10 on Standard and $6.72 on Pro and does not hurt the margin.

Quality difference (model-only MEASURED, grounded from how the tool works, not yet run on our prompts):

- Model-only names the most brands of any engine (6.3 per answer) because it lists from memory; zero citations, no prices, no dates; answers no-cue prompts for the US unless given a market hint.
- Model-only knows nothing after its training cutoff. A brand that launched or grew in the last year will never appear and its Claude score cannot move whatever the customer does. This is the product reason grounded Claude matters on Pro.
- Grounded Claude carries citations (Sources tab and citation share work), current prices, the country setting, and is closer to Claude.ai, which searches by default. Brand count will probably fall.
- Recommendation: model-only as the cheap 4th engine on Standard, labelled "no search"; measure grounded Claude on 30 prompts (about $1) before deciding whether it is included on Pro at 49% margin or sold as a $19 add-on that roughly breaks even.

## 5. Google AI Mode versus AI Overviews

Different surfaces, listed as two engines by Otterly and Peec. AI Overviews is the AI summary box at the top of a normal Google results page; it appears only on some, mostly informational, queries. AI Mode is a separate tab that gives a full conversational answer to every query. A brand can be in one and not the other; they draw on different retrieval; buyers meet AI Overviews by accident and choose AI Mode. Collected as two separate collector jobs.

## 6. Competitive position (see [[Competitor Pricing 2026-09]])

Like-for-like, four engines including Gemini and Claude: Otterly needs $67 for 15 prompts or $189 for 100; Peec Starter $95 is three engines and one country; Profound Starter $99 is ChatGPT only; Semrush $99 is annual billing only and no Claude; LLM Pulse €49 is the nearest cheap rival (weekly, extra models €10 each). ClerAEO at $29 and $99 is the cheapest like-for-like at both tiers. Daily is the market default above $29; rolling daily collection gives the daily dashboard at no cost, and ChatGPT daily on the collector is nearly free if wanted as a headline. Gaps to own: more than 50 prompts under $100, multi-country on the cheap plan, unlimited recommendations, all engines included.

## 7. Cost optimisations

Adopted into the build: ChatGPT (and pending pilot, Gemini) on the collector; duplicate-job lock; retry analysis without regenerating; parser-first analysis; marketplace exclusion list in the analyser; rolling daily collection. Follow-up after launch: Batch APIs for Claude, Gemini tokens and Haiku analysis (about $4.70 per Pro brand at API rates); shared answer bank on canonical prompts (needs a market dimension and 10+ brands per vertical). Rejected: all model downgrades; API aggregators (no saving, different host).

## 8. Open items

1. Pro engine list: 7 included vs 4 plus optional; Copilot deferred either way.
2. Grounded Claude: measure on 30 prompts, then include on Pro, sell as add-on, or defer.
3. Gemini collector pilot: does country work, does it search, what does it return.
4. Google AI Overviews collector price (SERP API) unverified.
5. Stripe account country, which decides the fee rate for US customers.
6. Countries and brands per plan (proposed 1/1 Standard, 3/3 Pro), on-demand runs (2/6), seats.
7. Plan file in code still says 20/40 prompts; sampler is 2/day flat; engines wired = 2. All change in the rebuild.

---
*Written 2026-09-06 from the session's measured runs and the founder's decisions. Update this note when any item above changes; add the dated entry to [[Change History]].*

## 9. Decisions finalised 2026-09-07 (supersede section 2 where they differ)

**Plans, product cost only (Stripe excluded from COGS by founder decision):**

| Plan | Price | Prompts | Refresh | Engines | Extras | COGS | Margin |
|---|---|---|---|---|---|---|---|
| Standard | $29 | 30 | weekly, daily rolling monitoring, 1 country | ChatGPT, Gemini, Perplexity | Claude model-only at +$9 (labelled "no search"); at least 4 on-demand runs/month; 6 branded prompts as Brand Battle | $4.21 (+$1.10 with Claude) | 85% (86% with Claude) |
| Pro | $99 | 80 | every 3 days, daily rolling monitoring, multi-country | ChatGPT, Gemini, Perplexity, Claude grounded (one-search cap, Batch API) plus AI Overviews, AI Mode, Copilot | 8 to 10 on-demand runs/month; 12 branded prompts as Brand Battle | $32.94 all seven; $25.14 four engines | 67% / 75% |

Fixed part: $2.33 infrastructure share at 20 customers plus briefs and database. Grounded Claude and the Gemini collector are ESTIMATES until the two pilots run; Gemini on the API instead costs about 15 points.

**Collection architecture:**

| Path | Source |
|---|---|
| Onboarding first scan and on-demand runs | Official APIs, all engines, labelled "preview, API-based" |
| Scheduled: ChatGPT, Gemini, AI Mode, AI Overviews, Copilot | Bright Data collector, located by country |
| Scheduled: Perplexity | API, located |
| Scheduled: Claude on Pro | API with web search and location, `max_uses` 1, Batch API |
| Claude on Standard | API model-only with market hint, labelled |
| Control | Small permanent API shadow sample on ChatGPT for drift detection |

**Automatic fallback (founder decision 2026-09-07):** whenever a collector job fails, returns under 90% of records, or misses its window (30 minutes for scheduled scans), that engine runs through the API for that run, automatically. Fallback rows go into their own labelled series and are never merged into the collector trend; the dashboard marks the run "collected via API". The next scheduled run tries the collector first. A run is all collector or all API per engine, never mixed. An engine budget caps fallback spend per brand per month and alerts before it is exceeded (an outage lasting a month adds roughly $20 per Pro brand).

**Removed from the decision set:** the model downgrade options. They remain in section 1 only as rejected findings; no cheaper generation model will be used.

**Open before the build:** Gemini collector pilot (free); grounded Claude measurement with the cap (about $1); AI Overviews collector price; Stripe account country (finance model only).

## 10. Update 2026-09-07 (evening): grounded Claude measured, accepted; Pro pricing open

Grounded Claude (`max_uses` 1, located) measured at about $0.045 direct / $0.027 batch per answer,
not the $0.015 to $0.02 assumed above. Founder decision: proceed with grounded Claude everywhere
(model-only removed from the product, superseding the Standard row in section 9). Standard add-on
still about $3.50 against $9. Pro COGS all seven engines about $38.50 (margin about 61%); the Pro
price and shape will be revisited later, nothing changes now. Source of truth for the build:
[[Visibility v3 Pipeline]].

