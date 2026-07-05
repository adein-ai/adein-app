# Visibility V2 Engineering Contract

Locked behavior for ClerAEO visibility scoring. All dashboard surfaces derive from one aggregator.

## Formula

```
visibility = (mention_rate × 0.50) + (position_quality × 0.30) + (llm_coverage × 0.20)
```

All components are 0–100 before weighting. Final score rounded to 1 decimal.

## Components

### Mention rate
`(responses_with_brand / eligible_responses) × 100`

Eligible responses exclude indeterminate and failed samples.

### Position quality
`mean(100 / position)` for each mention with a valid position (harmonic decay).

### LLM coverage
`(distinct_llms_with_at_least_one_mention / tracked_llm_count) × 100`

Tracked LLM set is configured, not incidental runtime availability.

## Denominator rules

- Include: valid LLM responses with parseable output
- Exclude: failed API calls, indeterminate responses (< 50 chars or known phrases)
- Multiple mentions in one response: best (lowest) position, count once
- Tied positions (`X, Y, Z`): average position

## Confidence display

| Tier | Condition | Display |
|------|-----------|---------|
| low | < 3 days of sample data | "Collecting baseline..." (no score) |
| medium | 3–6 days | score with ±6% |
| high | ≥ 7 days | score with ±3% |

## Delta display

Show numeric week-over-week change only when `|change| >= 5%`. Otherwise show flat/neutral.

## Dashboard views (same formula, different filters)

| View | Filter |
|------|--------|
| AI Visibility Score | all prompts × all LLMs |
| Industry Ranking | per brand entity |
| LLM Matrix | one LLM column at a time |
| Topic Visibility | prompts tagged with topic |

## Edge cases (V1)

| Scenario | Handling |
|----------|----------|
| Brand mentioned negatively | counts as mention |
| Brand variations | alias list, case-insensitive |
| URL-only citation | tracked separately, not a mention |
| New prompt warm-up | 3 samples days 1–2, then 2/day |
| New competitor | "Collecting data..." for 3 days |
| LLM matrix | hidden until ≥ 5 days of data |

## Out of scope (V1.5+)

- Sentiment in visibility score
- Query volume weighting (DataForSEO)
- Fuzzy typo matching beyond alias list
- Per-LLM position normalization

## Score versioning

- `v1_legacy`: pre-cutoff additive 40/30/30/10 model
- `v2_visibility`: this contract

Legacy and v2 trends must never be mixed without explicit version markers.
