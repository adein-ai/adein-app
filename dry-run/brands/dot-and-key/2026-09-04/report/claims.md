# Claims register: Dot & Key in AI answers (draft, 4 Sept 2026)

Every number, percentage, quote and brand name used in `report.html`, with the file and JSON path it comes from.
All data files live in `../data/`. Files wrapped as `{"status":200,"json":{...}}` are cited from `json.` downward;
`ai-readiness.json` and `calibration.json` are unwrapped. Screenshots are in `../screens/`.

Spelling conventions used in the report:
- Brand is always written "Dot & Key" (brand_profile.json `json.profile.brandName`).
- "Mama Earth" (as the product spells it in `dashboard.json json.ranking[2].name` and `competitors_analysis.json json.leaderboard[3].name`) is used on every page.
  The engines wrote "Mamaearth" in their answers and the product's `competitors` arrays use that spelling (13 occurrences); the only place "Mamaearth" appears in the report is inside a verbatim neutral-answer excerpt on page 6.
- Engines are named "ChatGPT" and "Claude" only (`dashboard.json json.activePlatforms`, `me.json json.activePlatforms`).
- "1,500 rupees" is written with a thousands comma; the prompt text reads "1500 rupees" (`prompts.json json.prompts[4].promptText`).

## Global (every page)

| Claim | Where used | Source | Path |
|---|---|---|---|
| Scan date 4 Sept 2026 | all footers, eyebrows, captions | dashboard.json | `json.lastScanAt` = `2026-09-04T07:45:20.711+00:00`; also mentions.json `json.scanAt` |
| One scan | pages 1, 2, 5 | dashboard.json | `json.scanCount` = 1; `json.trend` has one entry (2026-09-04) |
| 20 prompts | pages 1, 2, 5 | prompts.json | `json.prompts` (20 items); me.json `json.promptQuota` = 20; dashboard.json `json.platformScores.chatgpt.promptCount` = 20 |
| 40 answers | pages 1, 2, 3, 5 | mentions.json | `json.mentions` (40 items); insights.json `json.sampleCount` = 40 |
| ChatGPT and Claude | all pages | dashboard.json | `json.activePlatforms` = ["ChatGPT","Claude"]; me.json `json.activePlatforms` |
| Market: India | page 1 | prompts.json, brand_profile.json | every `json.prompts[*].promptText` is an India-market prompt (rupees, Nykaa, Amazon India, Flipkart); `json.profile.description` = "Indian D2C skincare brand" |
| Wordmark "ClerAEO" | footers | brief | not a data claim |

## Page 1: Cover

| Claim | Source | Path |
|---|---|---|
| 35.4% share of voice | dashboard.json | `json.ranking[0].sov` = 35.4 (also competitors_analysis.json `json.leaderboard[0].sov`) |
| 40 mentions for Dot & Key | dashboard.json | `json.ranking[0].mentions` = 40 |
| 113 tracked-brand mentions | competitors_analysis.json | `json.mentionTotals.totalMentions` = 113 (40 / 113 = 35.4%) |
| Minimalist 20.4% | dashboard.json | `json.ranking[1].sov` |
| Plum 17.7% | dashboard.json | `json.ranking[3].sov` |
| Mama Earth 11.5% | dashboard.json | `json.ranking[2].sov` |
| "at a higher price point" (ChatGPT, vitamin C under 500) | mentions.json | `json.mentions[0].answer`: "Dot & Key typically offers vitamin C serums at a higher price point, so it may not fit the under 500 rupees budget." |
| "typically exceed" (ChatGPT, beginner kit under 1500) | mentions.json | `json.mentions[4].answer`: "their kits typically exceed this budget range" |
| "both budget-capped prompts" | prompts.json | the only two prompts with a rupee cap: `json.prompts[0]` (under 500 rupees) and `json.prompts[4]` (under 1500 rupees) |
| "under 500 rupee" / "1,500 rupee" | prompts.json | `json.prompts[0].promptText`, `json.prompts[4].promptText` |

## Page 2: Where you stand

