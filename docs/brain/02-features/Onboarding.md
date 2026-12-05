# Onboarding

**Purpose:** get a brand from signup to a populated dashboard with as little typing as possible,
and make the wait for the first scan feel like the product working rather than a loading screen.

**User problem:** every competitor asks the user to know their own prompts, competitors and
positioning up front. An SME founder doesn't. So the AI fills it in and the user edits.

## The flow

1. **Your brand** — name + URL → Analyze → AI fills description, industry, aliases as editable
   chips. Competitors prefetch in parallel.
2. **Competitors** — AI-suggested cards, ✕ to remove, + Add manual. Prompts prefetch on mount.
3. **Prompts** — topic-grouped, pre-checked to quota, "N/20 selected" → **Start tracking** →
   save + first scan + dashboard. ⚠️ *Corrected 2026-08-16:* `onboarding/complete` never fired
   the scan itself — the client fires `/api/scans/run-now` separately, and until the fix batch
   that call 402'd for every new workspace (no entitlements row) with the error swallowed.
   Since `fix/batch-2026-08-15`: the first scan is free (zero-scans workspace bypasses the
   entitlement gate) and the failure is surfaced. The `runGeoAudit` fire-and-forget in
   `onboarding/complete` was deleted — it had never once succeeded (fails closed on
   `domain_not_verified`). Goals expanded 5 → 7 (+ "Buyer Questions", "Citation Building").
   ⚠️ *Corrected 2026-12-05:* between 2026-11-19 and 2026-12-05 the onboarding scan 402'd again for
   every unpaid workspace (gated on `access.active`) and the dashboard opened behind a full-screen
   paywall. Now the onboarding scan is free trial scan 1 for every workspace, a day-7 re-check is
   free scan 2, and the dashboard stays readable. See [[Billing and Entitlements]].
4. **Optional verify** — "Step 4 of 4 · Optional": real DNS TXT + meta-tag records, always skippable.

**Progressive disclosure:** step 1 shows one question; answering reveals the next
(name → website → goal pills → Analyze). Reveals are **sticky** — editing an earlier answer
can never retract a later field.

**Goal routing:** the goal chosen in step 1 decides where the dashboard opens —
Brand Awareness → Overview · More Sales → [[Recommendation Engine|Recommendations]] ·
Reputation → [[Mentions]] · Competitor Tracking → [[Competitor Analysis]] ·
SEO/Content → [[Sources and Citations]]. Plus a dismissible "Set up for your goal" bar.

**Skip-ahead:** dashed fast-lane strips on steps 2 and 3 accept all AI suggestions in one click.

## The live first-scan feed ⭐

The wait *is* the demo. A transient `scan_live_events` table receives one row per answer as it
lands (fire-and-forget — it can never fail the scan); the kickoff screen polls every 3s and
renders real cards: **green = mentioned, with rank; red = missed.** This replaced six fake
stage messages. Events are cleared on persist *and* on crash.

**Honest success screen** — "What to expect, honestly": baseline today, trends unlock at scan 3,
scans are manual (weekly recommended). Explicit "Watch my scan live →" instead of an auto-redirect.

## Mechanics

- Quotas: Standard 20 / Pro 40 prompts (`lib/plan.ts`), enforced server-side everywhere.
- Resume via sessionStorage key `cleraeo.onboarding.v1`.
- Fires a first [[GEO Audit]] (best-effort) and queues a [[Prompt Intelligence]] discovery run.
- Seeds the [[Brief Generator]] Brand Kit products from the onboarding description.
- Cost ~$0.03–0.05 per onboarding (Haiku for profile/competitors, Sonnet for prompts).

## Design

Shares the app's design system — `app/onboarding/layout.tsx` wraps the flow in ThemeProvider +
dashboard.css, so onboarding is dark-by-default on the same tokens. Brand mark with an orbit ring
that turns at rest and speeds up while analysing. See [[Design System]].

## Code paths

`app/onboarding/*` · `app/api/onboarding/{complete,suggest-brand-profile,suggest-competitors,suggest-prompts}` ·
`lib/onboarding.ts` · `lib/onboarding-suggestions.ts` · `lib/plan.ts` · `app/api/workspace/scan-live`

## Verification

3 rounds of adversarial review to the [[Verification Standard]]. Notable finds, all fixed:

- **HIGH** single-character brand names ("K") were a silent dead end — gate was `length > 1`.
- **HIGH** primary-button ink failed AA over the dark end of its gradient; new `--warn-on-soft` token.
- **MEDIUM** importing dashboard.css flattened every button to 16px/400 (CSS specificity bleed).
- **MEDIUM** re-analysing a different brand kept the previous brand's competitors and prompts.
- **MEDIUM** a transient `/api/workspace/me` failure wiped saved wizard progress.
- **HIGH** goal routing sent every user *away* from the only tab that rendered the live feed.

`tsc` + tests + `next build` green. Live-verified in both themes, all steps.
**Not yet proven:** the live feed end-to-end on a real paid scan — deferred to the 5-brand dry run.

## Screenshots

![[mocks-onb-live-stream.png]]
![[mocks-onb-success.png]]
![[mocks-onb-goal-routing.png]]
![[mocks-onb-skip.png]]
![[mocks-onb-verify.png]]
![[mocks-onb-free-audit.png]]

## Market question (2026-08-10)

Step 1 now asks **"Where are your customers?"** (required, after goal) — 9 options in
`MARKET_OPTIONS` (`app/onboarding/state.ts`). Flow: BrandStep select → wizard state →
`/api/onboarding/complete` → **`brand_profiles.metadata.market`** (jsonb — deliberately no
migration) → injected into both `suggestCompetitors` and `suggestPrompts` so competitor and
prompt suggestions are anchored to the brand's real market, local brands first.

Why: the ClayHog teardown (2026-08-09) confirmed their brand object stores no market at all and
defaults every query to the US — for an Indian D2C brand it missed Mamaearth and suggested
globals. One onboarding question is the cheapest structural exploit of that gap. Market-aware
*engine sampling* (not just suggestions) is the follow-up — not yet built.

![[mocks-clayhog-market-question.png]]

---
*Sources: `onboarding/README.md`, `docs/UI_Fixes.md` (2026-07-28, 08-02, 08-03). Curated 2026-08-05; market question added 2026-08-10.*
