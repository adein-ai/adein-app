# Launch Plan

The strategy below came out of adversarial review (FR-11) and has not changed since.

## Launch narrow, not public

**Design partners, not self-serve.** Frame the ramp honestly: *"your data improves over two
weeks."* A public self-serve launch would put users on an empty dashboard during the exact
window where trials churn.

## Lead with the real edge

Market: **daily 4-engine tracking** + **per-LLM specific recommendations**. Both are real,
both are hard to copy.

**Do not market:** Reddit monitoring (V1.5, not built) or attribution-as-proof (deliberately
demoted — see [[Tasks and Attribution]]). Two of the four originally claimed moats aren't real
at V1; claiming them invites the one review that kills trust. See [[ICP and Positioning]].

## Front-load day-one value

The first session cannot be an empty "Collecting…" screen. Solved by:

- [[GEO Audit]] runs automatically at the end of [[Onboarding]] — real findings on day zero.
- Competitor weakness radar available immediately from the first scan.
- **Live first-scan feed** — the wait *is* the demo: real answers stream in as they land,
  green when mentioned, red when missed.
- Honest day-one banners: "scan N of 3", trends unlock at scan 3.

## Timeline reality (FR-13)

- **Narrow useful V1** — 6–8 weeks with one engineer + founder full-time, buying
  infrastructure (Supabase/Stripe) rather than building it.
- **Full V1 as originally specced** — 3–4 months; semi-full-time, 5–6 months.
- Coding tools help ~30–40% on boilerplate, not on the hard parts (scrapers, LLM tuning,
  multi-tenant edge cases).

Current position against that estimate: build is done; the gap to launch is dry run plus
external account setup. See [[Current Status]].

## Ship-blocker checklist (FR-9 — all now satisfied)

| Requirement | Status |
|---|---|
| Billing (Stripe subscriptions) | ✅ Built — [[Billing and Entitlements]] |
| Auth / user management | ✅ Supabase auth, RLS policies |
| Domain ownership verification | ✅ Built and hardened — [[Security Posture]] |

## Remaining gates before launch

1. `next build` green (marketing-site work is currently uncommitted and breaking it).
2. 5-brand dry run passes end to end, including the first live scan feed.
3. Stripe test-mode E2E: checkout → active → enforce → cancel → locked.
4. GA4 service account connected on at least one real property.
5. First five pilot customers selected — **still open**, see [[Open Questions]].

## Lead generation

The public `/ai-readiness` check is the lead magnet: no auth, nothing stored, static checks
only, zero LLM cost, rate-limited. It scored a real brand 46/100 with 16 AI crawlers blocked —
a strong conversion hook. Plus SEO content on cleraeoai.com — see [[Marketing Site]].

---
*Sources: `DECISION_LOG.md` (FR-9, FR-11, FR-13), `docs/UI_Fixes.md`, `docs/Feature Plans/LAUNCH_OUTREACH_AND_SEO_OPS.md`. Curated 2026-08-05.*
