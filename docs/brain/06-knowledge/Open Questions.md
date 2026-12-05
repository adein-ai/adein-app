# Open Questions

## 2026-10-09: Recommendation Quality V2, before shipping

1. Brief generator fix (see [[Risks]] 2026-10-09). Founder wants it first in the next session.
2. "N untracked brands" card: show the real count and filter retailers. Needs the founder's go.
3. Independent second-pass review of the "no holding / Early signal" change (verification rule); not run yet.
4. Rerun tsc, tests, eslint and build on the combined tree (the founder's team edits the same branch).
5. Then, each on an explicit go: commit and push to origin, apply migrations `20261008120000` and `20261009120000`, fresh-start preview then `--apply --confirm-count=N`, deploy after a screenshot.
6. Is Onlinesurvey.ai's GA4 connected? Needed to report AI traffic against a baseline.

## 2026-09-11: before the dry run

1. **Oxylabs callback vs polling.** Can ChatGPT results arrive through an Oxylabs callback URL
   instead of the tick polling every 5 minutes? The founder is confirming with their team. This
   decides the tick cadence.
2. **Spend cap reset.** Does the $10 per-brand cap reset only when the founder presses Reset, or
   also on the 1st of each month?
3. **Did a paid tick run on 2026-09-11?** Unverified. The read-only check is in the handoff.
4. **Dot & Key's market** is `US` from the migration default, but it is an India brand. Which
   market should it scan?

## 2026-09-08 — raised by the scoring rebuild

- **Competitor aliases have no home in the schema.** The analysis stage accepts competitor
  aliases and applies the same evidence gate to them as to the target, but `competitors` stores
  only `company_name`, so in production every competitor is matched on its name alone. A
  competitor whose name is an ordinary word is therefore matched more loosely than the customer's
  own brand. Needs a column and an editor, or the plumbing should be removed as dead.
- **A collection-method switch silently shrinks the window.** `splitSeries` keeps one method per
  engine, so when an engine moves between the collector and the API mid-window the losing rows
  leave the denominator with no notice on screen. The verification check catches it when the
  headline moves ten points, and not otherwise.
- **Is 0.3 the right smoothing parameter?** Chosen for a roughly three-publication response, never
  fitted against our own series. The founder's validation test is the first chance to check it.


## 2026-09-08 — Scoring and noise follow-up

Raised by [[Scan v3 Scoring and Noise]]. Check the first item before trusting any trend line.

- **Does the read model actually aggregate the full 28-day window, or surface the latest slice?**
  This decides whether the headline is a ~360-answer figure (±5 pts) or a ~24-answer one (±20 pts),
  and therefore whether week-over-week movement can be reported at all. Read-only check, do it first.
- **Does `sovPct` guard the zero-roster case?** If not, an unseeded workspace shows 100% SoV. The
  3-competitor onboarding minimum fixes it going forward, but existing workspaces need checking.
- **`api_fallback` policy.** Fallback answers sit outside the headline denominator. In this data
  Dot & Key's were 0 mentions of 19, so excluding them inflates the headline. Recommendation is to
  keep them excluded and print the count alongside. Not ruled.
- **Onboarding method confound, still unresolved.** Onboarding is API-only, scheduled is hybrid, so a
  customer's first number and their week-two number come from different instruments (Dot & Key: 41
  then 19.6). Recommendation is to match onboarding to the scheduled method. Not ruled.
- **Does the reciprocal-rank result hold beyond 3 replicate pairs?** The 3.6x noise reduction is
  measured but thin. The dry run should confirm it before it ships.
- **Where does the unreproducible 61% figure come from?** Codex could not derive it from the selected
  API baseline, which is 12/24 = 50%. Needs its source run and filter identified.
- **Dry-run scale.** The founder wants Pro-like standards (80 prompts). Standard customers get 30, so
  Pro's precision must not be reported as Standard's; compute Standard's error bars separately.

## 2026-09-07 — Scan v3 verification follow-up

- The stale `recommendations/` mirror and topic-filter indeterminate asymmetry remain decisions from `dry-run/scan-v3-handoff/vault-open-items.md`.
- Standard plus Claude is now tested with real APIs and Claude Batch in two countries. AI Overviews, AI Mode and Copilot remain outside this scope.
- Actual vendor billing reconciliation against the 20% gate remains unavailable from the current credentials; token-based ledger estimates are not invoices.
- Hosted webhook delivery and the final two-theme/two-viewport screenshots remain unverified. The Mac locked during browser verification.


Decisions that are genuinely not made. Move an item to [[Decision Log]] when it's answered —
don't leave it here as a ghost.

## Blocking or near-blocking

