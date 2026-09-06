# ClerAEO engine cost benchmark, 2026-09-06

Benchmark ID `cost-probe-2026-09-06-full`. 30 neutral buyer prompts x 4 engines x 3 independent repetitions = 360 answers, plus a separate Haiku analysis pass over every stored answer. Total calculated spend $6.57 against a $25 limit. Raw data: `attempts.jsonl` (602 attempts incl. retries), `analyses.jsonl`, `results.json`, `config.json`, `../prices.json`, `../prompts.json`. No secrets in any file.

## 1. Conclusion

- A four-engine answer costs **7.3 cents** on the launch configuration, analysis included. ChatGPT is half of that and Gemini a third. Claude and Perplexity together are under 2 cents.
- **Standard at $29 works.** LLM cost is about $9.50 per brand per month, total COGS about $13.80 at 20 customers, gross margin about 52 percent.
- **Pro at $59 does not work as specified.** Every prompt every 3 days on 4 engines is 600 answers per engine, $43.80 of LLM cost alone, and a gross margin of roughly 15 percent before any bad month. At $79 it is 35 percent. The Pro cadence or the ChatGPT configuration has to change, and that is a product decision, not a tuning knob.
- The two cost drivers are structural: OpenAI bills the web pages it reads as input tokens (13,300 per answer on average), and Google bills grounding per search query at $14 per thousand, with the model firing 2 to 6 queries on price-sensitive prompts.
- This estimate is mixed-category (skincare, software, electronics, food, finance, services), unbranded, India market, English. Branded comparison prompts were not benchmarked.

## 2. Configuration verified

| Engine | Model returned by API | Endpoint | Grounding | Caps |
|---|---|---|---|---|
| ChatGPT | `gpt-5.4-mini-2026-03-17` | Responses API | web_search tool on, reasoning effort low | 2500 output tokens |
| Claude | `claude-sonnet-5` | Messages API | none, **model-only** | 2500 |
| Perplexity | `sonar` | chat/completions | built in, context size low | 2500 |
| Gemini | `gemini-3.8-flash` | generateContent | Google Search tool on, thinking level low | 2500 |
| Analysis | `claude-haiku-4-5` | Messages API | brand-agnostic extraction to JSON | 800 |

Generation requests contain only the one-line neutral system prompt and the buyer question. No brand, alias, competitor or evaluation intent. Raw answers are stored before analysis. Analysis runs separately over the stored text.

**Important:** this is not the production scan path. The live pipeline still primes the brand into the generation call and has no separate analysis stage. The harness above is the target design; the product must be rebuilt to it before its numbers mean anything. These models are API models and are not exact reproductions of the consumer chat apps.

Pilot batch (20 samples, output cap 1500) was run first, then the cap was raised to 2500 for all engines after one ChatGPT answer truncated. Pilot samples were discarded, not pooled. All 360 final samples share one configuration version.

## 3. Prices verified 2026-09-06

| Provider | Item | Price | Source |
|---|---|---|---|
| OpenAI | gpt-5.4-mini input / output | $0.75 / $4.50 per 1M, reasoning billed as output | developers.openai.com/api/docs/pricing |
| OpenAI | web search tool | $10 per 1k calls, plus search content billed as input tokens at model rate | same |
| OpenAI | batch | 50 percent on tokens, web search in batch **unverified**, community reports unsupported | docs/guides/batch |
| Anthropic | claude-sonnet-5 | $2 / $10 per 1M, batch 50 percent | platform.claude.com/docs/en/about-claude/pricing |
| Anthropic | claude-haiku-4-5 | $1 / $5 per 1M, batch 50 percent | same |
| Perplexity | sonar | $1 / $1 per 1M plus $5 per 1k requests at low context; no batch | docs.perplexity.ai/getting-started/pricing |
| Google | gemini-3.8-flash | $0.75 / $3.75 per 1M through 2026-12-31, then $1.50 / $7.50 | ai.google.dev/gemini-api/docs/pricing |
| Google | grounding | $14 per 1k **queries** after 5,000 free per month shared across Gemini 3.x; scope (project or account) not stated; batch 50 percent on tokens, no discount on grounding | same |

Perplexity reports cost per response in the API; that reported figure is used directly. All other costs are calculated from reported token and search usage at the prices above.

