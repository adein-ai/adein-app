# Dot & Key vs Minimalist — API and hybrid comparison

Updated 2026-09-07T19:16:15.840Z. India/en, same six neutral skincare prompts plus one brand-specific prompt. All four engines enabled.

API baseline: ChatGPT, Gemini, Perplexity and Claude APIs. Hybrid: ChatGPT/Gemini Bright Data, Perplexity API, Claude Batch. Each hybrid round uses all seven prompts, not the scheduler's daily rolling slice.

## API only

| Brand | Score /100 | Mentions / analysed answers | Analysed / expected neutral answers | Estimated vendor cost | Separate fallback answers |
|---|---:|---:|---:|---:|---:|
| Dot & Key | 23.5 | 4/24 | 24/24 | $0.8559 | 0 |
| Minimalist | 52.5 | 12/24 | 24/24 | $0.7121 | 0 |

## Hybrid round 1

| Brand | Score /100 | Mentions / analysed answers | Analysed / expected neutral answers | Estimated vendor cost | Separate fallback answers |
|---|---:|---:|---:|---:|---:|
| Dot & Key | 44.5 | 9/23 | 23/24 | $0.3221 | 0 |
| Minimalist | 64 | 16/24 | 24/24 | $0.3354 | 0 |

## Hybrid round 2

| Brand | Score /100 | Mentions / analysed answers | Analysed / expected neutral answers | Estimated vendor cost | Separate fallback answers |
|---|---:|---:|---:|---:|---:|
| Dot & Key | 35.2 | 6/24 | 24/24 | $0.3363 | 0 |
| Minimalist | 52.6 | 10/24 | 24/24 | $0.3042 | 0 |

## Hybrid combined

| Brand | Score /100 | Mentions / analysed answers | Analysed / expected neutral answers | Estimated vendor cost | Separate fallback answers |
|---|---:|---:|---:|---:|---:|
| Dot & Key | 42 | 15/47 | 47/48 | $0.6584 | 0 |
| Minimalist | 58.2 | 26/48 | 48/48 | $0.6396 | 0 |

## Dot & Key: engine detail

| Mode | Engine | Score /100 | Mentions / analysed | Analysed / expected |
|---|---|---:|---:|---:|
| API only | chatgpt | 44.2 | 2/6 | 6/6 |
| API only | gemini | 39.5 | 2/6 | 6/6 |
| API only | perplexity | 0 | 0/6 | 6/6 |
| API only | claude | 0 | 0/6 | 6/6 |
| Hybrid round 1 | chatgpt | 36 | 1/5 | 5/6 |
| Hybrid round 1 | gemini | 52 | 3/6 | 6/6 |
| Hybrid round 1 | perplexity | 32.1 | 1/6 | 6/6 |
| Hybrid round 1 | claude | 56.8 | 4/6 | 6/6 |
| Hybrid round 2 | chatgpt | 34.3 | 1/6 | 6/6 |
| Hybrid round 2 | gemini | 62.1 | 4/6 | 6/6 |
| Hybrid round 2 | perplexity | 33.3 | 1/6 | 6/6 |
| Hybrid round 2 | claude | 0 | 0/6 | 6/6 |
| Hybrid combined | chatgpt | 35.1 | 2/11 | 11/12 |
| Hybrid combined | gemini | 57.2 | 7/12 | 12/12 |
| Hybrid combined | perplexity | 32.7 | 2/12 | 12/12 |
| Hybrid combined | claude | 40.1 | 4/12 | 12/12 |

## Minimalist: engine detail

| Mode | Engine | Score /100 | Mentions / analysed | Analysed / expected |
|---|---|---:|---:|---:|
| API only | chatgpt | 47.2 | 2/6 | 6/6 |
| API only | gemini | 77.8 | 6/6 | 6/6 |
| API only | perplexity | 50.6 | 3/6 | 6/6 |
| API only | claude | 33.3 | 1/6 | 6/6 |
| Hybrid round 1 | chatgpt | 74.2 | 5/6 | 6/6 |
| Hybrid round 1 | gemini | 84.6 | 6/6 | 6/6 |
| Hybrid round 1 | perplexity | 40.9 | 2/6 | 6/6 |
| Hybrid round 1 | claude | 49.1 | 3/6 | 6/6 |
| Hybrid round 2 | chatgpt | 67.7 | 4/6 | 6/6 |
| Hybrid round 2 | gemini | 59.2 | 2/6 | 6/6 |
| Hybrid round 2 | perplexity | 41.4 | 2/6 | 6/6 |
| Hybrid round 2 | claude | 39.7 | 2/6 | 6/6 |
| Hybrid combined | chatgpt | 70.8 | 9/12 | 12/12 |
| Hybrid combined | gemini | 69.9 | 8/12 | 12/12 |
| Hybrid combined | perplexity | 41.1 | 4/12 | 12/12 |
| Hybrid combined | claude | 44.5 | 5/12 | 12/12 |

## Interpretation and limits

Scores use the unchanged 50% mention-frequency, 30% reciprocal-position-quality, 20% engine-coverage formula. The combined hybrid score is recomputed from pooled answers, not an average of the two displayed scores. Brand-specific answers and API fallbacks are excluded from the neutral main score; fallback charges remain in costs. Incomplete coverage must not be read as complete brand measurement.

Different API and consumer interfaces can use different models and search behaviour; country metadata does not make them identical. Two rounds are a small diagnostic comparison, not market-wide certainty. Scores from the earlier dashboard are not substituted here. Usage-ledger costs are estimates, not reconciled invoices or monthly COGS. Combined cost repeats the two round costs: do not add it again.

Detailed run states and errors: COMPARISON.json.