| # | Question | Context |
|---|---|---|
| 1 | **4 engines or 5?** Copilot is dropped by FR-2 but present in the UI and in marketing copy. | → [[Contradictions]] #1 |
| 2 | **Prompt quota: 15/30 or 20/40?** Code says 20/40; pricing docs say 15/30. Public pricing copy depends on this. | → [[Pricing and Plans]] |
| 3 | **First five pilot customers** — who? Open since the planning era. | → [[Launch Plan]] |
| 4 | **Founder discount for the first five** — grandfather Pro at $29? | Never decided |
| 19 | **How many engines may CONTENT name?** Distinct from #1, which is about the UI. The free readiness scan covers seven; V1 monitoring covers four (FR-2, Copilot dropped). The content system and the carousel spec say "seven named engines" unconditionally, and the dry-run deck uses seven twice in a way that reads as *measured monitoring*, which V1 cannot do. Likely resolution: seven for the scan and for category education, four for anything describing repeated measurement, until V1.5. Until ruled, a seven-engine measurement claim in a carousel is a blocker. | -> [[Orbital Abstraction Visual System]], [[Product Overview]] |
| 20 | **Carousel length: 3 to 8, or 7 to 9?** Founder ruling #18 (2026-08-22) says a carousel is **3 to 8 slides**. [[Content Agent]] sections 23 to 28 say **7 to 9**. The dry-run deck was built at **9**, which is outside the founder range. The overlap is 7 to 8; the skill now defaults there until this is ruled. | -> [[Instagram Creative Director]], [[Orbital Abstraction Visual System]] |
| 21 | **The four off-format video scripts.** Two episodes and two teasers were written on 2026-08-25 (`content/drafts/the-76-8-split/video/`, `content/drafts/the-purchase-coin-flip/video/`) in the animated chat-thread format, hours before the founder's video plan replaced that format with the 30-90s story world. Their insights, evidence and captions are still good; the scripts are not. Rewrite to the new format, or retire them and start from the 5-direction workflow? | -> [[Video Series]] |
| 5 | ~~**Hard paywall, or a time-boxed trial?**~~ **Answered 2026-12-05: two free scans (day 0 + day 7), then pay; read-only after. → [[Decision Log]].** [[Pricing and Plans]] locks "no self-serve trial". ClayHog, Otterly and Peec all run free trials; ClayHog's is 7 days with no card. Raised 2026-08-09 by the ClayHog study — the single biggest top-of-funnel gap we have. 2026-11-19: researched with a recommendation in [[Competitor Trials and First-Scan Cost 2026-11]]. | → [[Competitive Landscape]] |
*(Resolved 2026-08-09: **#15 — ClayHog's €29 plan DOES include Claude** — confirmed by founder
screenshots of the in-app pricing modal; all 5 models at every slider point. The "Claude at $29
vs €299" claim is retired permanently. → [[Competitive Landscape]])*

*(Resolved 2026-08-05: the `auth-server.ts` JWT fallback is fixed — verified in code. → [[Security Posture]])*

*(Resolved 2026-08-22, both raised and answered the same day: **#17 — Adein the mascot stays,
the cast changes.** Adein is drawn as deterministic SVG (sphere, aperture, three orbiting dots,
level ring, never speaks); no artwork exists on disk and none is needed. The Orbi-derived names
must not be reused. **#18 — Instagram cadence is 1 carousel (3–8 slides) + 3 stories per week.**
→ [[Decision Log]], [[Instagram Creative Director]])*

## Product

| # | Question | Context |
|---|---|---|
| 6 | **Google Ads MCC account: who owns it, and when does it start?** Flagged in FR-10 as a critical-path external dependency with **no owner**. Approval takes days–weeks, so it must start well before the volume anchor is wanted. | → [[Prompt Intelligence]] |
| 7 | **Prompt surface count** — how many discovery candidates to show. FR-10 says decide with the engineer. | → [[Prompt Intelligence]] |
| 8 | **Replacement for "See, fix and improve"** — rejected as not catchy, no replacement chosen. | → [[Marketing Site]] |
| 9 | **Studio and Agency tiers** are "Contact us" with no self-serve path. Intentional for launch — but for how long? | → [[Pricing and Plans]] |

## Engineering

| # | Question | Context |
|---|---|---|
| 10 | **Port or delete `services/api`?** | → [[Contradictions]] #7 |
| 11 | **Merge `feature/v1-chunks` into `main`?** Both branches exist on origin; `main` is far behind. What is the release branch strategy? | → [[Current Status]] |
| 12 | **Commit author email** — commits use `shuklatejanshu@gmail.com`; the founder raised `iamtejanshu@gmail.com`. Cosmetic, but decide once. | — |
| 16 | **A standalone Adein agent, outside Claude Code.** Raised 2026-08-13: run the dailies *and* the pre-launch dry runs from a long-lived agent on a local model plus the Claude API, rather than from interactive sessions. Unresolved — scope (all dailies vs dry runs only), where it runs, and what it costs. | → [[Maintenance Runbook]], [[Launch Plan]] |

## Knowledge hygiene

| # | Question | Context |
|---|---|---|
| 13 | Should `DECISION_LOG.md` be back-filled with post-July decisions, or does this vault become the decision home? | → [[Decision Log]] |
| 14 | Archive `PROJECT_MEMORY.md`? It actively misleads if read as current. | → [[Contradictions]] #8 |

---
*Compiled 2026-08-05.*


## Added 2026-09-07 (scan v3 build)

- **Founder setup before v3 can run in production:** `BRIGHT_DATA_SERP_ZONE` (create a SERP zone for AI Overviews), `BRIGHT_DATA_WEBHOOK_SECRET`, `VISIBILITY_CANARY_WORKSPACE_ID` (a system workspace with a placeholder brand profile), https `NEXT_PUBLIC_APP_URL`, Vercel Pro, Supabase Pro, raised OpenAI/Anthropic rate tiers, Stripe add-on prices. Names only; values in `.env.local`.
- **Grounded Claude cost is 2 to 3x the plan estimate** (about $0.045 direct, $0.027 batch per answer vs $0.015 to $0.02). Standard add-on still clears at about $3.50 a month against $9; Pro COGS rises by a few dollars. Confirm the plan numbers in [[Pricing Discussion]] section 9 before launch.
- **Copilot collector returns no country field**, so its location is labelled "vendor default location". Decide whether that is acceptable for the Pro add-on copy.
- **Onboarding first scan:** the legacy first-scan claim was removed with the legacy path; on v3 the first scan currently goes through Run Now and counts against the on-demand quota (review finding L9/S17). The fix pass should make the first batch of a workspace `kind: onboarding` (quota exempt, retryable).
