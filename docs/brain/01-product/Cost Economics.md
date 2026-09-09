# Cost Economics

## 2026-09-09 — measured per-engine costs on the production path (supersedes the API-only model below)

The 2026-09-06 benchmark measured all four engines on their APIs. ChatGPT now collects through
Oxylabs, which changes the picture substantially. All figures below are measured, not modelled.

| Engine | Path | Cost per answer | Notes |
|---|---|---|---|
| ChatGPT | **Oxylabs collector** | **~$0.0015** | $0.045 per 30-prompt round. Was $0.0364 on the API |
| Perplexity | API | ~$0.0053 | |
| Gemini | API | ~$0.0225 | |
| Claude (grounded) | API direct | **~$0.052** | The dominant line item |

**Per 30-prompt round:** 3 engines ~$1.06; 4 engines with grounded Claude ~$2.45. Claude is a
**2.3x multiplier** on round cost and adds no wall-clock time, because it finishes in ~64s while
ChatGPT's collector is still running at ~146s.

**Per brand per month at Pro scale** (80 prompts, ~10 refreshes):

| | Cost |
|---|---|
| ChatGPT + Gemini + Perplexity | ~$28 |
| **Grounded Claude alone** | **~$126** |

Grounded Claude is **82% of per-brand LLM cost**. This is the economic case behind selling it as an
add-on rather than bundling it — see [[Pricing and Plans]].

**Moving ChatGPT to Oxylabs cut its cost ~24x** ($0.0364 -> ~$0.0015 per answer) while being
marginally faster and returning more data: roughly twice the citations, plus shopping products the
API does not return at all.

**Analysis (Haiku)** remains a meaningful line at roughly 20-25% of round cost; it was 47% before
ChatGPT's generation cost fell.


## The correction that matters

The original margin table (Standard $5.50 cost / 81% margin) was **wrong** — an adversarial
review called it fiction. These are the corrected numbers (FR-3):

| Tier | Revenue | Real cost UNOPTIMIZED | After optimizations | Margin after |
|---|---|---|---|---|
| Standard (1 brand × 15, 1 sample/day) | $29 | ~$11 | ~$4–5 | ~84% |
| Pro (1 × 30, 2 samples/day) | $59 | ~$22–24 | ~$10–11 | ~81% |
| Studio (5 brands) | $149 | ~$110–120 ⚠️ 20–33% | ~$47 | ~68% |
| Agency (10 brands) | $299 | ~$220–240 ⚠️ 20–36% | ~$82 | ~73% |

**The critical point:** good margins exist *only after* the optimizations below are built.
Ship without them and Studio/Agency run near break-even. They are must-build, not nice-to-have.

> ⚠️ `docs/costing/EXPENDITURES.md` still carries the old 81%/75%/50%/50% table under
> "Reference — per-brand running economics". That table is **stale** — this note supersedes it.
> Logged in [[Contradictions]].

## Must-build cost optimizations (locked, FR-4)

1. **Batch API** on ChatGPT/Gemini/Claude sampling — 50% off, ~$6.50/brand saved (Pro).
2. **Perplexity 1 sample/day, not 2** — its $5/1k flat fee can't be batched or discounted;
   frequency is the only lever. ~$4.50/brand saved.
3. **Standard tier 1 sample/day** (display-heavy, capped recommender). ~$5/brand saved.
4. **Route internal classification to Haiku** (briefs stay Sonnet).
5. **Cap sampling output ~400 tokens** + truncation-retry guard.
6. **Self-host Playwright** for audit crawling; paid scraping only for Copilot in V1.5.
7. **Do not count prompt caching as a saving** on sampling — it does almost nothing on short
   prompts. (It *is* real for [[Brief Generator]], where the boilerplate is ~2,090 tokens.)
8. **Single crawl + single embedding per content hash**, deduped across [[GEO Audit]],
   [[Cannibalization]] and [[Prompt Intelligence]].

Cross-customer sample dedup is deferred to V1.5 (mainly a Studio/Agency benefit).

## Per-feature running cost (as built)

| Feature | Running cost |
|---|---|
| [[Onboarding]] | ~$0.03–0.05 per onboarding (Haiku + Sonnet suggestions) |
| [[GEO Audit]] | ~$0.03 per audit (10 entity checks + embeddings) |
| [[Brief Generator]] | ~$0.009–0.02 per brief · ~$0.35–0.50/brand/month · hard cap $2/workspace/month |
| [[Prompt Intelligence]] | ~$0.05–0.08/brand/month (weekly run + embeddings + occasional scrapes) |
| [[Competitor Analysis]], [[Sources and Citations]], [[Recommendation Engine]], [[Tasks and Attribution]], [[AI Insights and Traffic]] | **$0** — pure computation, no LLM |
| [[Billing and Entitlements]] | Stripe fees only (2.9% + 30¢ intl / ~2% India) |
| Public `/ai-readiness` | $0 — static checks, no LLM, rate-limited |

Most of the product costs nothing to run. The cost is concentrated in sampling (the scan
pipeline) plus briefs.

## Build effort to date

~155–165 hours across 10 costed features, ~$0.05 total one-time spend (live test calls).
Per-feature breakdown in `docs/costing/EXPENDITURES.md`.

## The costing rule

**Every feature updates `docs/costing/EXPENDITURES.md` in the same session** — build effort,
one-time cost, running cost, and the grand total recalculated. This is a standing rule; see
[[START-HERE]].

---
*Sources: `DECISION_LOG.md` (FR-3, FR-4), `docs/costing/EXPENDITURES.md`, feature READMEs. Curated 2026-08-05.*
