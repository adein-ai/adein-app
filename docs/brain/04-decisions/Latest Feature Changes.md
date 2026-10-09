# Latest Feature Changes

**Recorded:** 2026-09-27
**Status:** founder direction, NOT built. Execute after the dry run.
**Order of work agreed:** (1) move Gemini to the Bright Data collector, (2) push to production, (3) run the 7-brand dry run, (4) then build everything below.

Nothing here is implemented. Every build item needs the founder's go, a preview screenshot before any push, and a costing-sheet update (`docs/costing/EXPENDITURES.md`).

---

## 1. Plans and pricing

| | Standard | Standard + recs | Standard + recs + Claude | Pro |
|---|---|---|---|---|
| Price | $29 | $39 | $49 | $89 |
| Prompts | 20, more can be added any time | 20 | 20 | 60 |
| Engines | ChatGPT, Gemini, Perplexity | same | + Claude | all 7: ChatGPT, Gemini, Perplexity, Claude, AI Overviews, AI Mode, Copilot |
| Full refresh | weekly (rolling, ~3 prompts a day) | same | same | every 6 days (rolling, 10 prompts a day) |
| Recommendations | no | yes | yes | yes |
| Run Now per month | 2 | 2 | 2 | 6 |

- "$39 = recommendations, $49 = recommendations + Claude" is the reading recorded; **founder to confirm**.
- Replaces the current code limits in `lib/visibility/v3/plans.ts` (Standard 30 prompts / 7-day / 4 on-demand; Pro 80 prompts / 3-day / 8 on-demand) and the $9 Claude add-on.
- Marketing wording stays within the locked rule: "monitored daily, every prompt refreshed weekly / every 6 days". Never "daily scan".

## 2. Scanning rules

**Rolling daily slices (already built)** stay the scheduling model: each day scans one slice, so the dashboard moves daily and every prompt is refreshed once per cycle (`lib/visibility/v3/scheduler.ts`).

**Onboarding:** one full scan of every prompt on sign-up.

