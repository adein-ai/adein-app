# Measurement Records — 2026-09-08/09

Raw numbers from every measured run, kept verbatim as a record. Prose interpretation lives in
[[Change History]] and [[Cost Economics]]; this note is the data itself.

Source JSON: `dry-run/scoring-v3-validation/*.json` in the repo. Brand: Minimalist, market IN,
unbranded discovery prompts, local Supabase, real vendor calls.

## Final dry run (2026-09-09) — 30 prompts

`DRYRUN.json`

### R1-3engines — 3 engines · 2.46 min · $1.0639

visibility 80.68% · prominence 47.54 · 71/88 answers · positionUnavailable 0

| engine | path | seconds | delivered | mention % | citations | shopping | cost |
|---|---|---:|---:|---:|---:|---:|---:|
| chatgpt | oxylabs | 147.6 | 30/30 | 76.67 | 352 | 130 | $0.045 |
| gemini | api | 49.8 | 30/30 | 93.33 | 170 | 0 | $0.6336 |
| perplexity | api | 63.7 | 28/30 | 71.43 | 541 | 0 | $0.1514 |

### R2-4engines — 4 engines · 2.42 min · $2.2101

visibility 71.43% · prominence 60.67 · 80/112 answers · positionUnavailable 0

| engine | path | seconds | delivered | mention % | citations | shopping | cost |
|---|---|---:|---:|---:|---:|---:|---:|
| chatgpt | oxylabs | 145.3 | 30/30 | 60 | 364 | 136 | $0.045 |
| claude | api | 63.8 | 23/30 | 73.91 | 133 | 0 | $1.2035 |
| gemini | api | 47.3 | 30/30 | 80 | 170 | 0 | $0.6741 |
| perplexity | api | 55.8 | 29/30 | 72.41 | 562 | 0 | $0.1576 |

## Vendor A/B (2026-09-09) — 40 prompts, 4 engines

`FINAL-AB.json`

| round | minutes | visibility % | prominence | answers |
|---|---:|---:|---:|---:|
| A-oxylabs | 3.24 | 76.1 | 39.68 | 121/159 |
| B-all-api | 3.35 | 62.82 | 32.49 | 98/156 |

| round | engine | path | seconds | mention % |
|---|---|---|---:|---:|
| A-oxylabs | chatgpt | browser_collector | 194.5 | 75 |
| A-oxylabs | claude | api | 100.8 | 70 |
| A-oxylabs | gemini | api | 60.7 | 92.5 |
| A-oxylabs | perplexity | api | 82.2 | 65 |
| B-all-api | chatgpt | api | 201 | 32.5 |
| B-all-api | claude | api | 100.1 | 65 |
| B-all-api | gemini | api | 64 | 90 |
| B-all-api | perplexity | api | 76.9 | 57.5 |

Shopping products, queried from stored rows (the read model omits the field):
ChatGPT/Oxylabs 180, ChatGPT/API 0, Claude 0, Gemini 0, Perplexity 0.
Citations: ChatGPT/Oxylabs 483, ChatGPT/API 265, Perplexity 750/718, Gemini 255/232, Claude 226/229.

## Concurrency sweep (2026-09-09) — 40 prompts

`CAP-SWEEP.json`

| engine | concurrency | seconds | delivered | rate-limited | sec/answer | cost |
|---|---:|---:|---:|---:|---:|---:|
| chatgpt | 4 | 175.2 | 40/40 | 0 | 4.38 | $1.8944 |
| perplexity | 4 | 84.2 | 39/40 | 1 | 2.16 | $0.3061 |
| chatgpt | 10 | 150.6 | 23/40 | 17 | 6.55 | $0.961 |
| perplexity | 10 | 36 | 17/40 | 23 | 2.12 | $0.1358 |
| chatgpt | 40 | 99.9 | 4/40 | 36 | 24.98 | $0.1598 |
| perplexity | 40 | 17.9 | 6/40 | 34 | 2.98 | $0.0466 |

## Vendor latency benchmark (2026-09-08) — ChatGPT only

`VENDOR-BENCH.json` and `OXYLABS-BENCH.json`

| vendor | prompts | seconds | delivered |
|---|---:|---:|---:|
| brightdata | 30 | 344.2 | 30/30 |
| cloro | 30 | 25.1 | 1/30 |
| brightdata | 60 | 313.4 | 60/60 |
| cloro | 60 | 8.6 | 0/60 |
| oxylabs | 30 | 55 | 30/30 |
| oxylabs | 60 | 135.3 | 60/60 |

Bright Data sharding test (`SHARD-TEST.json`): 4 jobs x 10 prompts concurrently took 254.6s
against 189s for one job of 40. Sharding is slower; the floor is the vendor queue.

## Hybrid scheduled rounds (2026-09-08) — 40 prompts, 3 engines, Bright Data

`REPORT.json`

| round | minutes | visibility % | prominence | answers | cost |
|---|---:|---:|---:|---:|---:|
| 1 | 8 | 86.67 | 52.21 | 104/120 | $0.6425 |
| 2 | 8.96 | 86.67 | 52.4 | 104/120 | $0.6361 |
| 3 | 7.89 | 84.17 | 53.94 | 101/120 | $0.6372 |

Visibility spread across three identical rounds: 2.50 points. Total $1.9158 over 360 answers.

## Vendor rate limits, read from response headers (2026-09-09)

| vendor | header | value |
|---|---|---|
| OpenAI | x-ratelimit-limit-requests | 500 |
| OpenAI | x-ratelimit-limit-tokens | 200,000 |
| Perplexity | x-ratelimit-limit | 1 |
| Anthropic | anthropic-ratelimit-requests-limit | 10,000 |
| Anthropic | anthropic-ratelimit-tokens-limit | 12,000,000 |
| Gemini | none exposed | n/a |

Perplexity burst test: 8 concurrent requests returned 1x 200 and 7x 429.
Oxylabs source support: chatgpt and perplexity accepted; copilot, microsoft_copilot,
bing_copilot and google_ai_overview all returned 400 Unsupported source.
