# UI Fixes — Section-by-Section Pass (started 2026-07-26)

Running log of UI changes agreed during the live review sessions. One section at a time;
each item gets checked off when deployed and verified in both themes.
Screen context: primary review on a 34-inch ultrawide — every fix must be checked at
~1440px AND ultrawide width.

## Visibility section (current)

- [x] 1. **Orbit chips must revolve.** The engine chips (ChatGPT, Claude, …) were static;
  they now revolve slowly around the dotted orbit circle (60s per revolution, text stays
  upright, phase-spaced evenly). Paused under `prefers-reduced-motion` (chips hold their
  phase positions).
- [x] 2. **Remove the "(±6%)" margin** from the AI Visibility Score card headline. The
  confidence margin stays available in the tooltip/subtitle data, but the headline shows
  the clean score only.
- [x] 3. **Sentiment 0 → "Neutral".** The radar table/detail now prints "Neutral" when the
  brand's sentiment component is 0 (answers neutral in tone), instead of a misleading 0.
  Calculation documented below. Competitor sentiment/position stays N/A → moved to
  Backend Fixes.
- [x] 4. **Prompt Analysis → "Prompt performance".** Rebuilt under full design authority
  (2026-07-27): one row per prompt with per-engine score bars, weakest-first, By-topic
  toggle, best position, sentiment verdict, competitor chips; full answers + evidence in
  a slide-in drawer. Zero dead space.
- [x] 6. **Visibility matrix → design-board option 12a.** Replaced the flat heat-cell grid
  with 12a: engine columns headed by icon tiles (the 8a presence-bar signs), brand rows
  with a YOU chip, cells as proportional bars (deeper teal + longer bar = stronger), tone
  ramp legend, horizontal scroll as brands grow.
- [x] 5. **Explain the score calculation** — documented below and in chat.

## Spacing (global, pending)
- [ ] Content max-width cap (~1440–1520px) so ultrawide doesn't stretch cards
- [ ] Density pass: card padding 22→18px, section gaps tightened
- [ ] Wide-screen 3-column grid tiers instead of stretched 2-column

## ⭐ REASON EVERYTHING (final pass — user asked to be reminded)

Before launch, every number in the app must explain itself — competitive research
(2026-07-26) showed our formula is top-of-market but the *explanation layer* is the gap:
- [ ] Score-breakdown strip under the Visibility hero — **design approved 2026-07-26**
  (mock: 3 components in a row — Mentioned % of answers · Avg position → pts · Engine
  coverage — each with its weight beneath, + one formula line with a "how we calculate"
  link). ~20–30 min build; components may need exposing on the dashboard payload.
  Do with the rest of this section at the end.
- [ ] Info tooltip on every metric stating its formula in one sentence (we publish our
  weights openly — trust differentiator; no competitor does)