## 4. Per-engine results (90 samples each, all 90 succeeded)

| | ChatGPT | Claude | Perplexity | Gemini |
|---|---|---|---|---|
| Mean cost per answer incl. analysis | **$0.0364** | **$0.0084** | **$0.0068** | **$0.0214** |
| Median | $0.0350 | $0.0081 | $0.0068 | $0.0198 |
| 95th percentile | $0.0644 | $0.0110 | $0.0080 | $0.0473 |
| Max, prompt | $0.0782, P01 sunscreens | $0.0127, P16 | $0.0086, P16 | $0.0903, P10 email platform |
| Generation only | $0.0350 | $0.0066 | $0.0054 | $0.0190 |
| Analysis (Haiku) | $0.0014 | $0.0018 | $0.0015 | $0.0024 |
| Mean input tokens | 13,308 | 35 | 18 | 17 |
| Mean output tokens | 877 (450 reasoning) | 653 | 360 | 913 |
| Grounding rate | 88 percent | model-only | 100 percent | 54 percent |
| Mean searches per answer | 2.1 | 0 | 1 | 1.1 |
| Mean citations | 5.1 | 0 | 19.2 | 4.4 |
| Truncation rate | 0 | 0 | 0 | 0 |
| Retry rate (attempts that failed) | 46 percent | 0 | 65 percent | 0 |
| Cost per usable analysed sample | $0.0455 | $0.0103 | $0.0080 | $0.0247 |
| Cost variability (CV) | 0.50 | 0.17 | 0.09 | 0.80 |
| Mean latency | 8.3 s | 8.4 s | 4.2 s | 5.5 s |

Notes on the quality columns:

- **Retries** were all HTTP 429 rate limits from running 12 requests in parallel on new OpenAI and Perplexity accounts. They cost nothing and every sample eventually succeeded. The product runs at concurrency 5 and spreads a month's work over days, so this is a benchmark artifact, but new accounts have low rate tiers and the scan runner must back off properly.
- **Usable** = completed, not truncated, analysis parsed, at least one brand found. 300 of 360 are usable. The 60 zero-brand answers come from 7 prompts that are not brand questions (P03 niacinamide vs salicylic acid, P07 SPF lip balm, P23 electrolytes, P19 robot vacuums, P22, P04, P25). That is the prompt genre, not an engine failure. Only one analysis call failed (a JSON parse error). Real usability against a tracked brand needs a branded analysis, which the harness does not do.
- ChatGPT found 3.2 brands per answer on average, Claude 6.3, Perplexity 4.7, Gemini 7.3.

By category and complexity, only Gemini moves much: skincare and services around $0.012, finance and electronics around $0.031, because those prompts trigger more searches. ChatGPT sits at $0.033 to $0.039 everywhere.

## 5. Gemini search-usage findings

- 46 percent of Gemini answers ran no search at all despite the tool being enabled (17 of 30 prompts, in at least one repetition). Those answers cost $0.0055 and are effectively model-only while being labelled grounded.
- When it did search, the mean was $0.0347 per answer. Distribution of queries per answer across 90 samples: 0 x41, 1 x9, 2 x35, 3 x1, 4 x3, 6 x1. The cheapest and most expensive Gemini answers differ by 16x.
- Grounding fees, not tokens, are the Gemini cost. 100 billable queries in this run = $1.40 of the $1.93 Gemini total.
- Free allowance: a Standard brand uses about 145 queries per month, a Pro brand about 667. The shared 5,000 per month covers about 34 Standard brands or 7 Pro brands before the fee starts. Whether the allowance is per project or per billing account is not stated.
- Product implication: a per-row `grounded` flag must reflect whether a search actually ran, not whether the tool was enabled.

ChatGPT has the same pattern in milder form: 12 percent of answers did not search and cost $0.0056; the other 88 percent averaged $0.0407 with 14,500 input tokens.

## 6. Monthly LLM cost projections

Formula: samples per engine = prompts x (days / cadence days). LLM cost = samples per engine x sum of mean per-answer cost across the four engines ($0.0730 base, $0.1036 stress, $0.0646 with verified batch savings).

