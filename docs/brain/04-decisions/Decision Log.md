# Decision Log

## 2026-12-05: free trial = two scans, then pay (founder instruction)

- Answers Open Question #5. An unpaid workspace gets **two free scans**: the onboarding scan and one re-check on day 7. All other paid work (fresh checks, audits, briefs, opportunity refresh, prompt changes, onboarding AI after setup) needs a subscription.
- After the trial the user keeps **read-only access** to every dashboard section; the full-screen paywall is retired for this state.
- Supersedes "Hard paywall. No self-serve trial." in [[Pricing and Plans]] (the manual pilot path remains).
- Payments: **Razorpay and Stripe** both supported, one access cache, one payment ledger.


## 2026-11-10: rename to Adein (founder ruling)

- The product is renamed from ClerAEO to **Adein** (from the Welsh *adain*, "wing"). Trademark depth is deferred: the company is very early, and the founder will revisit it.
- The app shows "Adein"; the website and logo show "Adein AI". The orbit mark stays exactly the same.
- The "Cler" character is paused, not redesigned.
- Old crawler, verification and storage names keep working so no existing customer or robots rule breaks.

## 2026-10-09: Recommendations are never held back (founder ruling)

Supersedes the V1 and V2 "held" rule (cards that failed a check were hidden from the customer).

- Uncertainty, sparse data, weak matching, unreadable pages and thresholds never hide a card.
- Every usable card is shown, strongest first. A card that is not fully verified is labelled
  **Early signal**, carries its honest reason, ranks at half weight below verified work, never
  becomes Critical and never takes prompts from verified cards.
- Exact duplicates merge (same dedup key); distinct recommendations are never suppressed; the
  8-placement cap is removed.
- Questions about a product the brand does not sell become "Product gap" early-signal cards.
  An unclaimed concern becomes a conditional change ("if the product suits it, say so").
