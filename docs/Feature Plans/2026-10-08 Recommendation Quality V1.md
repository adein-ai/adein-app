# Recommendation Quality V1 (plan, 2026-10-08)

Follow-up to Recommendation Grounding V1 (live 2026-10-08). Found while preparing the Onlinesurvey.ai report: grounding checks recommendations against the site, but four problems make the list hard to trust and hard to rank. None of this touches scans, so it can be built during the dry run. Nothing is built yet.

## Item 2: "Get cited on a competitor's site" recommendations

**Problem.** Citation-gap recs tell a brand to get listed on a domain that AI answers cite. When that domain belongs to a tracked competitor (qualtrics.com), grounding already swaps the advice text, but the title still reads "Get cited on qualtrics.com" with impact 100. When it belongs to an untracked vendor (survicate.com, sprig.com, jotform.com), it is not recognised at all and says "Investigate and earn placements".

**Code today.** `lib/opportunities/grounding/index.ts:473` sets `competitorSite` only from saved competitor URLs; `rec-types.ts:367` picks the step list.

**Change.**
- Treat a cited domain as a competitor site if it matches a tracked competitor OR any brand the scan saw named in answers (the same list behind "3 untracked brands appearing in your prompts").
- For competitor sites: retitle to "Answer the questions [competitor] owns on its own site", point at the brand's best matching page from the inventory, and cap impact at the improve-page level instead of 100.
- Real third-party sites (review sites, roundups like zonkafeedback.com, guideflow.com) keep "earn a placement", with the citing prompts listed.

**Tests.** Tracked competitor domain, untracked vendor domain, true third-party domain, subdomain of a competitor.

## Item 3: "Weak topic" recommendations

**Problem.** "Weak topic: Your questions" has no prompts, no page and one generic line ("new page or expanded coverage"). The topic name is the internal prompt category label.

**Change.**
- Each weak-topic rec lists the 2 to 3 worst prompts in that topic (lowest mention rate, highest buying intent first).
- Grounding matches those prompts to the inventory: improve the best matching page if one exists, create only when none does (same rules as content gaps).
- Rename category labels for customers ("Your questions" becomes the topic's actual subject, e.g. "Question types and logic").
- Hide the rec if it cannot name at least one prompt and one action. It is stored as `held` with a reason, visible on the admin page.

**Tests.** Topic with matching page, topic without, topic with no prompts (held).

## Item 4: Ranking (needs a founder ruling)

**Problem.** Impact is 100 on almost every rec (Dermalist 34 of 35, Oleum Cottage 27 of 27, Communal 27 of 27). Cause, `lib/opportunities/detectors.ts:62-73`: impact = affected query COUNT × dominance × gap × 100, capped at 100. Any rec touching 2 or more prompts with a big gap hits the cap, so "Quick Win / Strategic" ends up sorted by effort alone. The comment calls this a "locked formula" (deep-dive 4.2), so changing it is a founder decision.

**Proposed rule.** impact = share of the brand's tracked prompts affected × buying-intent weight × engines affected / engines tracked × visibility gap, scaled 0 to 100 per brand so scores spread out. Buying-intent prompts weigh 1.0, recommendation prompts 0.8, informational 0.5.

Check against Onlinesurvey.ai: Qualtrics (all 4 engines on buying-intent prompts) ranks above SurveyMonkey (more prompts, fewer engines each), which matches the hand-picked order in the founder report.

**Labels.** Keep Quick Win / Strategic / Easy Improvement / Nice to Have; thresholds move to per-brand percentiles (top 20% impact = high).

**Decision needed.** Approve the rule or adjust the weights.

## Item 5: Stale briefs after grounding

**Problem.** Refresh updates a recommendation but never its brief. Briefs written before grounding still say "publish a new page" for pages that exist (Dot & Key about 8, Ravel about 2; Onlinesurvey.ai fixed by hand on 2026-10-08). Regeneration is manual and capped at once a week.

**Change.**
- On refresh, if `grounding.mode` or the matched URLs change, mark the brief outdated (`brief_meta.stale = true`) and show "Plan out of date, refresh it" in the drawer. Regenerating a stale brief does not count against the weekly limit.
- One-time backfill: regenerate briefs written before 2026-10-07 for active brands after the change ships (about 10 briefs, a few cents each).

**Tests.** Mode change marks stale, unchanged mode keeps the brief, stale regenerate bypasses the weekly lock.

## Order, effort and cost

| Order | Item | Effort | Running cost |
|---|---|---|---|
| 1 | 5, stale briefs | 2 to 3 h | backfill about $0.30 one-time |
| 2 | 2, competitor sites | 3 h | $0 |
| 3 | 3, weak topics | 3 to 4 h | $0 |
| 4 | 4, ranking, after the ruling | 3 h | $0 |

Gates: tsc, npm test, build, adversarial logic and UI agents both themes, round-2 re-verify. Preview on all 8 brands with `scripts/preview-recs.ts` (writes nothing) before deploy. Deploy only on an explicit go, and not before the dry run ends on 2026-10-11 if it changes what customers see during it.

## Revision (2026-10-08, final scope after competitor review)

Checked against Peec, Profound, Otterly, Semrush and Goodie. Supersedes items 2 to 5 above where they differ.

1. **Briefs follow grounding.** When grounding changes a rec's mode or matched pages, the brief is marked stale and regenerated automatically (no weekly-limit charge).
2. **Competitor sites are evidence, never cards.** Tracked competitors and vendors named in answers: score 0, no card. Their cited URL shows inside that competitor's card ("AI engines cite qualtrics.com/[page] for 3 of these prompts, the page yours has to beat") and in the brief, and as a "Competitor" label in the cited-sources list. Untracked vendors feed the "untracked brands" setup card.
3. **Weak-topic cards removed.** Topic becomes a tag and filter on every card, plus a "Topic opportunities" section (mention rate per topic and the prompts where competitors appear and the brand does not, each linked to its card). Never "worst prompts". Internal category labels get readable names.
4. **Action labels by source type** (Codex list): On-site improvement, Earned media, Listing optimization, Community participation, Customer advocacy, Setup. Steps always match the action.
5. **Six fields on every card:** action, target, reason, evidence, today's number, review date.
6. **New internal score, shown only as Critical / Strategic / Lower impact** (formula pending founder decision).
7. **Fresh start:** after the build, archive all current recommendations for active brands and regenerate from scratch with grounding (founder-approved step, run once).
