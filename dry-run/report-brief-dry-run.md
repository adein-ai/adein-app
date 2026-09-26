# Report brief: seven-brand dry run (one report per brand, after Day 12)

Supersedes `report-brief.md` (the 2026-09-04 Dot & Key snapshot) for the dry run.

## Purpose
A 2 to 3 page PDF per brand showing how the brand appeared in AI answers across seven scans over
twelve days (Days 0, 2, 4, 6, 8, 10, 12). It presents the data. It does not tell the reader what to
conclude, and makes no promises.

## Hard rules
- Engines measured: ChatGPT, Gemini, Perplexity, Claude. Say exactly that.
- Every number comes from `series.json`, the day folders' `data/*.json`, or stored scan data. Any
  missing day is shown as missing, never interpolated.
- `claims.md` maps every number and quote to its file and JSON path.
- Voice: plain, specific, no hype, sentence case, no em dashes, no emoji. ClerAEO palette and
  wordmark as in the brand skill.

## Pages
1. Where the brand stands: the headline measure on Day 12, the seven-scan trend, per-engine lines.
2. What the engines said: verbatim excerpts (mentioned and not mentioned), competitors named most,
   sources cited most, with the day each came from.
3. (Optional) Method: prompts, engines, market, scan days, and what a single scan can and cannot show.

## Inputs
- `dry-run/brands/<brand>/day-NN/{data,screens}` from the capture job
- `dry-run/brands/<brand>/series.json` from `node dry-run/tools/aggregate-brand.mjs <brand-folder>`

## Output
- `report.html` (1280x720 pages), `report.pdf` via `dry-run/tools/build-pdf.mjs`, `claims.md`