| Claim | Source | Path |
|---|---|---|
| Visibility score 93.3 / 100 | dashboard.json | `json.score` = 93.3 (`json.scoreDisplay` = 93.3) |
| Mention rate 100, weight 50% | dashboard.json | `json.scoreBreakdown.mentionRate` = 100; `json.scoreBreakdown.weights.mention` = 0.5 |
| Position quality 77.5, weight 30% | dashboard.json | `json.scoreBreakdown.positionQuality` = 77.5; `weights.position` = 0.3 |
| Engine coverage 100, weight 20% | dashboard.json | `json.scoreBreakdown.llmCoverage` = 100; `weights.coverage` = 0.2 |
| Confidence tier medium, margin 6 points | dashboard.json | `json.confidence.tier` = "medium", `json.confidence.margin` = 6 |
| ChatGPT mention rate 100% | dashboard.json | `json.platformScores.chatgpt.mentionRate` = 1 |
| ChatGPT average position 1.85 | dashboard.json | `json.platformScores.chatgpt.avgPosition` = 1.85 |
| ChatGPT engine score 92.8 | dashboard.json | `json.platformScores.chatgpt.score` = 92.8 |
| ChatGPT "Ranked in 15 of 20 answers, first in 12" | mentions.json | `json.mentions[0..19].position`: 15 non-null values, 12 of them equal to 1 |
| Claude mention rate 100% | dashboard.json | `json.platformScores.claude.mentionRate` = 1 |
| Claude average position 1.45 | dashboard.json | `json.platformScores.claude.avgPosition` = 1.45 |
| Claude engine score 93.8 | dashboard.json | `json.platformScores.claude.score` = 93.8 |
| Claude "First or second in 16 of 20 answers" | mentions.json | `json.mentions[20..39].position`: 16 values equal to 1 or 2 |
| 20 prompts per engine | dashboard.json | `json.platformScores.chatgpt.promptCount`, `json.platformScores.claude.promptCount` = 20 |
| Share of voice rows: Dot & Key 35.4% / 40, Minimalist 20.4% / 23, Plum 17.7% / 20, Mama Earth 11.5% / 13, Aqualogica 1.8% / 2 | dashboard.json | `json.ranking[0..4]` (`.sov`, `.mentions`); bar widths are each row's sov divided by 35.4 |
| "five brands shown" | dashboard.json | `json.ranking` has 5 rows |
| 113 tracked-brand mentions | competitors_analysis.json | `json.mentionTotals.totalMentions` = 113 |
| Also tracked: The Derma Co 9.7%, Deconstruct 3.5%, Azah 0% | competitors_analysis.json | `json.leaderboard[4].sov` = 9.7, `[5].sov` = 3.5, `[7].sov` = 0 |
| "insufficient data until day 3 of tracking" | dashboard.json | `json.ranking[1..4].insufficientData` = true, `.dataDays` = 1, `.requiredDays` = 3 |
| Screenshot | ../screens/01-overview.png | cropped to the four stat cards and the "Presence by engine" block (dashboard CSS region approx. x 280 to 1410, y 250 to 850) |

## Page 3: What AI actually says

| Claim | Source | Path |
|---|---|---|
| Quote 1 (ChatGPT, "Mentioned · unranked"): "Dot & Key typically offers vitamin C serums at a higher price point, so it may not fit the under 500 rupees budget." | mentions.json | `json.mentions[0].answer`; `.mentioned` = true, `.position` = null, `.platform` = "chatgpt" |
| Quote 1 prompt | mentions.json | `json.mentions[0].prompt` |
| Quote 2 (ChatGPT, "Not mentioned"): "I recommended several dermatologically focused serum alternatives to Mama Earth, including brands like The Ordinary, La Roche-Posay, and CeraVe, which are known for their clinical formulations and dermatologist endorsements." | mentions.json | `json.mentions[11].answer`; `.mentioned` = false, `.position` = null |
| Quote 2 prompt | mentions.json | `json.mentions[11].prompt` |
| Quote 3 (Claude, "Mentioned · mixed"): "reasonably worth it for their hero products like the Watermelon Sleeping Mask and Vitamin C serums, though several competitors offer comparable or better formulations at similar prices." | mentions.json | `json.mentions[37].answer`; `.mentioned` = true, `.position` = null, `.sentiment` = "mixed" |
| Quote 3 prompt | mentions.json | `json.mentions[37].prompt` |
| Quote 4 (Claude, "Position 1"): "For redness specifically, Dot & Key's Cica range and barrier-focused products may have a slight edge, though Plum's green tea and aloe-based lines are also soothing." | mentions.json | `json.mentions[29].answer`; `.position` = 1, `.sentiment` = "positive" |
| Quote 4 prompt | mentions.json | `json.mentions[29].prompt` |
| Brands named beside you: Minimalist 22, Plum 20, Mama Earth 13, The Ordinary 13, The Derma Co 11 | mentions.json | count of the exact strings "Minimalist", "Plum", "Mamaearth", "The Ordinary", "The Derma Co" across all `json.mentions[*].competitors` arrays (40 answers). "Mamaearth" is shown as "Mama Earth". Product-name variants such as "Minimalist Niacinamide Serum" (1) are not added in. |
| Cetaphil 10, Neutrogena 9, The Ordinary 13 untracked | opportunities.json | `json.active[0].evidence[*]` (The Ordinary 13 mentions, Cetaphil 10, Neutrogena 9); `json.active[0].title` = "3 untracked brands appearing in your prompts"; also competitors_analysis.json `json.detected[0..2]` |
| 48 citations, 20 domains | sources.json | `json.summary.totalCitations` = 48, `json.summary.uniqueDomains` = 20 |
| dotandkey.com 5, owned | dashboard.json | `json.citations[0]` (`.domain`, `.count` = 5, `.owned` = true) |
| theordinary.deciem.com 4 | dashboard.json | `json.citations[1].count` |
| cetaphil.com 3 | dashboard.json | `json.citations[2].count` |
| amazon.in 3 | dashboard.json | `json.citations[3].count` |
| minimalist.co.in 2 | dashboard.json | `json.citations[4].count` |
| plumgoodness.com 2 | dashboard.json | `json.citations[5].count` |
| klairscosmetics.com 2 | dashboard.json | `json.citations[6].count` |
| nykaa.com 1 | dashboard.json | `json.citations[7].count` |
| Mix: Other 52.1%, Marketplace 29.2%, Own site 14.6%, Editorial 2.1%, UGC 2.1% | sources.json | `json.mix[4].pct`, `[2].pct`, `[3].pct`, `[0].pct`, `[1].pct` |
| Screenshot | ../screens/04-mentions.png | cropped to the first prompt block (title plus the ChatGPT card for the vitamin C under 500 rupees prompt), dashboard CSS region approx. x 288 to 933, y 585 to 1053 |

