# Data study plan: Indian D2C AI visibility report (issue #1)

Working title: **"How AI assistants recommend Indian D2C brands: findings from [N] brands and [M] answers"**

## Status of the two data sources (read before promising anything)

| Source | What it is | Status |
|---|---|---|
| **Dry run** (7 brands, 25 prompts, 4 engines, 7 scans Days 0 to 12) | Real answers from ChatGPT, Gemini, Perplexity, Claude | Ends 2026-10-11. Usable after aggregation. Brands are the founder's test accounts; brand permission needed to name any. |
| **"50 skincare brands audited, average GEO score 63, nobody scored an A"** | Website-readiness audit (the /free-scan scorer), not AI answers. | **Resolved 2026-10-05:** the founder confirmed the scorer is capped at 80 by design, so "nobody scored an A" is a property of the scale, not a finding. **Do not publish "nobody scored an A".** The average and the distribution may be published as a readiness snapshot, with the scale explained ("scores run to 80; the last 20 points need a live AI answer scan"). Raw data file still to locate. |

## Research questions
1. How often are Indian D2C brands named when buyers ask category questions without naming a brand?
2. How much do answers vary between identical scans?
3. Which source types do engines cite for Indian product questions?
4. Do engines differ (ChatGPT vs Gemini vs Perplexity vs Claude)?
5. Website readiness (from the audit): crawler access, structured data, llms.txt adoption. Kept as a separate section,
   never blended with answer data.

## Required data
- Per answer: engine, prompt, prompt type, market, scan day, collection method, raw answer, brands named, position,
  citations (from `dry-run/brands/*/day-NN/data` and `series.json`; filter `length(answer_text) > 100`, synthetic
  fixtures excluded).
- Per audit site: domain, platform, scores per dimension, scorer version, date.

## Methodology (to publish)
- Prompts written as a buyer would ask, brand never named; prompt mix stated (at least 13 Discovery, at most 6
  Branded, at most 6 Comparison per 25).
- Market India, language stated. Engines and collection method per engine stated.
- Seven scans over 12 days; report medians and ranges, not single-scan numbers.
- Stage 1 collection is brand-blind; analysis stage matches brands afterwards.
- Every number in the report maps to a file and JSON path in `claims.md` (same rule as the dry-run report brief).

## Anonymisation
- Default: no brand named. Use category + descriptor ("a mid-sized skincare brand").
- Name a brand only with written permission, recorded in the vault.
- Competitor names that appear inside AI answers: report aggregate counts only, or quote verbatim excerpts with
  the brand masked, unless legal review says otherwise.
- No screenshots that show account emails or brand dashboards without permission.

## Limitations (publish all)
- Small sample (7 brands); not representative of all Indian D2C.
- Answers vary by user, location and time; our scans are logged-out samples.
- 12 days is short; no seasonality.
- Collection method differences (API vs collector) can change answers.
- Website audit scores are a heuristic, capped, and measure readiness, not visibility.

## Charts (5)
1. Mention rate by engine (median with range across 7 scans)
2. Answer stability: share of brand mentions that repeat between identical scans
3. Source types cited (marketplace, review, listicle, brand site, news, forum)
4. Brands named per answer (distribution)
5. Website readiness: crawler access and structured data adoption (audit section only)

## PR angles (each must be supported by the final data)
- "Ask ChatGPT twice, get different brands": volatility angle.
- "Where AI assistants get their Indian product advice": source-type angle (marketplaces vs brand sites).
- "Four assistants, four answers": engine-difference angle.
- Founder-quote angle for Inc42 / YourStory: what D2C founders should check this week.

## Timeline
Oct 12 aggregate, Oct 13 draft, Oct 14 founder review, publish on approval, pitch the same week.
