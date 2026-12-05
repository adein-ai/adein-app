# Pricing and Plans

## Tiers

| Tier | Price/mo | Brands | Recommender | Status in product |
|---|---|---|---|---|
| Standard | $29 | 1 | **Capped** (see below) | Live, Stripe price configured |
| Pro | $59 | 1 | Full | Live, Stripe price configured |
| Studio | $149 | 5 | Full | "Contact us" — not self-serve |
| Agency | $299 | 10 | Full | "Contact us" — not self-serve |
| Enterprise | Custom | 20+ | Full + SLA | Not built |

India pricing via Stripe `currency_options`: ₹2,400 (Standard) / ₹4,900 (Pro).
All tiers get daily refresh and all bundled engines — no per-engine add-ons, deliberately
avoiding Otterly's add-on trap. Enforcement lives in [[Billing and Entitlements]].

## Prompt quotas

⚠️ **Two different numbers exist in the documents.** The planning docs say 15 (Standard) /
30 (Pro); the shipped code (`lib/plan.ts`) uses **20 / 40**. The code is what customers
experience. Logged in [[Contradictions]] — needs a founder decision before pricing copy is final.

## What Standard does and doesn't get

Standard was originally specced with **no** recommender; that was overturned (FR-6). It now
has a **capped** one:

- **3 scorecard opens per week** (Pro: 10), Monday-UTC reset
- Only **3 rec types**: content gap, on-page rewrite, schema fix
- Critical opportunities (impact ≥ 80) open **free**, outside the quota

Pro-only upgrade drivers: per-LLM recommendations, competitor prompt mining, cannibalization,
freshness decay. This split is the main upgrade lever.

## Other enforced quotas

Prompts per brand · weekly scorecard opens · audits per month · briefs per month. Each meter
in [[Workspace Hub]] counts from the same table that enforces it — a deliberate honesty rule,
after an earlier version displayed limits it never enforced. Unknown counts render "—", never 0.

## Trials and paywall

> **Superseded 2026-12-05:** a self-serve free trial of two scans (onboarding + day 7) now exists, then read-only until paid. See [[Decision Log]] and [[Billing and Entitlements]].

~~**Hard paywall. No self-serve trial.**~~ The only trial path is a backend-granted manual pilot
entitlement (SQL in the billing README), used for pilot customers. Access precedence:
paid > manual trial > grace > locked.

## Margin rule (locked)

**Every tier holds a 50–60% margin minimum.** Willing to raise prices to hold it. The margins
only exist *after* the cost optimizations are built — see [[Cost Economics]], where the
originally published margin numbers are corrected.

---
*Sources: `DECISION_LOG.md` (P3–P8, FR-3, FR-6), `billing/README.md`, `lib/plan.ts`. Curated 2026-08-05.*