**Added or swapped prompts:** scanned once immediately when added (like Otterly's instant check), then join the rotation. A removed prompt leaves the score at once.

**Run Now, "stalest first" (decided 2026-09-27):**
- A Run Now scans the prompts **not yet refreshed in the current cycle**, plus any prompts added or swapped since the last scan.
- Those prompts are then **skipped** on their scheduled day, so no prompt is scanned twice in a cycle.
- Results **merge into the score**. This is safe only because of the once-per-cycle rule: it prevents double-weighting and "re-rolling" a score by pressing Run Now repeatedly (engines agree with themselves only ~0.54 on brand sets).
- Worked example (Pro, 6-day cycle): cycle ran on the 6th, client presses Run Now on the 9th. Prompts for the 7th to 9th are already fresh (0 to 2 days). Run Now scans the prompts due on the 10th to 12th (last scanned 4th to 6th, the stalest), and the 10th to 12th slots are then skipped.
- Replaces today's rule that on-demand runs never feed the published headline (`feedsPublishedHeadline` in `lib/visibility/v3/constants.ts`).

**Pro score window:** move from 14 days to about 24 to 28 days. A prompt needs 4+ scans per window before its trend means anything; a 6-day cycle gives only 2 to 3 in 14 days. Founder agreed 2026-09-27.

## 3. Collection vendors

| Engine | Decision | Evidence |
|---|---|---|
| ChatGPT | Oxylabs (unchanged) | live |
| **Gemini** | **Bright Data collector, before the dry run.** Oxylabs as fallback | 2026-09-26 test: Bright Data 80/80 delivered in 82 to 221 s; Oxylabs 60/60 in full runs. Dot & Key mentioned unprompted 40 to 45% on the collectors vs 0% on the API. ~10x cheaper |
| Perplexity | **Stay on the API** | Bright Data never finished in 5 minutes (0/60); Oxylabs delivered 26%, some "answers" were the prompt echoed back |
| Claude | API (no collector exists anywhere) | |
| AI Overviews, AI Mode, Copilot (Pro) | Bright Data; **each needs a test like the Gemini one before selling**. Founder accepts the risk for now | untested in production; §9 had "Copilot deferred until reliable" |

- **A fallback vendor will be added** for the Bright Data-only engines (founder, 2026-09-27). Candidates to check: SerpApi (AI Mode, AI Overviews, verified), cloro, DataForSEO, Decodo (unverified).
- Full test data: `dry-run/cost-probe/2026-09-26-collector-vs-api/analysis.md`.
- **Revisited after the dry run data (2026-10-08):** Gemini on Bright Data failed whole runs; plan is to make Oxylabs primary for Gemini after a test. See section 11.

## 4. Costs and margins (all-in: hosting share $2.33 at 20 customers, briefs where recs are included, after Stripe fees)

Measured per-answer costs, incl. $0.00152 analysis: ChatGPT/Gemini/AI Overviews/AI Mode/Copilot on collectors ~$0.003; Perplexity API $0.007; Claude $0.036 on batch (scheduled), $0.061 direct (Run Now, onboarding).

| Plan | Monthly cost, scheduled | Margin, scheduled | Margin, all Run Nows used (stalest first) |
|---|---:|---:|---:|
| Standard $29 | $3.47 | 84.1% | 84.1% (Run Now ~$0 extra) |
| Standard $39 | $3.68 | 86.9% | 86.9% |
| Standard $49 | $6.85 | 82.5% | 80.8% |
| Pro $89 | $20.73 | 73.5% | 65.1% worst, 68.4% typical |

- One-time onboarding scan: $0.26 Standard, $5.01 Pro.
- Extra prompt cost to us: ~$0.06/month Standard, ~$0.30/month Pro.
- Claude is ~60% of Pro's cost and has no collector option.
- For comparison, Run Now as a full re-scan would drop Pro to 39.7% in the worst case.

**Getting Pro to 80% (options, founder to choose; all after Stripe fees):** at $89, Pro's all-in cost must be $14.92 or less; today $20.73 scheduled, of which Claude is $11.10.

| Option | Scheduled | All Run Nows | Trade-off |
|---|---:|---:|---|
| A. Claude becomes a paid Pro add-on (Otterly model) | 85.9% | 85.9% | Pro = 6 engines; Run Now then costs ~$0 extra |
| B. $99, Claude refreshed every 12 days, Claude excluded from Run Now | 81.5% | 81.5% | Claude trends noisier (~2 samples per window) |
| C. As B but at $89 | 79.7% (81.8% at 100 customers) | same | Just under 80% until scale |
| D. Keep everything, raise the price | needs $123 | needs $167 | Far above competitors ($95 to $99) |

A Claude add-on at $39 to $49 keeps Pro + Claude near or above 80% on scheduled scans (Otterly charges $109 for Claude on its 100-prompt plan). A cheaper Claude model was rejected by the 2026-09-06 downgrade test (it changes what is measured).

## 5. Competitor check: on-demand runs (2026-09-26, public pages only)

No competitor documents free, repeatable re-runs of existing prompts. Rankscale sells real on-demand runs but charges them to the customer's credit allowance; Athena is credit-based ("1 credit = 1 AI response"); Otterly gives a one-time instant report when a prompt is first added. Peec, Profound (new prompts take 24 to 48 h), Semrush, LLM Pulse, Promptwatch and Goodie are scheduled only. Sources: each vendor's pricing and help pages.

## 6. Open decisions for the founder

1. Confirm $39 = recommendations, $49 = recommendations + Claude.
2. Price for extra prompts: per prompt or per pack (Otterly: 100 for $99).
3. Sell all 7 Pro engines at launch, or 4 plus the others as each passes testing.
4. Recommendations become paid on Standard, which gives up the "unlimited recommendations" edge noted in Pricing Discussion; §9 records them as ~$0 to produce.
5. **What $29 Standard shows without recommendations** (raised 2026-09-27). Monitoring alone invites the objection "the score moves on its own, so why pay to watch it?". Options: (a) show the actionable scan data on every plan at no extra cost: competitors named instead of the brand, prompts the brand is missing from, sources the AI cites; (b) give Standard a small recommendation allowance instead of none (Otterly Lite: 3 a week); (c) keep recommendations fully gated. Reasoning in [[Sales Knowledge Bank]] §2.

## 7. Build list (after the dry run, each with a go)

1. Plan limits: prompts, cycles, Run Now counts, windows (`lib/visibility/v3/plans.ts`).
2. Run Now "stalest first" with skip-ahead scheduling and score merge.
3. Immediate first scan for added or swapped prompts.
4. Recommendation gating by plan (`PLAN_GATE_ENABLED`, currently off).
5. Claude as the $49 tier instead of the $9 add-on.
6. Pro score window to ~28 days.
7. Fallback vendor for Bright Data-only engines.
8. Collector tests for AI Overviews, AI Mode, Copilot.
9. Gemini to Oxylabs as primary collector, after a test (section 11).
10. Shopping-card vendor (Cloro or another) for merchant and link data (section 11).
11. Stop Perplexity rate-limit errors by staggering brand start times or capping concurrency (section 11).

## 8. AI-cost scenarios for decision (recorded 2026-09-28, undecided)

AI (LLM + collector) cost only per brand per month: no Stripe, hosting or briefs. Per-answer costs measured in production over the 30 days to 2026-09-27 (`llm_spend_events`): Claude direct $0.063, Gemini API $0.026, Perplexity $0.0054, ChatGPT via Oxylabs $0.0015, Haiku analysis $0.00095 per answer; Gemini via Bright Data $0.0015 (2026-09-26 test). Claude on batch ~$0.036 is derived (50% off tokens, web search at full price) and not yet observed in production. The three non-Claude engines plus analysis cost ~$0.0113 per prompt. Stalest-first Run Now (section 2) moves scans earlier rather than adding them: ~$0 extra without Claude; with Claude, each pulled-forward prompt costs ~$0.027 more (direct instead of batch).

**Standard, 20 prompts, weekly, no Claude, $29:** no Run Now ~$0.95 (~97%); 4 Run Nows as full re-scans ~$1.85 (~94%); 4 Run Nows stalest first ~$0.95 (~97%).

**Pro, 60 prompts, no Claude, $59:**

| | 3-day refresh | 6-day refresh |
|---|---:|---:|
| No Run Now | $6.75 (89%) | $3.40 (94%) |
| 4 Run Nows, full re-scan | $9.45 (84%) | $6.10 (90%) |
| 4 Run Nows, stalest first | ~$6.75 (~89%) | ~$3.40 (~94%) |

**Pro, 60 prompts, with Claude, stalest-first Run Now:**

| | 3-day cost | 6-day cost | $59 margin, 3-day / 6-day | $89 margin, 3-day / 6-day |
|---|---:|---:|---:|---:|
| No Run Now | $29.30 | $14.70 | 50% / 75% | 67% / 83% |
| 4 Run Nows, typical (~30 prompts pulled forward each) | $32.50 | $17.85 | 45% / 70% | 63% / 80% |
| 4 Run Nows, worst (~60 each) | $35.70 | $21.05 | 39% / 64% | 60% / 76% |

Claude is ~75% of Pro-with-Claude cost. For comparison, current code limits (Pro 80 prompts, 3-day, 8 full Run Nows) cost ~$47 to $88 a month with Claude. Decision deferred to after the dry run.

## 9. Collector straggler rule (founder call 2026-09-29; final form set the same evening)

**Final rule (founder call 2026-09-29 evening), ChatGPT on Oxylabs, Run Now and first scans only:**
4 minutes after submission the run stops waiting. If **60% or more** of the answers have arrived, they
are the result: scored and shown as the percentage, with no partial flag or answer count added. If
**under 60%** arrived, the run is re-bought on the API at once and the API answers become the ChatGPT
reading. Scheduled scans are unchanged (30-minute window, 90% rule). Replaces the 3-minute cutoff that
never re-bought, which lost 7, 9 and 11 of 20 ChatGPT answers on the Dermalist, d'you and AMINU first scans.

**Rule:** a collector run (ChatGPT on Oxylabs, Gemini and other engines on Bright Data) waits at most **3 minutes**. Whatever answers have arrived at the 3-minute mark are stored and scored; prompts still pending are recorded as missing for that run. No waiting on stragglers.

**Why (evidence, 2026-09-29 02:05 IST, Onlinesurvey.ai Run Now):** Oxylabs returned 16 of 20 ChatGPT answers within 60 s and 19 of 20 within ~2.5 min; one job hung inside Oxylabs and was marked `faulted` at 6.5 min with no reason given (the same prompt had succeeded 5 min earlier in the Day 0 scan). Because `fetchOxylabsRecords` stores nothing until every job is finished, the run showed 0/20 until the last job ended; it was cancelled at 5 min. Today a Run Now collector run may stay open for **4 hours** (deadline 06:06 IST for a 02:06 run), so a hung job can hold results for hours.

**Built 2026-09-29 (commit ddabbda), Oxylabs only:** Bright Data snapshots are all-or-nothing and routinely take ~3 min, so a cutoff there would discard every Gemini answer. With nothing back at 3 min the run keeps waiting; with something back it scores that and does not rebuy on the API.

**Original build note:** 3-minute cutoff from submission for collector runs (partial results stored, pending prompts = missing, the Oxylabs/Bright Data jobs left to expire); shorten the on-demand collector deadline accordingly; tests. Open question for the founder at build time: whether missing prompts should also get the OpenAI/Gemini API fallback, which was proposed but not chosen.

Related: [[Pricing Discussion]], [[Decision Log]], [[Dry Run Cadence Decision]], [[Visibility v3 Pipeline]].

## 10. Day 0 fixes shipped together (2026-09-29, commit ddabbda)

1. Straggler cutoff (section 9, Oxylabs only). 2. Prompts page reads v3 batches (it read the legacy `scans` table, so every v3 brand showed "No completed scan yet"). 3. Competitor average position uses where the competitor appears in the answer (it used competitor-list order, putting the first tracked competitor at 1.0). 4. Category-word aliases ("market research") are ignored unless they spell the full brand; analysis version bumped so stored answers are re-read with no new AI spend. 5. Daily job fills the "Pages that mention you" cache (nothing ever did). 6. Prompt discovery runs right after onboarding (it waited for the 06:00 UTC daily job).

## 11. Dry run collector findings and vendor changes (recorded 2026-10-08, execute after the dry run)

**Founder direction 2026-10-08:** keep all of this for after the dry run. Shopping cards are essential, so a dedicated vendor (Cloro or another) will be used for them even if the rest stays on Oxylabs. Do not change any vendor while the dry run is live (ends Oct 11), so the 7 brands keep one method throughout.

**Evidence (production, 2026-09-28 to 2026-10-08, `visibility_runs` and `visibility_raw_answers`):**

| Collector | What failed | Numbers |
|---|---|---|
| Gemini on Bright Data | Whole runs: 0 of 20 delivered by the 30-minute deadline, then API fallback (`collector_failed`). Bright Data gives no error; the snapshot never finishes | 6 of 39 runs: Oleum Sep 30, AMINU Oct 1/3/5, d'you Oct 1, Dermalist Oct 5. None since Oct 5. All at the 06:00 UTC start when every brand fires at once (cause not confirmed on Bright Data's side) |
| ChatGPT on Oxylabs | Single answers come back empty (`collector_missing`); twice the whole run fell under 60% in 4 min and was re-bought on the API (`low_delivery`) | 55 of 760 answers (7%); 46 of them on Sep 29. Full fallbacks: Communal onboarding Sep 29, Onlinesurvey.ai Oct 8 (cost $1.57 vs ~$0.78) |
| Perplexity API | Rate limit (429) | 15 answers, 14 partial runs; same 06:00 burst |

