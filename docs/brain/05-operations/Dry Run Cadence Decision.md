# Dry Run Cadence Decision

> **Superseded in part on 2026-09-27:** the dry run is now **7 brands x 25 prompts**, onboarding scan = Day 0, Gemini on the Bright Data collector, caps $20 per brand and **$140** fleet, about $95 expected. The cadence rules below (every other day, all prompts, all four engines, grant reason `dry-run` override) still apply. See [[Current Status]] 2026-09-27.

**Decision date:** 2026-09-18  
**Status:** founder direction finalised; implementation and production activation still pending.

> **Final Oxylabs decision:** Use the free trial for this run, provided the newly created account has its full 2,000-result allowance available. The schedule requires 1,260 ChatGPT results, leaving 740 results of headroom. Do not buy Oxylabs Micro solely for this six-brand dry run.

## Decision

Run the actual dry run directly: **6 brands, 7 full scan cycles over 14 calendar days**, on Days 0, 2, 4, 6, 8, 10 and 12. The prior two-brand pilot is removed because the founder has already completed the relevant scan validation.

Every dry-run cycle scans **every approved prompt** for that brand across the four V1 engines: ChatGPT, Gemini, Perplexity and Claude. There are no rolling daily prompt slices, no Standard-plan quota, and no customer-facing paid-plan cadence during the dry run.

## Terms that must not be confused

| Term | Decision |
|---|---|
| Worker heartbeat | Run the visibility tick every 5 minutes. It advances queued work, receives/polls collector results, expires late work and raises alerts. It does **not** itself create extra scans. |
| Dry-run scan cadence | One complete four-engine scan every other calendar day. |
| Customer plan cadence | Unchanged: normal plan limits remain product behaviour, not dry-run behaviour. |
| Fresh check | Manual diagnostic only. It never changes the published dry-run measurement. |

## Timing

- The scheduler creates the day's work from **06:00 UTC (11:30 IST)**.
- The 5-minute heartbeat must remain active while a collector run is open; collector results expire after 30 minutes without completion/polling.
- The Oxylabs callback may complete a result sooner, but the heartbeat remains the recovery path.
- Do not start Day 0 until the restored Oxylabs account has passed one controlled ChatGPT scan and the heartbeat has been verified in production.

## Spend guardrails

- Latest observed 30-prompt, four-engine run: **$2.2101**. It returned only 23 of 30 Claude answers, so it is not a safe maximum.
- Measured full-delivery rate: **about $2.45 per full four-engine, 30-prompt scan per brand**. The **$2.60** figure is a deliberately conservative planning reserve, not the expected cost.
- The $2.45 fully-loaded scan rate includes about $0.045 of Oxylabs use. That is useful for unit economics, but it is **not cash spend** while the free 2,000-result allowance covers the run.
- Expected API cash spend: 6 brands × 7 cycles × ($2.45 − $0.045) = **about $100.55**. Conservative operating reserve: 6 × 7 × $2.60 = **$109.20**.

| Per brand, for the whole 14-day dry run | Expected | Conservative reserve |
|---|---:|---:|
| Seven complete four-engine scans | $17.15 fully-loaded / **$16.76 cash** | $18.20 |
| Oxylabs trial results (1,260 of 2,000) | $0 | $0 |
| **Total cash cost per brand** | **$16.76** | **$18.20** |

- Set the app-enforced dry-run **variable-usage** cap to **$20 per brand** and the fleet ceiling to **$120** before Day 0. Reserve **$120 total cash** ($20 per brand); it covers the $109.20 conservative operating reserve with a small buffer. The limit is a safety circuit-breaker, not the expected cost.
- Oxylabs result arithmetic: a 30-prompt ChatGPT scan consumes 30 results; 6 brands × 7 cycles × 30 prompts = **1,260 results**. The free trial has **740 results of headroom**, or 710 after the one 30-prompt controlled collector check.
- Do not run a paid scan merely to test this decision; renew Oxylabs and complete the controlled collector check first.

## Day 0 and ongoing stop conditions

Before Day 0, confirm one controlled ChatGPT collector scan succeeds after the new Oxylabs credentials are installed. During the run, pause the campaign and fix the measurement path if any of these occur:

- any required engine is unavailable or stores results incorrectly;
- per-engine parse success drops below 95%;
- a completed or failed run leaves a stranded budget hold;
- the dashboard or captured report shows missing or fabricated values; or
- measured spend or timing exceeds the limits above.

## Implementation required before activation

The current scheduler applies normal plan cadence: Standard refreshes prompt slices every 7 days and Pro every 3 days. It cannot yet perform this dry-run rule exactly. Add a dry-run-only override, selected only for an entitlement whose grant reason begins with `dry-run`:

- cadence: 2 days;
- prompt selection: all approved prompts on each cadence day;
- engines: all four V1 engines;
- normal customer plans: unchanged;
- campaign pause, per-brand cap and fleet ceiling: enforced before submitting a batch.

Verify the override with unit tests and a two-brand non-production run before enabling it in production.

## Why this is the decision

The earlier redesign decision set a Pro-style full scan every 3 days with a daily watchlist pulse. The final dry-run decision is a complete scan every other day: it gives seven comparable observations in 14 days, keeps the six-brand cash exposure near $100, and avoids building a daily-pulse feature solely for the test. The 5-minute worker heartbeat is infrastructure, not a promise of daily scanning.

## Sources

- [[Current Status]] — earlier founder direction: 10 brands, 7 alternate-day scans and four engines; superseded here by the six-brand decision.
- [[Dry Run 1 and Scan Redesign]] — methodology, engine and measurement rules.
- [[Visibility Tick Scheduling]] — 5-minute worker requirement and 30-minute collector deadline.
- `dry-run/PLAN-20-brand-dry-run.md` — earlier 20-brand plan, retained as historical planning input rather than the current cadence.