| Plan | Samples per engine | A. Base, full paid rates | Stress | D. Verified batch savings |
|---|---|---|---|---|
| Standard, average month (30.44 d, 4.35 runs) | 130 | **$9.52** | $13.52 | $8.43 |
| Standard, 31 days | 133 | $9.70 | $13.77 | $8.58 |
| Pro, 30 days (10 runs) | 600 | **$43.80** | $62.16 | $38.76 |
| Pro, 31 days | 620 | $45.26 | $64.23 | $40.05 |

By engine, Standard: ChatGPT $4.75, Gemini $2.79, Claude $1.10, Perplexity $0.89. Pro: $21.84, $12.84, $5.04, $4.08.

Stress case = output tokens x1.5, one extra Gemini search per answer, 10 percent regenerations. Batch case = 50 percent on Claude and Gemini tokens and on Haiku analysis only; OpenAI (unverified) and Perplexity (no batch) unchanged; Gemini search fee unchanged.

**B. Expected actual account spend.** Only the Gemini grounding allowance applies. At account level it is worth up to $70 per month (5,000 x $0.014), which is $2.03 per Standard brand up to 34 brands, or $9.33 per Pro brand up to 7 brands. It should be treated as a shared account credit, not a per-brand saving. No free credits exist on the other three providers for these endpoints.

## 7. Rest of COGS (estimates from repo and provider pages, not measured here)

| Item | Standard | Pro | Basis |
|---|---|---|---|
| Fixed infrastructure, commercial floor: Vercel Pro $20, Supabase Pro $25, domain $1.50 = $46.50/mo | $46.50 at 1 customer, $2.33 at 20, $0.47 at 100 | same | Estimate; today the app is on Vercel Hobby and Supabase tier is undocumented |
| Database, storage, bandwidth | under $0.05 | under $0.05 | Estimate; inside Supabase Pro and Vercel Pro allowances |
| Payment processing, Stripe India account, foreign card, USD, incl. 18 percent GST on fees | 5.9 percent = $1.71 | $3.48 / $4.07 / $4.66 at $59 / $69 / $79 | stripe.com/in/pricing, fetched today. Vault's 2.9 percent figure is the US domestic rate and understates this by about half |
| Recommendations | $0 | $0 | Confirmed deterministic in `lib/opportunities/detectors.ts`, no LLM call |
| Briefs (Sonnet, 500-token cap, $2 monthly cap per workspace) | about $0.16 (13 briefs) | about $0.52 (43 briefs) | From `lib/briefs/generator.ts` constants; worst case $0.36 / $0.96 |
| Support and delivery | not included | not included | No definition in the COGS docs |

Gross margin excludes development and marketing. It is not net profit.

## 8. Pricing comparison, 20 paying customers, base LLM cost, average month

| Plan | Price | LLM | Stripe | Infra share | DB | Briefs | COGS base | Left | Margin | COGS stress | Margin stress |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Standard | $29 | 9.52 | 1.71 | 2.33 | 0.05 | 0.16 | **$13.77** | $15.23 | **52.5%** | $17.97 | 38.0% |
| Pro | $59 | 43.80 | 3.48 | 2.33 | 0.05 | 0.52 | **$50.18** | $8.82 | **14.9%** | $68.98 | **-16.9%** |
| Pro | $69 | 43.80 | 4.07 | 2.33 | 0.05 | 0.52 | **$50.77** | $18.23 | **26.4%** | $69.57 | -0.8% |
| Pro | $79 | 43.80 | 4.66 | 2.33 | 0.05 | 0.52 | **$51.36** | $27.64 | **35.0%** | $70.16 | 11.2% |

At 1 customer the infra share is $46.50 and Standard is under water; at 100 customers it is $0.47 and Standard margin rises to about 59 percent. Pro margins move by less than 4 points across that range because LLM cost dominates. The Gemini allowance (section 6B) adds about 7 points to Standard and about 16 points to Pro for the first 7 Pro brands only; it should not drive the pricing decision.

## 9. Ranked cost-saving options

Ranked by dollars saved on a Pro brand per month. "Tradeoff" items change what is measured and need a separate product decision; "free" items do not.

