# Gemini and Perplexity: API vs Bright Data vs Oxylabs (2026-09-26)

20 Dot & Key prompts, market IN; 10 do not name Dot & Key. API: 1 run. Collectors: up to 4 runs, 5-minute cap. Total spent: $0.9196.

## Delivery

| Path | Runs | Delivered | Per run (delivered/20, timeouts) |
|---|---:|---:|---|
| Gemini · API | 1 | 20/20 (100%) | r1: 20 |
| Gemini · Bright Data | 4 | 80/80 (100%) | r1: 20; r2: 20; r3: 20; r4: 20 |
| Gemini · Oxylabs | 4 | 61/80 (76.3%) | r1: 1; r2: 20; r3: 20; r4: 20 |
| Perplexity · API | 1 | 20/20 (100%) | r1: 20 |
| Perplexity · Bright Data | 3 | 0/60 (0%) | r1: 0, 20 t/o; r2: 0, 20 t/o; r3: 0, 20 t/o |
| Perplexity · Oxylabs | 4 | 21/80 (26.3%) | r1: 5, 10 t/o; r2: 6, 2 t/o; r3: 6; r4: 4 |

## Pricing

| Path | Per answer | Per 1K | Standard month, this engine (per brand) |
|---|---:|---:|---:|
| Gemini · API | $0.02881 | $28.81 | $3.96 |
| Gemini · Bright Data | $0.0015 | $1.5 | $0.39 |
| Gemini · Oxylabs | $0.00135 | $1.35 | $0.37 |
| Perplexity · API | $0.0055 | $5.5 | $0.92 |
| Perplexity · Bright Data | $n/a | $n/a | $n/a |
| Perplexity · Oxylabs | $0.00148 | $1.48 | $0.39 |

## Time (seconds)

| Path | Basis | Numbers |
|---|---|---|
| Gemini · API | per answer | mean: 9.8; p50: 10.5; p90: 11.7; max: 12 |
| Gemini · Bright Data | whole batch per run | per_run: 82.015, 122.469, 220.583, 145.069 |
| Gemini · Oxylabs | per job from its submit; last = whole batch | p50: 51.8; p90: 118.2; max: 176.6; last_answer_per_run: 63.9, 108.2, 148.2, 179.3 |
| Perplexity · API | per answer | mean: 5.3; p50: 4.5; p90: 6.7; max: 18.2 |
| Perplexity · Bright Data | whole batch per run | per_run: timeout(540), timeout(309.855), timeout(306.924) |
| Perplexity · Oxylabs | per job from its submit; last = whole batch | p50: 144.8; p90: 207.6; max: 287.2; last_answer_per_run: 210.9, 165.2, 293.6, 186.1 |

## Accuracy proxies (all delivered answers)

| Path | On-question | India-localised | D&K all | D&K unprompted | Brands named | Chars | With citations |
|---|---:|---:|---:|---:|---:|---:|---:|
| Gemini · API | 100% (n=15) | 50% | 50% | 0% (n=10) | 4.3 | 3340 | 85% |
| Gemini · Bright Data | 98.3% (n=60) | 88.8% | 70% | 40% (n=40) | 3.4 | 2944 | 88.8% |
| Gemini · Oxylabs | 100% (n=45) | 65.6% | 72.1% | 45.2% (n=31) | 3.3 | 2504 | 83.6% |
| Perplexity · API | 93.3% (n=15) | 40% | 65% | 40% (n=10) | 3 | 1805 | 100% |
| Perplexity · Bright Data | n/a% (n=0) | n/a% | n/a% | n/a% (n=0) | n/a | n/a | n/a% |
| Perplexity · Oxylabs | 86.7% (n=15) | 33.3% | 38.1% | 7.1% (n=14) | 2.7 | 1348 | 100% |

## Repeatability (same path, same prompt, across runs)

| Path | Prompts | Same D&K verdict every run | Brand-set overlap | Cited-domain overlap |
|---|---:|---:|---:|---:|
| Gemini · Bright Data | 20 | 65% | 63.7% | 24% |
| Gemini · Oxylabs | 20 | 60% | 63.8% | 20.8% |
| Perplexity · Oxylabs | 7 | 100% | 80.2% | 42.8% |

## Agreement between paths

| Engine | Pair | Answer pairs | Same D&K verdict | Brand-set overlap | Cited-domain overlap |
|---|---|---:|---:|---:|---:|
| Gemini | API vs Bright Data | 80 | 80% | 51.9% | 1.3% |
| Gemini | API vs Oxylabs | 61 | 77% | 51.7% | 1.6% |
| Gemini | Bright Data vs Oxylabs | 61 | 78.7% | 64.7% | 19.3% |
| Perplexity | API vs Oxylabs | 21 | 66.7% | 58.5% | 19.7% |

## Standard plan (30 prompts, weekly, ChatGPT via Oxylabs)

| Gemini via | Perplexity via | Month per brand | 80% margin | 90% margin | Margin at $29 | Delivery G / P |
|---|---|---:|---:|---:|---:|---|
| API | API | $5.27 | $32.6 | $78.51 | 77.9% | 100% / 100% |
| API | Oxylabs | $4.74 | $29.5 | $71.04 | 79.7% | 100% / 26.3% |
| Bright Data | API | $1.7 | $11.72 | $28.22 | 90.2% | 100% / 100% |
| Bright Data | Oxylabs | $1.17 | $8.62 | $20.76 | 92% | 100% / 26.3% |
| Oxylabs | API | $1.68 | $11.6 | $27.94 | 90.3% | 76.3% / 100% |
| Oxylabs | Oxylabs | $1.15 | $8.5 | $20.48 | 92.1% | 76.3% / 26.3% |
