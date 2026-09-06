# Bright Data ChatGPT collector pilot, 2026-09-06

Same 30 neutral prompts as the API benchmark, three fresh repetitions submitted as three separate jobs, country IN, web search on, logged-out chatgpt.com. Raw records stored before analysis; identical Haiku analysis; isolated from production. Data: `2026-09-06-brightdata-pilot/` (attempts.jsonl, analyses.jsonl, jobs.jsonl, config.json), comparison in `downgrade-comparison.json` key `chatgpt_collector`, vendor notes in `VENDORS-collection.md`, risk catalogue in `COLLECTOR-vs-API-differences.md`.

## 1. Reliability and turnaround

| | Result |
|---|---|
| Records delivered | 90 of 90, 0 errors, across 3 jobs |
| Freshness | 90 distinct send timestamps; each record a new logged-out session; 3 distinct snapshot ids |
| Job turnaround for 30 prompts | 363 s, 175 s, 255 s (per-input average 6 to 12 s with vendor parallelism) |
| Single-prompt jobs earlier | 116 and 120 s |
| Search ran | 94% (29, 28, 28 of 30 per rep) |
| Shopping cards visible | 41% (12 to 13 per rep), on 13 prompts: skincare, electronics, food; never software or finance |
| Model field | "gpt-5-6" on 14 records, null on 76; the interface does not reliably expose it |
| Country returned | IN on all 90 |
| Validation quirks | only uppercase country codes; free-text geolocation returns an empty record; index must be numeric |

Comparison: the API path does 30 prompts in about a minute and fails only on rate limits. The collector is a queued path; a full Pro scan of 60 prompts on 4 engines would take 10 to 15 minutes of wall time on the ChatGPT engine alone.

## 2. Cost

| | API gpt-5.4-mini | Collector |
|---|---|---|
| Generation per answer | $0.035 | $0.0015 at list; $0 actual inside 5,000 free records per month |
| Analysis per answer (Haiku) | $0.0014 | $0.0015 |
| Total per answer, full price | $0.0364 | $0.0030 |
| Standard brand-month, 130 answers | $4.75 | $0.39 full price, about $0.20 cash |
| Pro brand-month, 600 answers | $21.84 | $1.80 full price, about $0.90 cash |
| Pilot actual cash | n/a | $0 collection, $0.27 analysis |

Free tier covers about 8 Pro or 38 Standard brands per month before the $1.50 per thousand starts. Even at full price the collector is 12x cheaper per analysed answer. Storage: about 36 KB per record without the page HTML, 763 KB with it; keep the answer section HTML and markdown, drop the full page after 30 days.

Effect on plan economics with ChatGPT on the collector and the other three engines on APIs: per-prompt four-engine cost falls from $0.073 to $0.040. Standard LLM cost $5.20 per month (was $9.52), Pro at 60 prompts every 3 days $24 (was $43.80), Pro every 5 days $14.40. Pro at $79 with the 3-day cadence lands near 55 percent gross margin; at 5 days near 65 percent.

## 3. Quality and visibility differences

Metrics over all 90 answers per method (baseline = API):

| | API | Collector |
|---|---|---|
| Brands per answer | 3.2 | 4.5 |
| Zero-brand answers | 20% | 10% |
| Citations per answer | 5.1 | 4.9 (heavy tail: two answers with 43 and 47) |
| Answer length | 1,835 chars | 1,772 chars |
| Within-method rep-to-rep brand agreement | 0.54 | 0.49 |
| Recall of the API's brands | n/a | 51% |
| Top-brand agreement with API | n/a | 40% |
| New brands not seen by the API, per prompt | n/a | 5.1 |

Reviewer findings from 14 prompts read side by side (rep 1 of each, rep 2 of the collector where they diverged):