| # | Option | Pro saving / month | Standard | Effort | Measurement effect | Scale needed |
|---|---|---|---|---|---|---|
| 1 | **Pro cadence every 5 days instead of 3** (360 samples per engine) | $17.50 | n/a | config | fewer samples per prompt per month (6 vs 10) | none. Tradeoff |
| 2 | **ChatGPT web search `search_context_size: low`** (not tested; OpenAI documents low/medium/high, default medium; expected to cut the 13k search-content tokens materially) | est. $5 to $10 | $1 to $2 | 1 line + 30-sample test (~$1) | may reduce citations per answer; must be measured | none. Test first |
| 3 | ChatGPT on gpt-4.1-mini (fixed 8k search block, $0.40/$1.60): est. $0.016 per answer vs $0.036 | $12 | $2.60 | config | older generation than the ChatGPT app runs; citations similar | none. Tradeoff |
| 4 | Gemini grounding allowance used at account level | up to $9.33 for first 7 Pro brands | $2.03 up to 34 brands | none | none | shared credit, not per brand |
| 5 | Claude via Batch API for scheduled scans (verified 50 percent) | $2.50 | $0.55 | half a day, async job | none; results within hours | none. Free |
| 6 | Gemini via Batch mode (verified 50 percent on tokens only) | $1.65 | $0.35 | same job as 5 | none | none. Free |
| 7 | Haiku analysis via Batch | $0.55 | $0.12 | same job | none | none. Free |
| 8 | Parser-first analysis (alias/domain match before Haiku) | up to $1.10 | $0.24 | 1 day | improves consistency | none. Free |
| 9 | Retry analysis without regenerating stored answers; duplicate-job lock | $0 in steady state, prevents 2x blowups on failures | same | half a day | protects validity | none. Free, do first |
| 10 | Shared neutral answer bank across brands on canonical prompts | up to 70 percent of generation at 10+ brands per vertical | same | 2 to 3 days plus prompt library | only exact prompt matches; bespoke prompts get ~0 reuse | needs scale |
| 11 | Perplexity: nothing to gain; already cheapest grounded engine | 0 | 0 | | | |

Options 5 to 9 together are about $4.70 on Pro and $1.25 on Standard, all without changing what is measured. They do not rescue Pro at $59. Only options 1, 2 or 3 move Pro into a healthy range, and each changes the product promise (cadence) or the engine fidelity (model or search depth). Present those to the founder as explicit tradeoffs.

Not recommended: routing through an API aggregator (no saving on these tools, and answers may come from a different host), or swapping Claude to Haiku for generation (it is already the second cheapest engine and the swap breaks fidelity for $3).

## 10. Reconciliation with provider billing

Calculated benchmark spend: generation $5.94, analysis $0.63, total $6.57. Of this, Perplexity's $0.49 is provider-reported; the rest is calculated from reported usage. Expected cash after the Gemini allowance: about $5.17 (100 grounding queries fall inside the free 5,000). Provider dashboards lag by hours and the OpenAI, Anthropic and Gemini accounts had 8 unrelated key-check calls earlier today, so exact reconciliation is a next-day task: compare OpenAI usage (expect about 155 gpt-5.4-mini requests incl. retries), Anthropic (90 Sonnet 5 + 360 Haiku), Perplexity ($0.49 + earlier check), Google (90 requests, about 100 grounding queries, $0 expected).

## 11. Remaining unknowns

1. OpenAI batch with web search: unverified, likely unsupported. If supported it would halve ChatGPT tokens.
2. ChatGPT `search_context_size: low` effect on tokens and citations. Cheap to test, biggest untested lever.
3. Gemini grounding allowance scope (project or billing account) and stability of the 46 percent no-search rate.
4. Gemini token prices double on 2027-01-01. Carry both columns.
5. Branded comparison prompts: not benchmarked. If paid plans include them, budget a separate allowance; branded prompts tend to be shorter and search less, but that is an assumption.
6. Rate limits on new accounts: the product's scan runner must handle 429 with backoff; OpenAI tier limits should be checked before the first 20-brand run.
7. Answer-level usability against a tracked brand, retry behaviour and duplicate-job effects can only be measured on the rebuilt product path.
8. Support cost is not defined in the COGS model.

The benchmark measures operating cost. It says nothing about recommendation effectiveness or visibility trends.