Because API answers are a separate series that never mixes with collector data, AMINU's Gemini trend is mostly API data.

**Decisions to execute:**

1. **Gemini: Oxylabs as primary, API as fallback.** Oxylabs now scrapes gemini.google.com with country targeting ($1.50 to $0.90 per 1K answers). It runs one job per prompt, so a bad job loses one answer instead of all 20. Our 2026-09 benchmark: Oxylabs 55 s for 30 prompts vs Bright Data's fixed ~5 min queue. Bright Data Gemini also returned 0 shopping products in 660 answers. Test first: one run on the 20 AMINU prompts (speed, delivery, shopping). Risk accepted: ChatGPT and Gemini on one vendor means a bad Oxylabs day sends both to the API.
2. **Shopping cards: add a dedicated vendor.** Oxylabs gives title, price, currency and sometimes rating, but `seller` and `link` are always null; 281 of 705 ChatGPT answers (40%) carried cards. **Cloro** is the only vendor found whose documented schema has the merchant and link: per product `title`, `position`, `url`, `price`, `merchant`, `rating`, `num_reviews`, `image_urls`, and `offers[]` per merchant (`merchant_name`, `url`, `price`, `available`, `details`), plus inline products. Shopping costs +2 credits (9 per request with it); credit price not checked. Also covers Gemini, Perplexity, AI Mode, AI Overviews, Copilot, Grok. Caution: our 2026-09 test of its free tier took 13.5 min for 30 prompts (concurrency 1) and its docs advise a 5-minute timeout, so speed on a paid plan is unproven. Test: paid tier on the 40-prompt Minimalist set, field by field against Oxylabs. Other candidates if Cloro fails: Bright Data (claims shopping, fields not documented), Scrapeless (shopping at 2x rate), Apify actors.
3. **Perplexity:** stagger brand start times by a few minutes or cap concurrency to stop the 429s. Separately, Oxylabs' `perplexity` source may carry Perplexity's shopping cards, which the API never returns (see Deferred - V1.5 and V2, Product Mentions tab).

Sources: oxylabs.io/products/scraper-api/serp/gemini, cloro.dev/docs/api-reference/endpoint/monitor-chatgpt, github.com/cloro-dev/chatgpt-scraper, brightdata.com/blog/ai/best-chatgpt-scrapers, github.com/scrapeless-ai/chatgpt-scraper.
