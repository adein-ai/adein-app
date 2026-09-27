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

Related: [[Pricing Discussion]], [[Decision Log]], [[Dry Run Cadence Decision]], [[Visibility v3 Pipeline]].