- [ ] Same treatment for SoV, per-prompt scores, presence bars, site-health score
- [ ] Consistent windows/labels so no two numbers appear to contradict (pairs with B3)
- [ ] "Day N/3" cold-start badge: visible tooltip ("Early data — figures settle after 3
  days of scans"), not just hover title

## Backend Fixes (do LAST, after all UI sections are done)

- [x] **B1. Competitor position + sentiment.** Parser now extracts per-competitor rank +
  tone per answer (`competitors` → objects), stored in `scan_prompt_results.competitor_details`
  (migration 20260727153000); the radar computes competitor Position/Sentiment from these.
  Populates on scans run after this fix; older scans stay N/A.
- [x] **B2. Per-prompt score granularity.** New blend in `computePromptScore`: mentioned
  base 45 + rank term (35/position; unknown rank 10) + sentiment (pos 20/neutral 10/neg 0).
  #1 positive=100 · #1 neutral=90 · #2 neutral=73 · unranked=65 · absent=0.
- [x] **B3. FIXED — root cause found.** Headline's llmCoverage counted all 5 roster
  platforms while only 2 are connected (2/5=40% dragged 99.6→87.6). `getTrackedPlatforms()`
  now returns enabled platforms only. Headline now sits between the engine chips.
- [x] **B4. Daily KPI history.** New `daily_kpi_snapshots` table (rank, SoV, citations,
  brand mentions per day; migration 20260727150000) written at scan completion — KPI
  sparklines can light up as history accumulates.
- [x] **Dedup check (Otterly-style):** verified — one sample row per prompt-platform-scan,
  mention is boolean per answer, so multi-mention answers cannot inflate counts.

## Competitors section (done 2026-07-27, full authority)
- [x] Verdict strip (#N of tracked · SoV · biggest-threat chip / all-clear)
- [x] Prompts They Win (rival rank vs yours per engine; latest scan)
- [x] Head-to-head (scoreline, avg position, tone, SoV, engine duel bars, why-they-win)
- [x] Citation share (you vs competitor domains vs other)
- [x] Old text gap lists removed; leaderboard + detected brands kept
- Movement charts/alerts + content intelligence + gap simulator → V1.5 (parking lot)

## Mentions + Traffic sections (done 2026-07-27, full authority, 2 verification rounds)
- [x] Mentions: tone-split verdict header, presence/engine/tone filter rails, "Without you"
  absent view, brand (teal+bold) vs competitor (dashed) highlighting, brand deduped from
  competitor lists, longest-name-first + word-boundary matching
- [x] Traffic: renamed from AI Insights; connected verdict strip; GA4 landing-pages query
  (server-side AI-source filter); "Where AI visitors land"; undercounting honesty card;
  distinct states for not-connected / no-access / bad-property / api-error / load-failure;
  stale-cache crash guarded; dead disabled controls removed
- Verification: logic agent 6 confirmed + UI agent 7 confirmed (2 overlapping) → all fixed;
  round-2 re-verify: all VERIFIED + 2 residuals fixed. tsc/tests/build green.

## Sources + Actions hub + Workspace hub (done 2026-07-27 morning run, brief-driven)
- [x] Sources: verdict strip (domains · own-site share), Domains to Win + QuickTask,
  competitor-owned tags (platform-host-guarded, exact-host bypass), per-source prompt
  drill (keyboard-accessible), tokenized mix ramp, honest brand-found % (owned excluded),
  honest top-20 scope note. 8 adversarial findings fixed + round-2 residuals.
- [x] Opportunities: verdict strip (open · weekly quota · locked · highest impact)
- [x] Tasks: verdict strip with attribution proof line (avg pp lift, all-view only,
  "so far" honesty); origin chips
- [x] Prompts: quota verdict (loading-gated) + pointer to Prompt performance
- [x] Site Health: verdict strip (tier-colored score · counts · top fix; honest on
  restored audits w/o persisted issues); Issues: severity chips + QuickTask per issue
  (origin section "site-health")
- [x] Workspace: Integrations engine tiles driven by real server platform state,
  GA4/Reddit cards; Brand kit completeness ring; Team tokenized

## QuickTask system (2026-07-27)
- [x] Popup task creation from losing prompts / absent answers / weak engines /
  domains-to-win / audit issues; fixed-position popup; server dedupe on origin
  signature (open tasks only — recurrences re-raisable); origin chips in Tasks;
  same lifecycle + day-28/60 attribution. E2E verified.

## Recommendations / KSE (done 2026-07-27 evening, 2 verification rounds)
- [x] Detectors 9+10 (citation_win by source class, prompt_winback w/ covered-set dedupe);
  offsite_action; KNOWLEDGE_ASSETS menu (3 V1 + 15 roadmap, extensible)
- [x] Hook-number verdict (+X pts over unique prompts, tooltip-documented, honest zero
  fallback) + measured track-record pill
- [x] This Week's Plan hero cards (A) · Impact×Effort quadrant · brief lead-first skim ·
  Proof section w/ ship-marker sparklines · Authority filter
- [x] SECURITY: weekly-opens quota now enforced server-side (payload redaction) + API
  guard against unlocking redacted cards directly; brief framings for new types;
  per-class citation dedupKeys
- Verification: round-1 8 confirmed → fixed; round-2 all VERIFIED + 3 residuals → fixed

## Later sections (order agreed)
Prompts (awaiting A/B/C/D pick) → Competitors → Recommendations → Mentions → Tasks →
Sources/Traffic → Workspace tabs.

---

## Notes

### How the Visibility Score is calculated (corrected, from lib/visibility/scoring.ts)
The score is a **weighted composite over the selected window** (all eligible answers from
every scan in the last 7/30/90 days):

    score = 0.5 × mentionRate + 0.3 × positionQuality + 0.2 × llmCoverage

- **mentionRate** — answers mentioning the brand ÷ all eligible answers × 100
- **positionQuality** — average of `100 / position` over mentioned answers
  (rank 1 = 100, rank 2 = 50, rank 3 = 33…)
- **llmCoverage** — engines with ≥1 mention ÷ tracked engines × 100

Per-engine chip scores are the same composite computed on that engine's slice. Because
the headline pools the whole window (including older, weaker scans) while chips reflect
their engine's slice, the headline can sit below every chip — see Backend Fix B3.
The former `(±N%)` was the sampling margin from `computeConfidence()`; still computed
for the confidence tier, no longer displayed.

### How sentiment is calculated
Each scanned answer gets a per-answer sentiment label (`positive` / `neutral` / `negative`)
from the answer parser, stored on `scan_prompt_results.sentiment`. The radar's sentiment
component converts these to points (sentimentPoints ÷ 30-point scale); when every answer
is neutral — the norm for factual list-style AI answers — the component is 0 and the UI
now says **"Neutral"** rather than 0.

### Why position/sentiment are 0 or N/A
- **Your brand**: position = average rank of the brand within answers that mention it;
  sentiment comes from the per-answer parser output (`scan_prompt_results.sentiment`).
  Sentiment shows 0 on the radar when answers are overwhelmingly "neutral" (breakdown
  sentimentPoints ≈ 0) — common for factual list-style AI answers.
- **Competitors**: the pipeline only stores position/sentiment context for the *tracked
  brand's* mention rows, not per-competitor, so the radar deliberately renders N/A for
  competitor position/sentiment (CompetitorRadarCard note). Fixing it for real means the
  parser extracting per-competitor rank + tone per answer — a scan-pipeline change, not a
  UI one.

## 2026-07-28 — Prompts section: Prompt Portfolio (Tracked tab rebuilt)
- Reframe: prompts are a portfolio of 20 slots, not a settings list. Verdict strip
  (earning/weak/dead split + segbar + pills), graded capsules (A/B/C/D with the exact
  rule in tooltip + expanded detail), real engine icon chips (connected engines only,
  absent = outline/strikethrough), avg rank, per-scan trend spark (nulls render as
  gaps — never fake a trend), journey-on-expand with per-engine results + two-step
  Remove. Quota footer reframed ("Swap Advisor keeps every slot working").
- DEAL-BREAKER (free, no competitor has it): Swap Advisor — pairs a dead-weight
  prompt (0 mentions across last 3 scans) with the top pending Discover candidate;
  one-click atomic-ish swap (delete→add with compensating restore), honesty note
  about history. HubSpot suggests additions from paid volume data; we suggest
  upgrades from the user's own performance data.
- Grade rules: A = mentioned on every scanned engine, avg rank ≤3 · B = mentioned on
  most engines or avg rank ≤5 · C = weak/absent-latest · D = 0 mentions in all of the
  last 3 scans (cold start <3 scans: no D, no Swap Advisor).
- New: lib/prompt-portfolio.ts, /api/workspace/prompts/portfolio, swap action on
  /api/workspace/prompts, swapWorkspacePrompt (compensating restore, same-text guard),
  ilike wildcard escaping in addWorkspacePrompt.
- Adversarial rounds: logic agent 14 findings, UI agent 12 findings — all confirmed
  items fixed (B-rule mismatch, spark gap honesty, ilike wildcards, compensation
  error surfacing, swap-card staleness, aria-controls, absent-chip contrast,
  responsive verdict/quota, ultrawide cap 1560px, echip hex→tokens, two-step Remove).
  Round-2 re-verify: 8/8 PASS, zero open defects. tsc + tests + next build green.
- Costly (parked V1.5/V2): true search-volume data behind suggestions (HubSpot-style,
  licensed datasets).

## 2026-07-28 — Site Health section (full treatment)
- Verdict strip: sentence verdict tiered by score + issue counts + Top-fix with QuickTask.
- Dimensions: weakest-first ordering + "−N pts" deduction badges (from scoreDrivers, tooltip explains).
- NEW Pages card: per-page audit results (previously computed but never shown) — weakest first,
  "cited page" flags (our differentiator vs standalone audit tools: we know what AI cites),
  QuickTask on pages <70; honest fallback for restored audits (per-page data not persisted).
- Robots matrix: sub-verdict ("N of M AI crawlers blocked — a blocked crawler can never cite you"),
  QuickTask on blocked bots. llms.txt card unchanged (already honest + download).
- Issues tab: verdict strip (total/critical/cited-costs-you-directly), priority-grouped fix list
  (25/group with honest "showing X of N"), cited-page tooltip.
- Error honesty: domain_not_verified now maps to plain copy pointing to Workspace → Brand.
- Adversarial round 1: 3 confirmed (fabricated zeros on restored audits; silent truncation
  mismatch; null score painted red) — all fixed. Round 2: 4/4 PASS, no new defects.
  tsc + tests + build green. Mock (E2E domain unverified, live audit blocked): docs/mocks-site-health.png
- Costly (parked): scheduled audit alerts (V1.5 triggers), JS-rendered crawling, competitor site audits.

## 2026-07-28 — Site Health round 2 (user review fixes)
- BUG FIX: "Needs attention" + "Open issues" were empty on restored audits. Root cause:
  issues were never persisted; page detail was persisted but never restored. Fixed:
  migration 20260728010000 adds geo_audits.issues (null = not recorded, never fake zero);
  runner persists issues; shared storedToResult (audit-shared.ts) restores issues + pages
  from DB; Needs attention derives top-3 weak dimensions (<70) from stored scores so it
  is never empty; Issues tab now restores across sessions too (with honest note for
  pre-migration audits). Verified live: cold reload shows full 127-issue audit.
- Robots table: 16px gap between matched rule and the Task button.
- Verified live on real Minimalist audit (74.2, issues persisted: 127).

## 2026-07-28 — Site Health round 3 (Searchable-style fix list + user polish)
- Issues tab: findings grouped by RULE (127 findings → 12 fixes). Rule row = title,
  affected-page count, cited count, effort·impact, ONE Task button (extreme right),
  recommendation + why, expandable affected-pages list (per-page recommendation shown
  when it differs, e.g. entity naming). Rules spanning priorities (cited escalation)
  render once at their highest priority so group counts always sum to the verdict.
  Verdict: "12 fixes cover all 127 findings", number colored by criticality.
- Priority highlighting: colored left borders per group (red/amber), exec-summary
  Open issues shows only non-zero counts in color, green all-clear line, zeros hidden.
- Pages card: top 5 weakest + "+ Show all N pages" toggle (was 15 fixed).
- Verdict: weakest dimension folded in ("Freshness is your weakest point (40/100)").
- Robots table: Task button on the extreme right of the rule cell.
- Adversarial check: 1 confirmed bug (priority-split rules) fixed; per-page rec
  variance handled; tsc clean. Decisions logged: per-page drill-down parked
  (analyst feature, persona is operator); written-interpretation paragraph rejected
  (redundant with verdict+badges); competitor auto-discovery mock awaiting user go.

## 2026-07-28 — Cannibalization verdicts (option 1, no actions)
- Each pair now gets an automated verdict from stored page data: stake line
  ("AI cites both for <prompt> — authority is split"), Keep-vs-Redirect duel
  (green/red cards with score + cited facts), plain-English why. Both-strong
  pairs get an amber differentiate verdict. No copy-paste snippet, no pathway,
  no Task button per user decision — user acts on their own. Snippets/briefs
  and site-write automation logged for later (V2 / Cler Agent).
- Winner logic deterministic: higher audit score; near-ties broken by cited
  status; close + both cited → differentiate; unscored pages → honest re-run note.

## 2026-07-28 — Workspace hub (Brand · Team · Billing · Integrations)
**Brand** — was a bare Brand Kit form. Now: 3-point readiness verdict; editable
Identity (name/website/industry/description); **Also known as** alias editor and
Other domains editor (aliases drive mention detection — a missing alias silently
undercounts your score, and they were previously frozen at onboarding with NO UI);
**Domain ownership card** (DNS TXT + meta tag + Verify) — the API existed but had no
UI anywhere, while our own audit error told users to "verify in Workspace → Brand";
Brand Kit collapses to filled/unfilled pills with "+ Edit all 8 fields".
**Team** — replaced the "coming soon" stub with the real member list (seat verdict,
role, join date, you-badge) and an honest statement of what invites need (email
delivery) instead of a promise.
**Billing** — plan verdict strip; usage METERS replace static limits: prompts,
weekly scorecard opens, audits/month, briefs/month, each counted from the table
that enforces the quota (unknown counts render "—", never 0).
**Integrations** — verdict, Copilot tile added (5 engines, matching the "all 5 LLMs"
promise), GA4 outage state distinguished from "not configured", roadmap row
(Search Console / Shopify / Slack / Webhooks) marked honestly as not built.

### Backend / security (found by adversarial agents, all fixed)
- **HIGH: domain-verification bypass.** Verification was a boolean flag, so any path
  that rewrote website_url without clearing it kept the proof — including
  re-submitting /api/onboarding/complete, which then fires an audit immediately.
  Fix: verification is now bound to a HOST (`domain_verified_host`, migration
  20260730120000). isDomainVerified compares stored host vs current host and FAILS
  CLOSED on error. Onboarding also resets on host change (defence in depth).
- **HIGH: TOCTOU race** — verifyDomain wrote the flag unconditionally after slow
  network checks; a concurrent PATCH could rebind it to an unproven domain. Fix:
  update guarded by `.eq("website_url", checkedUrl)` + row-count check.
- **Dishonest meters** — audit/brief limits were displayed but never enforced
  (requireEntitlement ignored its capability arg). Now enforced monthly from the
  same tables the meters count, fail-open if the count can't be read, and cached
  brief reads are served BEFORE the gate so re-opening a brief never 402s.
- Brand PATCH: host-compare (no pointless re-verify on http→https), 404 on
  zero-row update, 500/404 on read failure, non-string list items rejected,
  non-array payload rejected instead of wiping the list, surrogate-safe truncation.
- **Migration ordering bug caught in round 2**: the host migration originally sorted
  BEFORE the migration creating domain_verified_at — would have broken every fresh
  DB and left legacy rows permanently stuck. Renumbered to 20260730120000.
- Client: per-source load failures no longer render a fabricated verdict; concurrent
  chip writes can't drop entries; chip saves no longer discard unsaved identity edits;
  entitlement messages shown instead of raw codes; billing "Confirming…" now ends
  with real advice; sticky billing error cleared on success.
- A11y/contrast: new `--accent-on-soft` token (accent-on-accent-soft failed AA in both
  themes), 24px chip targets + focus-visible, aria-labels on the three
  placeholder-only inputs, role="status" on save/verify messages, email truncation,
  roadmap rationale visible instead of hover-only. `.dash-card-header.has-action` is
  scoped so the base column layout (title/sub as direct children) is untouched.

Verification: logic+security agent (17 findings) and UI agent (38 findings) → all
confirmed items fixed → round-2 agent: 8/8 PASS + 5 new defects found and fixed.
tsc + 10/10 tests + next build green. Live-verified both themes; security fix
proven live (switching website → 403 domain_not_verified on audit).

### Costly → parked (NOT built)
- Team invites/roles/multi-brand: needs transactional email (Resend) + invite tokens
  + role enforcement — V1.5/Studio-Agency plans.
- Per-seat billing, usage-based pricing: Stripe metering work.
- Real integrations (Search Console, Shopify, Slack, Webhooks): each is an OAuth app
  + sync worker; listed as roadmap only.

## 2026-07-28 — Onboarding redesign (premium feel, progressive reveal)
Problem: onboarding had its OWN stylesheet with hardcoded light colours — it looked
like a different product from the dashboard, and everything appeared at once.

- **Same design system as the app**: new app/onboarding/layout.tsx wraps the flow in
  ThemeProvider + dashboard.css, so onboarding is dark-by-default on the same tokens.
  styles.module.css fully rewritten to tokens (zero hardcoded colours except the
  deliberate #04211e ink used on accent fills).
- **Brand mark with orbit ring** above the card; the ring turns slowly at rest and
  speeds up while analysing/fetching/saving — motion that reports state.
- **Progressive disclosure** (the ask): step 1 shows one question; answering reveals
  the next (name → website → goal pills → Analyze). Reveals are STICKY — editing an
  earlier answer can never retract a later field.
- Softer motion everywhere: card rise-in, per-step slide, filling progress bar,
  pop-in chips/ticks, button lift+press. All neutralised under prefers-reduced-motion
  (including delays).
- Warmer per-step copy; analysis milestones now tick one at a time with a live
  spinner and a "still working" note past the last one instead of looking frozen.

### Verification (3 rounds)
Logic agent: 10 findings. UI agent: 21 findings. Round-2: 9/9 PASS + 8 new defects.
All confirmed items fixed, including:
- **HIGH** single-character brand names ("K", "V") were a silent dead end — the
  website field never appeared, with no error. Gate was length>1; now >0 + sticky.
- **HIGH** primary button ink failed AA over the dark end of its gradient; warn copy
  (the "we couldn't read your site" banner) was the least readable text on screen —
  new --warn-on-soft token in both themes, gradient narrowed (now ≥5.9:1 everywhere).
- **MEDIUM** CSS bleed introduced by importing dashboard.css: `.dashboard-page
  button,input,select { font: inherit }` (0,1,1) silently flattened every button to
  16px/400. Added a scoped (0,2,0) specificity guard block.
- **MEDIUM** re-analysing a different brand kept the previous brand's competitors and
  prompts (workspace created with mismatched data) — identity generation token now
  discards in-flight responses and resets derived state.
- **MEDIUM** a transient /api/workspace/me failure wiped saved wizard progress.
- A11y: radiogroup name + arrow-key roving tabstop, aria-labels on the 4
  placeholder-only inputs, single pre-mounted live region, 24px chip targets,
  :has() fallback class, focus-visible on all controls, autoFocus no longer steals
  focus on Back.
tsc + 10/10 tests + next build green. Verified live in dark and light, all 3 steps.

## 2026-08-02 — Onboarding upgrades: goal routing, skip-ahead, public AI-readiness check
- **Goal routing (#5)**: the goal picked in step 1 now decides where the dashboard
  opens (Brand Awareness→Overview, More Sales→Recommendations, Reputation→Mentions,
  Competitor Tracking→Competitors, SEO/Content→Sources) + dismissible "Set up for
  your goal" bar on the dashboard (localStorage-persisted dismissal).
- **Skip-ahead (#6)**: dashed fast-lane strips on steps 2 and 3 — one click accepts
  the AI suggestions ("Looks good — skip ahead →" / "…start my scan →").
- **Public AI-readiness check (#8)**: /ai-readiness — the lead magnet for the
  website. No auth, nothing stored, static checks only (zero LLM cost): home + up
  to 4 internal pages, llms.txt, robots AI-bot matrix, schema, structure, freshness.
  Rate-limited 5/hour/IP + 300/hour global. Upsell card → /auth?next=/onboarding.
  Live-tested: beminimalist.co scored 46 (16 AI crawlers blocked — true and a
  strong conversion hook), SSRF probe rejected, redirects followed safely.
- **SECURITY (found by adversarial round, fixed at the root)**: safeFetch rewritten
  onto node http(s) with the connection PINNED to the pre-validated IP — closes the
  DNS-rebinding TOCTOU that fetch()'s independent re-resolution left open, for every
  consumer (crawl, page-check, domain verification, discovery). Response bodies
  capped at 3MB (memory-DoS), idle + total-duration timeouts (drip-feed), truncated
  bodies no longer pass as complete 200s, timeout classification preserved.
- Also fixed: finish() double-submit guard (duplicate workspace + scan), goal route
  used a non-existent tab id. x-real-ip trust documented as platform-set (Vercel).
- Rounds: adversarial (5 confirmed) → fixed → round-2 (3 PASS + 3 new low) → fixed.
  tsc + tests + build green. Live-verified: API (normal/SSRF/redirect), page render,
  goal bar on dashboard.

## 2026-08-03 — Final fixes batch (onboarding #1–4 · ultrawide · reason-everything)
**#1 Live first-scan feed** — the wait IS the demo now. New transient
scan_live_events table (migration 20260803120000); onResult callback threaded
through openai/anthropic → run-platform-scan → scan → run-workspace-scan, emitting
one row per answer (fire-and-forget, can never fail the scan); auth-scoped
/api/workspace/scan-live; kickoff wait polls every 3s and renders the feed —
green mentioned cards with rank, red missed cards — replacing the six fake stage
messages once real answers land. Events cleared on persist AND on crash (finally).
**#2 Honest success screen** — "What to expect — honestly": baseline today, trends
unlock at scan 3, scans are manual (weekly recommended). Explicit "Watch my scan
live →" instead of a 3.2s auto-redirect.
**#3 Day-one banners** — baseline banner (scan N of 3 + unlock chip) and amber
stale-data banner (>7 days + Run now button) on the dashboard; goal bar yields so
banners never stack three-high.
**#4 Optional verify step** — post-completion "Step 4 of 4 · Optional" with real
DNS TXT + meta-tag records and an always-available Skip.
**Ultrawide** — .dash-main children capped at 1560px and centered (34" fix).
**Reason-everything** — breakdown strip on Visibility ("Why this score: 100
Mentioned ×0.5 · 94 Position ×0.3 · 100 Engine coverage ×0.2 = 98.2") fed by the
REAL headline components + weight constants (not the stale per-scan breakdown);
strip hidden under platform filters (it explains only the composite); per-part
tooltips with the exact arithmetic; KPI formula tooltips on Overview (Visibility/
Rank/Citations/SoV); Day N/3 tooltip added where missing (two already had them).
**Verification** — adversarial round: 7 confirmed findings, ALL fixed — including
HIGH: goal routing sent every user AWAY from the only tab that rendered the live
feed (renderContent now short-circuits to the kickoff wait on every section);
reload-on-success losing kickoff (gate redirect now carries kickoff=1); feed
flicker at completion (empty polls don't clear a populated feed); crashed scans
stranding ghost events; strip-vs-filter contradiction; 1dp component rounding.
Round-2 agent died mid-run (API error); its checklist was completed manually —
renderContent hoisting/order verified safe, TabStrip placement verified, poll
cleanup verified. tsc green on our files; tests 10/10. NOTE: full end-to-end feed
proof deferred to the 5-brand test's first scan (user declined a paid test scan).
NOTE: a separate marketing-site work-in-progress (glossary/compare/pricing pages)
exists uncommitted in this tree with a TS error (missing
app/components/site/glossary module) — excluded from this commit, will fail
`next build` until that session finishes.