- A concern-led shopping question that does not name a product format (for example, "what are
  good products for oily skin") asks for a concern collection. It does not become an editorial
  buying guide or a single product-page recommendation.
- Not cards (already visible elsewhere): observations and one-engine gaps stay in "What we
  noticed"; cited pages that cannot take the brand stay inside the cards as pages to beat.

## 2026-09-29 (evening): Market Visibility, 80 / 10 / 10 (founder rulings)

Supersedes the morning entry below on how branded prompts count.

- **Three prompt types.** Discovery (does not name the brand), Comparison (brands head to head:
  "vs", "versus", "compared to"), Branded (names the brand without comparing, e.g. "is Dermalist
  good", "review of Dermalist"). Read from the stored `is_branded` flag plus the phrasing; no new column.
- **Prompt mix limits.** At least 50% Discovery, at most 25% Branded, at most 25% Comparison
  (13 / 6 / 6 for 25 prompts). Enforced at onboarding (the whole set must comply) and on add,
  Discover approve, swap and delete (refused only when the edit moves the set further past a limit,
  so a set that drifts over can still be fixed).
- **Visibility = Discovery x 80% + Comparison x 10% + Branded x 10%**, on every surface: headline,
  engine cards, ranking, leaderboard, trend, admin report. A type with no prompts drops out and the
  other weights rescale. First chosen at 70 / 15 / 15, changed to 80 / 10 / 10 the same evening because
  Branded and Comparison answers name the brand almost every time, so their combined weight is a floor
  (about 30 points at 70 / 15 / 15, about 20 at 80 / 10 / 10). Dermalist Day 0: 21.60% (Discovery 2%).
- **View details** under the Visibility figure and on each Overview engine card shows only the
  Discovery / Comparison / Branded percentages. No counts, weights or explanations.
- **First mention replaces Avg position** in the Overview ranking table: share of all analysed answers
  naming the brand first, blended 80 / 10 / 10. Reason: average position is taken only over answers
  that mention the brand, so one lucky answer reads as a perfect 1.0 (Dermalist 1.1 while ranking last
  on open questions). Prominence was rejected as confusing for customers.
- Average position, Top 3 share and Position strength (quadrant) are blended 80 / 10 / 10 as well.
  Prominence is unchanged.
- Quadrant labels sit in brand-coloured pills with no overlaps; the Visibility trend shows a horizon
  band for a lone reading, a dashed line to the next scheduled readings and a pulse on the newest point.
- `METHODOLOGY_VERSION` is `method-2026-09-29-market-80-10-10`. Shipped in `f4a863c`.
- Open: First mention inherits the same floor (Dermalist 17% from Branded and Comparison answers);
  average position still used for Position strength and the Competitors battle view.

## 2026-09-29 (morning, superseded that evening): every prompt counts in Visibility; branded prompt cap removed

- **Visibility counts every tracked prompt, branded included.** `Visibility = mentioned answers /
  analysed answers x 100`, where analysed excludes only indeterminate answers. Replaces the
  2026-09-04 and 2026-09-08 rule that kept branded prompts out of the score. Reason: the dashboard
  showed engines mentioning a brand next to a 0% score (Dermalist Day 0), and Peec, Profound,
  Otterly and Semrush all score over every tracked prompt. Dermalist Day 0 went from about 2% to 32.88%.
- **No branded prompt cap.** The 6 (Standard) / 12 (Pro) limits are gone; only the total prompt
  limit applies (30 / 80). The `is_branded` flag is still stored because the neutrality gate needs it.
- Brand Battle still shows branded prompts on their own; it is no longer a separate series.
- `METHODOLOGY_VERSION` is `method-2026-09-29-all-prompts`, so trend arrows do not cross the change.
- Shipped in `0e77ce7`.

## 2026-09-11: per-brand spend cap, admin panel, tick cadence under review

- **Per-brand cap: $10**, holding until the founder resets it from an admin panel. Replaces
  relying on the global `VISIBILITY_MONTHLY_SPEND_GUARD_USD` (default $1500, all brands combined).
  Whether it also resets monthly is open.
- **An operator-only admin panel will be built** to show per-brand spend and reset the cap.
- **The 5-minute tick cadence is under review.** If Oxylabs can call back when a job finishes,
  polling every 5 minutes is unnecessary. Until that is answered the tick stays unscheduled.
- **Approval rule:** nothing is fired (production requests, SQL writes, schedules, deploys, spend)
  without the founder's explicit yes for that specific action.

## 2026-09-08 — Visibility metric and SoV denominator (founder rulings)

**Visibility headline formula is locked:** `Visibility = mentioned answers / analysed answers × 100`.
Peec-style pure mention rate. The 50/30/20 composite stops being the headline. `analysed` excludes
indeterminate answers (since 2026-09-29 all prompt types count, blended 80 / 10 / 10), and returns **null, never 0**, on an empty set. That
definition is already implemented correctly at `lib/visibility/v3/read-model.ts:492`; the work is to
demote the composite, which is currently returned alongside it at line 460.

**Share of Voice stays a closed denominator:** `brandMentions / (brandMentions + tracked competitor
mentions) × 100`, one mention per entity per answer. The founder chose closed over open after seeing
that roster choice swings the number **6.7x** on the same answers (Dot & Key onboarding: 20.0% against
an Indian D2C peer set, 8.9% against the top five most-named, 3.0% open). **Onboarding will require at
least 3 competitors**, which is what removes the 100%-with-empty-roster failure. Discovered brands may
be *suggested* to the customer but do not enter the denominator.

**Display:** one decimal place, shown with the sample count and the period change. Two decimals were
requested and rejected: at ~360 answers the smallest possible move is 0.28 points, so a second decimal
cannot change on its own while the figure carries ±5 points of real uncertainty.
**SUPERSEDED the same day:** the founder then ruled **two** decimals as a presentation choice, and
two are implemented. See [[Contradictions]] (2026-09-08, decimal places).

**Applied everywhere 2026-09-14:** the composite was removed from every remaining surface
(topics, matrix, chips, Competitors page, insights, opportunities, attribution). See
[[Change History]].

**Rejected: adding repeats per prompt.** Profound measured an 11% visibility-precision gain for 10x
the cost. Breadth and window pooling do the work instead.

Superseded by evidence during the same session: an earlier recommendation in this session to strip
position weighting out entirely. Position weighting **reduces** noise 3.6x when averaged over all
answers with absent = 0. What was broken was averaging it over mentions only. Detail and the measured
comparison in [[Scan v3 Scoring and Noise]].

## 2026-09-07 — Founder verification scope and rollout sequence

The founder superseded the separate three-day canary observation. Verify two separate Standard accounts, Dot & Key (IN/en) and CeraVe (US/en), with the Claude add-on on both, then report readiness before a founder-structured 14-day dry run. Existing vendor credits may be used sparingly; no paid Supabase branch, upgrade or purchase. Production migration, merge and global activation remain separate. Accelerated scheduled test dates do not establish 14-day reliability.


**The full log lives at `product-docs/docs/DECISION_LOG.md`** — 318 lines, every decision with
its rationale, organised as P-series (project), V-series (visibility), M-series (metrics),
LM/TV-series (matrix and topics), and FR-1…FR-13 (the cross-cutting changes after final review).

This note holds the decisions you'll actually need to recall, plus how to use the log.


## 2026-09-07 — Grounded Claude cost accepted; Pro pricing decision deferred

Step-0 measurement (3 direct calls, `dry-run/step0/claude-grounded.json`): grounded Claude with
`max_uses` 1 and `user_location` uses about 11k input / 1.2k output tokens plus one $0.01 search,
so about **$0.045 direct and $0.027 on the Batch API per answer**, against the plan's $0.015 to
$0.02. Founder decision: **go ahead with grounded Claude as built** (one configuration everywhere,
batch on scheduled runs, direct on onboarding and on-demand; model-only Claude stays removed).
Effect: Standard Claude add-on about $3.50 a month against $9 (unchanged decision); Pro COGS about
$38.50 for all seven engines, margin about 61% instead of 67%. **Pro pricing is deliberately left
open** and will be decided later; no change to the $99 price or the plan shapes now. Supersedes the
"Claude model-only at $9" wording in the entry below and in [[Pricing Discussion]] section 9.

## 2026-09-07 — Plans, collection architecture and automatic fallback locked

Standard $29 / 30 prompts / weekly / 3 engines + Claude model-only at $9. Pro $99 / 80 prompts /
every 3 days / 7 engines with Claude grounded (one-search cap, Batch API). Scheduled scans on the
Bright Data collector for ChatGPT, Gemini, AI Mode, AI Overviews, Copilot; Perplexity and Claude on
APIs; onboarding and on-demand runs on APIs. Collector failure falls back to the API automatically
in a separate labelled series, never merged. Model downgrades rejected permanently. Stripe excluded
from product COGS. Full record: [[Pricing Discussion]] section 9.

## The FR series — read these first

The FR block came out of a 3-agent adversarial review on 2026-07-08 and **overrides earlier
decisions**. If an older document disagrees with an FR item, the FR item wins.

| # | Decision |
|---|---|
| **FR-1** | Two old master docs (`Adein_V1_workflow.docx`, `Adein Final stack.docx`) **retired** to `/docs/archive/` — they contradicted the deep-dives. The 11 deep-dives + the decision log are the sole source of truth. |
| **FR-2** | **V1 = 4 engines. Copilot dropped** (no API). V1.5 = 9 engines. Every "5 LLMs" reference should read "4 in V1". |
| **FR-3** | **Every tier holds ≥50–60% margin.** Old margin numbers were fiction — corrected in [[Cost Economics]]. |
| **FR-4** | 8 must-build cost optimizations — not optional. |
| **FR-5** | Attribution **demoted**, renamed "Visibility Trend Since You Shipped" → [[Tasks and Attribution]] |
| **FR-6** | Standard gets a **capped** recommender (3 opens/week, 3 rec types) → [[Pricing and Plans]] |
| **FR-7** | GA4 in V1; Shopify + Search Console V1.5. All optional, all free to us. |
| **FR-8** | Five formula bugs fixed (matrix single-cell, impact normalization, free-features query, freshness 14-day lag, schema/on-page dependency on audit) |
| **FR-9** | Product floor: billing, auth, domain verification — all now built ([[Launch Plan]]) |
| **FR-10** | Two decisions left open — see [[Open Questions]] |
| **FR-11** | Launch narrow to design partners → [[Launch Plan]] |
| **FR-12** | Narrow ICP is a **data** strategy; preserve structured samples forever → [[ICP and Positioning]] |
| **FR-13** | Honest timeline: narrow V1 = 6–8 weeks full-time |

## Marketing-site locks (2026-08-20)

| Decision | Rationale |
|---|---|
| adein.ai = `adein-lp-react`; `adein-website` = backend only | One UI codebase in the new design; the audit API/leads/crawler files stay where they were built |
| Every route prerendered (SSG) | A GEO company's site must be readable without JS; client-rendered React would have hidden the articles from the very engines we sell into |
| Dark theme default | Founder call |
| Real vendor logos for engines | Founder call (nominative use, simple-icons, inlined for CSP) |
| Demo form off the homepage → `/demo` | Single homepage ask (the free scan); demo path stays one click away via the teal nav button |
| **Screenshot + explicit go before any push** | Founder rule; push = production deploy |

## Content and Instagram locks (2026-08-22)

| Decision | Rationale |
|---|---|
| [[Instagram Creative Director]] governs all Instagram output | One brief above the format guides; only `preferences.md` outranks it |
| **Neutral foundation + one strategic accent**, colour = hierarchy not decoration | Founder brief. **Supersedes** the 2026-08-05 "vivid = saturated rotating gradients" lock — the gradient system was doing all the design work and shipped measurable contrast failures |
| Primary brand colour preserved: `#14e3d3` | Verified in `app/dashboard.css`; unchanged by the brief |
| Hard gate: **≥75/100** on ten axes, else rewrite | Founder brief; replaces "looks fine to me" as the ship test |
| Feed balance 40 editorial / 30 character / 20 culture / 10 product | Founder brief — the product must not dominate the feed |
| **Video generation paused; scripts and specs only** | Founder call 2026-08-22, pending a separate video-director brief. **The brief arrived 2026-08-25** (see Video locks below). Rendering stays paused; only the format was settled |
| **Adein the mascot stays; the cast changes** | Founder call 2026-08-22. **REVISITED 2026-08-25 → Adein speaks, sparingly** (see Video locks below); everything else stands. Adein = sphere, aperture, three orbiting dots, level ring, never speaks — drawn as deterministic SVG extending the existing `.om-*` mark, so it costs nothing and never goes off-model. No artwork exists on disk and none is needed. The Orbi-derived cast (Sandra, Marc, Megan, Brian) must **not** be reused — the brief bans copying characters |
| **Instagram cadence: 1 carousel (3–8 slides) + 3 stories per week** | Founder call 2026-08-22. Was 8–10 slides and 2–3 stories. Stories expire, so the carousel is the only grid tile — one per week |
| Carousel ships only at **zero measured render defects** | `assets/audit.mjs` gate; character counting was a guess and shipped a 2.97:1 hero stat |

## Video locks (2026-08-25)

The founder's video series plan, installed as `~/.claude/skills/cleraeo-video/SKILL.md`.
Full record: [[Video Series]].

| Decision | Rationale |
|---|---|
| **Format: 30-90s story world, default 45-60s.** Wednesday teaser 7-15s | Founder plan 2026-08-25. **Supersedes** the animated fake group chat at 90-180s that was reverse-engineered from the Orbi reels and held from 2026-08-22 |
| **Adein speaks, sparingly** | Founder plan 2026-08-25. **Reverses** the 2026-08-22 "never speaks" lock. Adein delivers the investigation trigger, the reveal or the final insight, and never dominates dialogue |
| Ordering is fixed: **story, then insight, then Adein, then CTA** | Founder plan §3 and §28. The single most repeated rule in the document |
| **One video teaches exactly one idea** | Founder plan §12. Prevents the AEO-plus-GEO-plus-citations explainer that reads as a SaaS explainer |
| Core cast of seven for month one; seven more held until 10-15 videos in | Founder plan §6.1 and §7. Recurring characters build the world; too many at once builds none |
| **The SEO Person is never made to look stupid** | Founder plan §6.3. The conflict is traditional search logic against AI-search reality. Our audience includes SEO professionals |
| **AI Answer is never goofy; the Competitor never speaks** | Founder plan §6.6 and §6.7. Humour comes from humans reacting to neutral output, not from a silly AI |
| Workflow gate: **5 scored story directions first, reject under 75**, founder selects, then script | Founder plan §14 and §15. Replaces writing a script straight from a topic |
| Package quality gate **80/100 minimum** | Founder plan §26 |
| Product claims come from `content/brand/product-truth.md` or are marked `[VERIFY PRODUCT CLAIM]` | Founder plan §22. Never invent features, integrations, customers, metrics or outcomes |
| **Rendering stays paused** | Unchanged from 2026-08-22. The plan produces scripts, shot lists and direction; no MP4s |

**Open, needs a founder call:** four scripts written on 2026-08-25 before the plan arrived (two
episodes, two teasers, for `the-76-8-split` and `the-purchase-coin-flip`) are in the retired
chat-thread format. Rewrite to the new format or retire them. Logged in [[Open Questions]].

## Project-level locks (P-series)

ICP and positioning (P1–P2) → [[ICP and Positioning]] · pricing (P3–P8) → [[Pricing and Plans]] ·
stack (P9–P17) → [[System Architecture]] · multi-tenancy on every table (P18) ·
blank vertical templates at V1 (P19) · cost target (P20, superseded by FR-3).

## Metric locks

All V-series, M-series, LM-series and TV-series decisions are summarised where they're used:
[[Visibility Score]] (formula, sampling, confidence, position parsing, W/W thresholds,
matrix rules) and [[Competitor Analysis]] (SoV, name matching, tie sort).

## How to use the log

- **Before designing a feature** — check for related locked decisions.
- **When someone asks "why X?"** — the rationale column is the answer.
- **When revisiting** — mark the row `REVISITED [date] → new choice`. **Never delete.**
- **After each significant change** — add the new locked decisions to the file, and note it in
  [[Change History]].

## Decisions made after the log was last updated

The log's own header says it was last updated after the LLM Matrix + Topic deep-dive, so
everything from the section-rebuild era onward lives in `docs/UI_Fixes.md` instead. Notable ones
now captured in this vault:

- Cannibalization ships **verdicts only, no actions** — the operator acts alone ([[Cannibalization]])
- Per-page drill-down parked; written-interpretation paragraph rejected as redundant ([[GEO Audit]])
- Prompts are a **portfolio**, not a settings list; Swap Advisor ships free ([[Prompt Portfolio]])
- Pricing shown as "on request" on the public site ([[Marketing Site]])
- Team invites, per-seat billing and real integrations explicitly **not built** ([[Workspace Hub]])

> These should be folded back into `DECISION_LOG.md` so it stops drifting. Logged in [[Open Questions]].

---
*Curated 2026-08-05 from `product-docs/docs/DECISION_LOG.md` + `docs/UI_Fixes.md`.*

## 2026-09-04 · Scan methodology, cadence and pricing (from dry run 1)
- **Scan becomes two-stage**: brand-blind generation, verbatim raw answer stored first, separate analysis. Old scan rows get a legacy score version and leave active dashboards. Rationale: calibration showed the primed prompt inflated ChatGPT mention rate 9/10 vs 2/10. ([[Dry Run 1 and Scan Redesign]])
- **Shared neutral answer bank + canonical prompt library per vertical** is the primary cost mechanism; custom prompts never enter the bank.
- **Cadence**: Standard weekly full scan; Pro every 3 days + daily watchlist pulse + implementation mode. Marketing copy must say "daily monitoring, full scan every 3 days".
- **Plans**: Standard $30 / 30 prompts, Pro $60 / 60 prompts, 4 engines both, Pro = recommendations + actionability. Prices locked only after the pilot measures real token usage.
- **Grounding**: ChatGPT, Perplexity, Gemini grounded; Claude model-only, labelled. Invented URLs are never shown as citations.