- **Question fit and India handling: collector 26 of 28, API 21 of 28.** The whole gap is the five prompts without an India cue. The API answered four of them for the US (Discover and Capital One cards, Amica and Erie insurers, a US real-estate CRM set, no protein brands at all). The collector with country IN answered for India: HDFC Regalia Gold, Axis Atlas and Scapia; ICICI Lombard, HDFC ERGO and Bajaj Allianz; Zoho, LeadSquared and 99acres context; MuscleBlaze, TrueBasics and Nutrabay. An Indian customer's mention rate on these prompts is materially different, and higher, on the collector. The API's numbers for those prompts are not India numbers at all.
- **On prompts with an explicit India cue the two agree on the top pick 7 times out of 9** and share about 60 percent of the brand set. The collector tilts toward Indian D2C actives brands (Minimalist, Deconstruct, The Derma Co, Dot & Key) and away from mass brands the API surfaces (Garnier, Lotus, Eucerin, boAt). Global brands still enter where a question asks for Indian ones (Cetaphil on the derm-recommended prompt).
- **The collector reads as consumer ChatGPT**: "My pick", medal emojis, comparison tables, a follow-up question, product cards with INR prices from Nykaa, Amazon.in, Flipkart, Purplle and Reliance Digital. It is fresher on hardware (MacBook Air M5 versus the API's M4).
- **Shopping cards added no brands beyond the prose** in the sample. They duplicate the picks visually, with prices that can differ from the prose and between repetitions. Prose extraction is sufficient; card seller and price are a bonus signal for retail categories.
- **Noise the collector brings, all fixable before analysis:** leaked interface strings ("Log in for advice", "Give feedback", trailing "Sources") in about a sixth of answers; junk citation sweeps on two answers (dictionary sites, YouTube, unrelated .gov); the analyser occasionally counting retailer and blog names (Apollo Pharmacy, HealthKart, GoWomaniya) as brands; one proxy-location leak ("especially Punjab/North India"); and the locale flipping to the US on one ambiguous prompt in one repetition.
- **Consistency:** brand sets are 60 to 80 percent stable between collector repetitions; the top pick flips on about half the prompts. That is slightly worse than the API at the number-one slot and about the same on mention rate. Three repetitions per window is the minimum on either path.
- **Factual errors:** one product mislabelled as earbuds, one insurer name pre-rebrand, no false product claims found in either method. The API quoted a US-site rupee price for headphones that is off versus Indian retail.

## 4. Verdict

The collector is closer to what a logged-out Indian shopper sees on chatgpt.com, on every dimension the reviewers checked, and it is 12 to 24 times cheaper. Its costs are operational: minutes instead of seconds, a queued path, a vendor in a grey area with OpenAI, silent nulls, and answer text that needs a cleaning step. Its measurement is not interchangeable with the API's; the two must live in separate series with the method labelled on every row.

Recommendation, unchanged from before the pilot and now backed by data: **hybrid, ChatGPT primary on the collector, the other three engines on official APIs, the API kept as a labelled control and non-silent fallback.** Conditions set before the pilot were 95 percent completion and consistency no worse than the API floor; the pilot delivered 100 percent and 0.49 against 0.54, which passes.

## 5. Build implications

1. Collector adapter: async trigger, poll, schema check per record, strip interface strings, canonical citations from `citations` deduplicated on URL without query string, `grounded` from `web_search_triggered`, store `model`, `country`, `data-build`, shopping array, ads array, answer markdown and answer-section HTML.
2. Every row carries `collection_method`; collector and API series never mix; a fallback day is marked, not filled.
3. Fix `country` to IN and record it; never mix records with and without it.
4. Analyser: a filter list of marketplaces and retailers (Nykaa, Purplle, Amazon, Flipkart, Apollo, HealthKart, 1mg) excluded from brand entities unless the customer is one.
5. Free onboarding first scan stays on the API, labelled "preview, API-based", replaced by the first collector run within a day.
6. Daily canary: five fixed prompts through both paths; alert on a drop in brand overlap against the trailing 14 days or a change in the page build id.
7. Methodology page: one paragraph per path, model not disclosed by the interface, forced-search caveat, shopping and ads rules, citation definition.

## 6. Not answered by this pilot

Which model serves anonymous users day to day; whether OpenAI A/B tests them; ads on the logged-out Indian surface (never seen in 90 records); how logged-in Free or Go users differ; Hindi or non-English prompts; long-run vendor stability. All to be watched by the canary once live.
