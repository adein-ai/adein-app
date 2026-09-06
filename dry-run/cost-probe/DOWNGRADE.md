# Downgrade test: ChatGPT and Claude, 2026-09-06

Same 30 prompts, three fresh repetitions per configuration, same Haiku analysis. Baseline = today's full benchmark. Spend for this test about $6.50 across 450 extra answers and their analyses. Data: `2026-09-06-chatgpt-low/`, `2026-09-06-chatgpt-54mini-noreasoning/`, `2026-09-06-chatgpt-41mini/`, `2026-09-06-claude-haiku/`, summary in `downgrade-comparison.json`. The folder `2026-09-06-claude-sonnet5-dup-INVALID` is a wasted duplicate Sonnet run caused by an override bug; excluded.

## Numbers

Recall = share of the baseline's brands (union over its 3 reps) that the variant also named. Floor = the baseline's own agreement with itself between repetitions (brand Jaccard), so anything near the floor is indistinguishable from run-to-run noise.

| Configuration | Cost per answer incl. analysis | Searched | Queries | Citations | Brands per answer | Recall of baseline brands | Top brand agrees | Rep-to-rep consistency | Pro / month | Standard / month |
|---|---|---|---|---|---|---|---|---|---|---|
| gpt-5.4-mini, search medium, reasoning low (baseline) | $0.0364 | 88% | 2.1 | 5.1 | 3.2 | n/a | n/a | 0.54 | $21.84 | $4.75 |
| gpt-5.4-mini, search low | $0.0363 | 88% | 2.1 | 4.9 | 3.1 | 62% | 72% | 0.50 | $21.78 | $4.74 |
| gpt-5.4-mini, no reasoning parameter | $0.0160 | 66% | 0.7 | 2.8 | 3.4 | 57% | 35% | 0.50 | $9.60 | $2.09 |
| gpt-4.1-mini, search medium | $0.0106 reported, ~$0.013 billed | 60% | 0.6 | 5.5 | 4.3 | 48% | 33% | 0.77 | $6.36 to $7.80 | $1.38 to $1.70 |
| claude-sonnet-5, model-only (baseline) | $0.0084 | n/a | 0 | 0 | 6.3 | n/a | n/a | 0.59 | $5.04 | $1.10 |
| claude-haiku-4-5, model-only | $0.0031 | n/a | 0 | 0 | 5.1 | 46% | 50% | 0.58 | $1.86 | $0.40 |

gpt-4.1-mini billing note: OpenAI bills its search content as a fixed 8,000 input tokens per search call, more than the usage field reports, so the billed cost is nearer $0.013.

## What the reviewers found in the answers

ChatGPT (12 prompts read side by side, rep 1):

- Search low is a no-op for this model. Identical tokens, cost and behaviour to the baseline.
- Dropping the reasoning parameter halves cost by halving search: one query instead of two, search skipped on a third of answers. When it skips search the answer is a memory list with no prices and no citations. Top pick agreed with the baseline on only 35 percent of prompts. On the AI-visibility-tools prompt it collapsed ten vendors to Semrush and Otterly.
- gpt-4.1-mini is stale and citation-polluted. Every dated query said 2024, it recommended an M3 MacBook as a 2026 pick, sold a wired office headset as ANC headphones, and cited Vietnamese, Bulgarian and Pakistani storefronts. Question-fit score 13 of 24 against the baseline's 21. A customer would not recognise it as ChatGPT.
- Shared weakness across all configurations: three prompts without an explicit India cue (face wash, credit card, car insurance) were answered for the US market. The harness sends no market in the system prompt. The redesign spec requires market and language in the generation request. Fix before the 20-brand run.

Claude (12 prompts read side by side, rep 1):

- Haiku is not a like-for-like substitute. On the India skincare prompts its overlap with Sonnet was 2 of 12 and 3 of 13 brands; the top pick flipped from Minimalist to Neutrogena and Cetaphil; Indian derm brands (Re'equil, Dr. Sheth's, La Shield, Suncros, Fixderma) vanished.
- Higher error rate: a smartwatch listed as headphones at four times its price, a non-existent credit card, a made-up derm brand, general insurers listed as term-life providers, Tally.ERP 9 described as cloud software.
- Software prompts held up: same core set, one or two swaps, same top pick.
- Sonnet had its own howler (QuickBooks India, which left India in 2023), so the baseline is not error-free either.

## Verdict

1. **Keep gpt-5.4-mini with reasoning low for ChatGPT.** Both cheaper ChatGPT settings change what is measured, not just what it costs. The saving on Pro is $12 to $15 a month per brand; the price is a 35 percent top-pick agreement and a third fewer searches. Present it as a product tradeoff if the founder wants it, never as an equivalent.
2. **Keep Sonnet 5 for Claude.** Haiku saves $3.18 on Pro and $0.69 on Standard, and it shifts skincare results toward global mega-brands with more hallucinated entrants. If ever used, label it a different engine reading.
3. **The noise floor is the bigger finding.** The baseline agrees with itself only 54 percent between repetitions on brand sets. That is the natural variance of grounded answers and it is why the cadence argument in the handoff holds: a score needs several samples per prompt per window, and a single answer is not a measurement.
4. **Two harness fixes before any product use:** send market and language in the generation request, and force a per-row grounded flag from actual search use.

Net effect on the pricing question: model downgrades do not rescue Pro at $59 without changing the measurement. The remaining levers are Pro cadence, a browser-collection pilot for ChatGPT, and the free batch and analysis savings already listed in the main report.
