# ClerAEO — Future Evolution Strategy

**Status: proposed strategy; not yet a locked product decision.**

ClerAEO starts as an evidence-backed AI visibility platform and evolves into a category
intelligence and software-led services business. The core loop is: capture real AI answers,
preserve evidence, identify repeated visibility gaps, diagnose the cause, recommend the best
action, route the work to ClerAEO or a specialist vendor, measure the outcome, and learn what
works by category.

## Trustworthy measurement foundation

The product foundation must be trustworthy measurement. For neutral buyer prompts, the AI engine
receives only the buyer question, market, language, and approved search settings. It must never
receive the customer’s brand, aliases, domain, competitors, or visibility-analysis instructions.
ClerAEO stores the complete raw answer and actual citations before a separate analysis step checks
whether a brand appeared, where it appeared, sentiment, competitors, and sources.

Branded comparison prompts are allowed but must be shown separately as **Brand Battle** and must
never affect the main **Discovery Visibility** score.

All results must be labelled clearly:

- **Verified:** a grounded response with provider-returned citations.
- **Model-only:** an answer without grounding or genuine citations.
- **Estimated:** modeled or inferred visibility rather than live evidence.
- **Legacy:** old primed scan data retained for history but excluded from active scores and reports.

## Measurement cadence and plans

**Standard** is $30/month with 30 prompts and four engines. It completes a full four-engine
measurement every seven days. The prompt set is divided into balanced daily batches of four to
five prompts per engine, so every prompt receives equal coverage during the weekly cycle.
Standard should promise a weekly visibility report, evidence for every answer, and monthly trend
analysis. Its current score is the latest completed weekly cycle; confirmed trend is based on
four completed cycles or 28 days.

**Pro** is $60/month with 60 prompts and four engines. It completes a full four-engine measurement
every three days. The prompt set is divided into three balanced daily batches of 20 prompts per
engine. Pro should promise daily visibility change detection with a complete four-engine
measurement every three days. Its current score is the latest completed three-day cycle, while
confirmed trends require at least three completed cycles and the product should also show a
28-day confidence view.

Daily batches create prompt-level signals, not a new full score. A signal may show that a brand
appeared or disappeared, position changed, a competitor appeared, sentiment changed, a citation
changed, or the answer changed materially. A single signal is an early warning only. A confirmed
opportunity requires the same pattern across two completed cycles or support from multiple engines.
Every significant signal should link to the actual previous and current answers as evidence.

## Recommendations and outcomes

Recommendations are the main Pro differentiator. ClerAEO should not generate a new recommendation
after every scan or daily signal. The flow should be:

`daily signal → repeated pattern across completed cycles → confirmed opportunity → evidence bundle
→ recommendation candidate → recommendation → implementation → outcome measurement`

Each recommendation should state the issue, evidence, affected prompts and engines, likely cause,
recommended action, priority, difficulty, expected timeline, success metric, and confidence.

Recommendation impact should be assessed at seven days for early signals, 14 days for preliminary
results, 28 days for reliable content or technical impact, and 28 to 56 days for citation or
authority outcomes. Outcome reporting should remain consistent with [[Tasks and Attribution]]:
observed movement is not proven causation.

## Cost and optimisation

The target Standard COGS is $5–7 per month, with a conservative cold-start range of $7–10. The
target Pro COGS is $20–25 per month, with a conservative cold-start range of $27–32. The main
cost is grounded answer generation, not separate analysis. Standard has roughly 480 engine
responses per month. Pro has roughly 2,400 engine responses per month. Final pricing and
guardrails must be decided after a real pilot measures provider cost, grounding cost, token usage,
analysis cost, and cache reuse. See [[Cost Economics]].

The biggest future cost optimisation is a shared neutral answer bank. The same neutral answer for
the same prompt, engine, market, language, search mode, model, and time window can be reused across
eligible brands. This only becomes valuable once ClerAEO has a canonical prompt library by
category. Bespoke prompts created separately for every brand will have low cache reuse.

Analysis should be parser-first: exact names, aliases, domains, citations, and list positions are
handled deterministically; cheap models handle ambiguity; stronger models are reserved for
complex recommendations and customer-facing [[Brief Generator|briefs]].

## Pilot sequence

The pilot should first build neutral generation, immutable raw-answer storage, separate analysis,
evidence labels, Discovery Visibility versus Brand Battle, Score Version V3, calibration tests,
safety tests, cost logging, and background-job support.

The pilot should use 20 brands on Pro configuration: 60 prompts, four engines, and a full scan
every three days for at least 14 days, preferably 21 to 28 days.

Shared answer caching, canonical category prompt libraries, rolling scheduler improvements,
advanced confidence modelling, recommendation triggers, and marketplace features should be
designed after pilot data is available. This sequencing is especially relevant to the current
[[Dry Run 1 and Scan Redesign]], which identified the need to remove brand-primed scans and
preserve raw evidence.

## Category intelligence and services

Long term, ClerAEO becomes a category intelligence system. It collects structured data on brands,
products, ingredients or claims, price bands, competitors, buyer intents, AI answers, citations,
content formats, recommendations, customer actions, vendors, and outcomes.

This enables insights such as which product attributes AI engines reward, which sources influence
recommendations, which competitors are gaining visibility, which buyer questions are growing, and
where content or citation gaps exist.

Once enough trustworthy category-specific outcome data exists, ClerAEO can predict likely
visibility changes, competitor momentum, emerging buyer intents, likely recommendation success,
expected cost and time-to-result, source opportunities, and service demand. This is a
category-specific prediction and recommendation system trained on real evidence and observed
outcomes—not AGI. ClerAEO can forecast visibility with its own data, but it can predict business
or product performance honestly only when customers connect commercial data such as Shopify,
GA4, Search Console, product feeds, reviews, or sales outcomes.

The services business is the larger revenue opportunity. SaaS is the onboarding, diagnosis,
evidence, intelligence, and measurement layer; services are the execution layer. ClerAEO should
begin with measurable services it can diagnose and verify: comparison-content briefs, schema and
technical fixes, product-feed optimisation, citation and source outreach, authority strategy,
claim-evidence improvements, and competitor comparison assets. It should not become a generic
marketplace for every service at the beginning.

The marketplace should evolve in stages:

1. ClerAEO delivers services internally or through tightly managed partners.
2. ClerAEO builds a curated network of content, technical, PR, product-feed, and category
   specialists.
3. ClerAEO becomes a performance-informed marketplace that can rank vendors by category
   expertise, price, speed, satisfaction, visibility lift, traffic or conversion impact, and
   repeat performance.

The long-term moat is the closed loop: AI answer evidence, category pattern, recommendation,
customer action, measured outcome, better prediction, and better service routing. A competitor
can copy a dashboard, but it is much harder to copy a longitudinal dataset showing which
visibility gaps matter, which actions work, how long they take, what they cost, and which providers
create the best outcomes by category.

---
*Saved from the founder-provided strategy text on 2026-09-05 via Codex. Strategy claims remain
proposed until verified against code, pilot data, and locked product decisions.*
