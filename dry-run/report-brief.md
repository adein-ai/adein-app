# Report brief: Dot & Key AI visibility snapshot (client-facing PDF)

## Purpose
A 5-page, 16:9 (1280x720 px per page) infographic PDF that a prospect (Dot & Key's marketing lead) reads in under three minutes. It shows (1) where the brand stands in AI answers today, (2) the fixes that follow from the data, (3) how progress is measured over the next 14 days. Every number and quote must come from the data files listed below. No invented numbers, no estimates presented as measurements.

## Hard rules (from ClerAEO product-truth and voice)
- No claimed customers, results, logos or testimonials. No ranking promises. No unbuilt feature promoted.
- Engines measured in this run: ChatGPT and Claude only. Say exactly that. Never say 4, 5 or 7 engines for the visibility scan.
- The public AI-readiness audit (ai-readiness.json) is a static site check with per-engine readiness estimates; label it as "site readiness", separate from the measured visibility scan.
- Voice: a smart operator explaining something to another operator. Specific, unhurried, plain. No hype, no "landscape", no "unlock", no "game-changing". No emoji anywhere. Sentence case headings. No em dashes (use commas, colons or full stops).
- Separate fact from interpretation: measured numbers are facts; recommendations are interpretations and are worded as "what the data suggests", never as guarantees.
- Single-scan caveat must appear once, plainly: this is a one-day snapshot; the 14-day tracking is what turns it into a trend.
- Wordmark: ClerAEO (one word, capital C, capital AEO). Palette: background #0B1210 to #101917 dark; identity teal #138A7E; signal #21BCA9 for primary accents and bars; mint #A9DED6 for accent text; metric accent #14E3D3 only for data bars; text #E8F0EE; muted #8FA8A2; danger/miss #E06C6C used sparingly for "not mentioned". Fonts: Inter (Google Fonts link allowed) with system fallback; mono for eyebrows.

## Page plan
1. Cover: "Dot & Key in AI answers", date, market India, 20 buyer prompts, engines ChatGPT + Claude, one-line finding (the headline number).
2. Where you stand: visibility score, mention rate per engine (bars), share of voice vs competitors (bars), one cropped dashboard screenshot as proof.
3. What AI actually says: 3 to 4 verbatim excerpts from engine answers (mentions.json), each tagged mentioned / not mentioned, plus the prompts where Dot & Key is absent and competitors are named. Sources AI cited (sources.json) as a small list.
4. What to fix first: 3 to 5 fixes. Sources: opportunities.json (product recommendations) if present; otherwise derive from prompt gaps + sources + ai-readiness.json issues (schema Product/Offer/AggregateRating missing, citability 49, brand signals 46, no H1). Each fix: what, why (data point), effort tag.
5. How we measure it: the 14-day daily tracking loop (daily samples on both engines, score trend, before/after on shipped fixes), what the client receives (daily dashboard, weekly summary), and the honest caveat. Close with a single next step, no pricing.

## Inputs
- data/dashboard.json, mentions.json, sources.json, competitors_analysis.json, competitors.json, opportunities.json, prompts.json, prompts_portfolio.json, brand_profile.json, ai-readiness.json
- screens/*.png (dashboard screenshots, 2x scale)

## Output
- report.html (self-contained; images referenced by relative path; @page size 1280px 720px; each .page is exactly one PDF page; no overflow)
- claims.md: every number/quote in the report mapped to its source file and JSON path, for human verification.