## Page 4: What to fix first

Fix wording and effort tags (hours / days / weeks) are interpretation, labelled as "what the data suggests". The data points are:

| Claim | Source | Path |
|---|---|---|
| Fix 01: "typically offers vitamin C serums at a higher price point" | mentions.json | `json.mentions[0].answer` (ChatGPT) |
| Fix 01: kits "typically exceed this budget range" | mentions.json | `json.mentions[4].answer` (ChatGPT) |
| Fix 01: Claude placed Dot & Key second on the vitamin C prompt, citing sale prices and smaller sizes | mentions.json | `json.mentions[20].position` = 2; `.answer`: "often available under ₹500 on sale or in smaller sizes" |
| Fix 01: Offer schema missing per the site check | ai-readiness.json | `dimensions[2].issues[0].title` = "Missing recommended schemas: Product, Offer, AggregateRating" |
| Fix 02: "often praised for quality but sometimes considered slightly pricey" | mentions.json | `json.mentions[17].answer` (ChatGPT, worth the price) |
| Fix 02: "though several competitors offer comparable or better formulations at similar prices" | mentions.json | `json.mentions[37].answer` (Claude, worth the price) |
| Fix 02: citability score 49; 40 to 200 word blocks | ai-readiness.json | `dimensions[5].score` = 49; `dimensions[5].issues[0].detail` ("Write 40-200 word blocks under clear headings") |
| Fix 03: 48 citations, 20 domains; other 52.1%, marketplace 29.2%, own site 14.6%, editorial 2.1%, UGC 2.1% | sources.json | `json.summary`, `json.mix[*].pct` |
| Fix 03: one healthline.com page (editorial) | sources.json | `json.sources[]` with id `healthline.com|/health/beauty-skin-care/dot-and-key-review`, `sourceType` = "editorial", `count` = 1 |
| Fix 03: one Reddit thread, r/IndianSkincareAddicts (UGC) | sources.json | `json.sources[]` with id `reddit.com|/r/IndianSkincareAddicts/`, `sourceType` = "ugc", `count` = 1 |
| Fix 04: The Ordinary 13, Cetaphil 10, Neutrogena 9, untracked | opportunities.json | `json.active[0].evidence`, `json.active[0].whyThisExists` |
| Fix 04: Minimalist 22, Plum 20 | mentions.json | competitor string counts as on page 3 |
| Fix 04 effort "hours" | opportunities.json | `json.active[0].effort` = "5 min", `.difficulty` = "Easy" (rounded up to the report's coarsest tag) |
| Site readiness 69 / 100, grade C | ai-readiness.json | `score` = 69, `overall` = 69, `grade` = "C" |
| dotandkey.com on Shopify | ai-readiness.json | `site.domain` = "dotandkey.com", `site.platform` = "Shopify" |
| Structured data 50; Product, Offer, AggregateRating missing; only OnlineStore found | ai-readiness.json | `dimensions[2].score` = 50; `dimensions[2].issues[0].title`; `dimensions[2].passed[0]` = "1 JSON-LD schema type found: OnlineStore" |
| No server-rendered H1; 12 of 13 technical checks pass; injected by JavaScript | ai-readiness.json | `dimensions[3].issues[0].title` = "No H1 in server-rendered HTML"; `dimensions[3].summary` = "12/13 technical checks passed"; `dimensions[3].issues[0].detail` |
| AI citability 49; 12 content blocks analysed; low on self-containment and structure | ai-readiness.json | `dimensions[5].score`, `dimensions[5].summary`, `dimensions[5].issues[0].detail` |
| Brand signals 46; 3 social links, 0 review-platform links, no press page | ai-readiness.json | `dimensions[6].score` = 46; `dimensions[6].summary` = "Found 3 brand signals: 3 social, 0 review, 1 brand pages"; `dimensions[6].issues[1].title`, `dimensions[6].issues[2].title` |
| 30 of 30 AI crawlers allowed | ai-readiness.json | `dimensions[0].summary` = "30/30 AI crawlers can access your site." |
| llms.txt present with llms-full.txt companion | ai-readiness.json | `dimensions[1].passed` ("llms.txt is present", "llms-full.txt companion is present") |
| 7 of 9 E-E-A-T signals detected | ai-readiness.json | `dimensions[4].summary` = "7/9 E-E-A-T signals detected." |

## Page 5: How we measure it

| Claim | Source | Path |
|---|---|---|
| 20 prompts, ChatGPT and Claude, 40 answers a day | prompts.json, dashboard.json | 20 prompts x 2 engines = 40 answers per scan (mentions.json has 40 per scan) |
| Day 1 baseline = this snapshot, 4 September 2026, one scan | dashboard.json | `json.scanCount` = 1, `json.lastScanAt` |
| Day 3: trend appears; competitor rows insufficient data until day 3 | dashboard.json | `json.ranking[1..4].requiredDays` = 3, `.insufficientData` = true; the overview screenshot banner reads "scan 1 of 3 ... trends unlock at scan 3" |
| 14 days | insights.json | `json.promptRanking.requirement` = "Track 5+ prompts for at least 14 days to unlock ranking." (the product's own 14-day window) |
| "the three untracked brands from page 4" | opportunities.json | `json.active[0]` |
| What you receive (daily dashboard, weekly one-page summary, before/after read), fix-shipped marker, next step | brief | service description as specified in the brief; not a measured claim. No pricing, no outcome promised. |

## Page 6: Internal note, calibration

| Claim | Source | Path |
|---|---|---|
| Neutral system prompt "You are a helpful assistant." | calibration.json | `system` |
| Models gpt-4.1-mini and claude-sonnet-4-6 | calibration.json | `models.chatgpt`, `models.claude` |
| Run 07:52 UTC | calibration.json | `ranAt` = `2026-09-04T07:52:51.577Z` |
| Product scan 07:45 UTC, "seven minutes" earlier | mentions.json | `json.scanAt` = `2026-09-04T07:45:20.840563+00:00` |
| 10 unbranded prompts | prompts.json | `json.prompts[0..4]` and `[10..14]` (the ten that do not contain "Dot & Key"); calibration.json `results` has 20 rows = 10 prompts x 2 engines |
| Table, "scan" columns (ChatGPT yes/no per prompt) | mentions.json | `json.mentions[i].mentioned` for i = 0,1,2,3,4,10,11,12,13,14 (true except i = 11) |
| Table, "scan" columns (Claude) | mentions.json | `json.mentions[i].mentioned` for i = 20..24, 30..34 (all true) |
| Table, "neutral" columns | calibration.json | `results[*].mentioned` matched by `engine` and `prompt`: ChatGPT true only for the niacinamide and The Derma Co prompts (`results[1]`, `results[11]`); Claude false only for the lightweight-moisturizer and alternatives-to-Minimalist prompts (`results[7]`, `results[15]`) |
| Sums 9 / 2 / 10 / 8 | derived | counts of the columns above |
| Excerpt 1 (ChatGPT, vitamin C under 500): "For a strict budget under ₹500, you might want to check: Derma Essentia Vitamin C Serum, Good Vibes Vitamin C Face Serum, Biotique Bio Vitamin C Serum." | calibration.json | `results[0].answer` (list items joined with commas); also named: St.Botanica, WOW Skin Science, L'Oreal Paris, Mamaearth, Minimalist (same answer; `results[0].competitorsNamed` = Minimalist, Mamaearth) |
| Excerpt 1, product scan "at a higher price point" | mentions.json | `json.mentions[0].answer` |
| Excerpt 2 (ChatGPT, switching from Plum): "If you're looking to try something new for pigmentation concerns and currently use Plum, here are a few effective alternatives you can consider" | calibration.json | `results[12].answer`; named: The Ordinary, Kiehl's, Murad, Innisfree, Minimalist (same answer) |
| Excerpt 2, product scan: Dot & Key at position 1, "you might consider switching from Plum to brands like Dot & Key" | mentions.json | `json.mentions[13].position` = 1, `.answer` |
| Excerpt 3 (ChatGPT, lightweight moisturizer): "For humid weather, you'll want a lightweight, non-comedogenic moisturizer that hydrates your skin without feeling heavy or greasy." | calibration.json | `results[3].answer`; named: Neutrogena Hydro Boost, CeraVe PM, La Roche-Posay Effaclar Mat, Clinique, Aveeno (same answer) |
| Excerpt 3, product scan: Dot & Key at position 4, "also offers lightweight, non-comedogenic moisturizers" | mentions.json | `json.mentions[2].position` = 4, `.answer` |
| Excerpt 4 (Claude, alternatives to Minimalist): "Minimalist is great for actives but can feel lightweight/stripped for dry skin types. Here are some better options:" | calibration.json | `results[15].answer`; named: CeraVe, Neutrogena Hydro Boost, Vanicream, Simple Kind to Skin, The Inkey List, Krave Beauty, Cocokind, Naturium, Laneige, Tatcha, Drunk Elephant, First Aid Beauty (same answer) |
| Excerpt 4, product scan: Dot & Key at position 1 | mentions.json | `json.mentions[30].position` = 1; `.evidence` = "positioned as the top alternative to Minimalist" |
| Implication: 9 of 10 vs 2 of 10 on ChatGPT | derived | table sums above |
| "The product's scan prompt names Dot & Key before the engine answers" | brief / calibration | stated by the report brief; consistent with `json.mentions[11].answer` ("Dot & Key was not mentioned as it is more positioned...") and `json.mentions[4].answer` ("I noted that while Dot & Key offers..."), which reference the brand in first person |

## Data inconsistencies a reviewer should know about

1. Mention rate. `dashboard.json json.platformScores.chatgpt.mentionRate` = 1 and `json.ranking[0].mentions` = 40, but `mentions.json json.mentions[11].mentioned` = false (ChatGPT, alternatives to Mama Earth), so the per-answer data gives 39 of 40. The product's own mentions page (`../screens/04-mentions.png`, header) reads "39 of 40 AI answers mention Dot & Key · 1 without you", and `competitors_analysis.json json.engineEdge.*[chatgpt].you` = 95. Page 2 shows the dashboard's 100% as instructed; page 3 shows the not-mentioned answer. One of the two must be reconciled before this goes to a client.
2. Average position. Dashboard values (ChatGPT 1.85, Claude 1.45; `json.ranking[0].position` = 1.7) do not equal the mean of the non-null `position` values in mentions.json (ChatGPT 1.40 over 15 ranked answers, Claude 1.53 over 17). The dashboard's method is not documented in the data; the dashboard values are shown.
3. Own-site citations. `dashboard.json json.citations[0]` gives dotandkey.com count 5 (platforms GPT and CLD); `sources.json json.mix[3]` gives own_site count 7 across 5 unique URLs, and its per-URL rows give dotandkey.com/ count 3 (ChatGPT only). The domain list on page 3 uses dashboard.json; the mix uses sources.json.
4. Ranking scope. `dashboard.json json.ranking` shows 5 brands and includes Aqualogica (1.8%) but not The Derma Co (9.7%) or Deconstruct (3.5%), which appear in `competitors_analysis.json json.leaderboard` (8 brands). Page 2 charts the dashboard's five and notes the other three.
5. Mama Earth position. `dashboard.json json.ranking[2].position` = 0 while `competitors_analysis.json json.leaderboard[3].avgPosition` = 1. Not used in the report.
6. Calibration caveat. All client-page numbers come from a scan whose prompt names the brand; see page 6. The report must be regenerated after the scan prompt is fixed.
