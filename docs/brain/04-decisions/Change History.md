# Change History

Newest first. The running detail lives in `docs/UI_Fixes.md`; this is the readable timeline.
**Add a dated entry here whenever substantial work lands** — see [[START-HERE]].

---

## 2026-08-20 — New-design marketing site LIVE on cleraeoai.com; old UI retired
The Claude Design handoff (homepage light+dark, pricing, resources, free scan) was implemented as
a React/Vite site (`cleraeo-lp-react`) and took over **cleraeoai.com** the same day. Then the
rest of the site was rebuilt in the new design too — 17 articles, 22 glossary terms, privacy,
terms, a `/demo` page, and the **real GEO audit at `/scan`** against the existing API — with
**every route prerendered to static HTML** (titles, meta, canonicals, Article/FAQPage/DefinedTerm
JSON-LD) so crawlers and answer engines get full content. `cleraeo-website` was cut down to
**backend only** (APIs, robots/sitemap/llms.txt, healthcheck). Details: [[Marketing LP React Site]].

**Founder decisions:** dark default · real engine logos instead of dots · demo form off the
homepage into `/demo`, teal nav button · "seeded demo workspace" captions and "NOT A GUARANTEE"
removed. **New working rule:** screenshot + explicit go before any push (push = deploy).

**Verified:** 23-check healthcheck green post-move; `npm audit` 0; CSP/XFO/nosniff/HSTS live;
weekly `npm audit` workflow + Dependabot alerts added on both repos. Vercel gotcha recorded
(Hobby blocks deploys from unknown commit authors).

---

## 2026-08-15/16 — The 12-item fix batch (branch `fix/batch-2026-08-15`, IN PROGRESS)
Full local test of client onboarding exposed that **every self-serve signup dead-ended**: the
first scan 402'd (no entitlements row) with the error swallowed by `void …catch(() => {})`, the
GEO audit silently failed the same way, and the client landed on a 404 dashboard behind a
paywall whose only button throws (no Stripe keys). Recon + implementation ran across 63 files.

**Locked decisions:** D1 first scan free (zero-scans workspace bypasses entitlement; no trial
rows) · D2 quadrant = Visibility × **Position Strength**, not sentiment (sentiment pipeline is
unusable: parseSentiment conflates "neutral" with "absent", workspace-data hardcodes it,
visibility_samples.sentiment never written) · D3 SCORE_VERSION_V2 bumped; delete of 24
fabricated `scan_platform_scores` rows (perplexity/gemini/copilot, prompt_count=0) approved
but **not yet run** · D4 brand is "ClerAEO", orbital mark everywhere (Sidebar's letter "C"
replaced) · D5 goals 5 → 7 (+ "Buyer Questions" → Prompts, "Citation Building" → Sources).

**Shipped in the batch:** first-scan-free in run-now · no more fabricated 0.00 platform rows ·
honest engine roster threaded through KICKOFF_STAGES / Overview / Matrix / Topbar /
Integrations · BillingPanel's false "all 5 AI platforms" claim fixed · /auth redesigned into
the token layer (dark default, orbital mark) · VisibilityQuadrant replaces the competitor
radar · prompt portfolio sorts descending · Battleground "+N more" expands in place ·
discovery stale-lock reclaim + tri-state Reddit · Promise.all in getUserPrimaryWorkspace
(~1.3s off every authenticated route) · onboarding's always-failing runGeoAudit call deleted.

**Verification:** adversarial pass (5 lenses, 3 refuters per finding) → 71 raw, **29 confirmed
/ 42 refuted**. 10 HIGH were mostly regressions in the new quadrant data path (mixed metrics
brand-vs-competitor, fabricated 0 position strength, truncated top-5 competitor source,
score_version filter orphaning sample history, first-scan-free race). **2 of 10 HIGH fixed**
when the session ended. Resume point: `HANDOFF-fix-batch.md` at repo root.

**Vault corrections found live:** build was green (not broken as Current Status said), branch
was `feature/clayhog-exploits` (not design-8b), onboarding never fired a scan from
`onboarding/complete` (the note's "save + first scan" was wrong — it was a separate gated
client call). ⚠️ tree also carries ~106 pre-existing uncommitted marketing files; the batch is
not yet committed. → [[Onboarding]], [[Current Status]]

## 2026-08-14 — Competitive intelligence curated for re-audit, not for re-reading
No product code. Second pass the same day, on the founder's call that the vault holds ClerAEO
material only and that consumed competitive detail is not worth keeping.

- **Versioned what the vault points at.** The ClayHog folder — master teardown, UI/UX teardown
  and **both audit prompts** — was untracked, so the vault told readers to open a file that a
  fresh clone would not have. Same for the Searchable and HubSpot AEO teardowns, which existed
  as a single copy in the unversioned `~/Claude Code/ClerAEO/docs/`. All now in the repo, with
  Searchable's 47 app screenshots, because the teardown and frame log reference them by name.
- **Rewrote the ClayHog section around re-audit.** Four findings marked *consumed* (shipped
  2026-08-10, pointer to the feature note, do not re-derive). The rest became a dated **live
  baseline table** — the surface a later pass diffs against — plus a re-audit procedure and a
  trigger: reports/alerts shipping, a pricing change, or every ~3 months.
- **Dropped deliberately:** their transient defects as of 08-09. Real then, useless as a
  baseline, and no decision hangs on them.
- The audit prompts are the reason a re-audit is cheap. Tracking them was the point.

---

## 2026-08-14 — Vault backfill, and a stop-the-line finding
No product code. This file had gone four days without an entry, so 08-10 → 08-14 was
reconstructed from git and session transcripts. Two things surfaced:

- 🔴 **102 code files (826+/610−) are sitting uncommitted on `feature/clayhog-exploits`** —
  the entire body of work the 2026-08-10 entry below describes as *shipped*. It is verified
  (tsc, 13/13 tests, build) but unversioned, on no branch history, in no diff. A stray
  `checkout` or `stash` loses it. **Commit before anything else.** → [[Risks]]
- The marketing site shipped **eleven commits on 08-10 → 08-12** that this vault had no record
  of, in the separate `cleraeo-website` repo. Recorded below. → [[Marketing Site]]
- New open question #16: a standalone ClerAEO agent running outside Claude Code, on a local
  model plus the Claude API, to own the dailies and the dry runs. → [[Open Questions]]

Working practice adopted the same day: the founder updates this vault **on request** ("update
the vault"), mid-session or at the end, and the update is not finished until it is committed.
No automation, by choice. Sessions are cleared rather than resumed — a resumed 900k-token
session costs roughly 13× a fresh one on its first message alone.

---

## 2026-08-12 — Vault correction: where rate-limit state lives
Two claims on [[Marketing Site]] were wrong and have been fixed. The live marketing site uses
the **durable** `rateLimitShared()` limiter, not an in-process one, and its rows live in the
`ycgzmcqzgkpupfjjqfbz` — the same database as everything else. The trap is the *display names*:
the project shown as "Rusty29-Pipelined's Project" is the real one, and the project shown as
"ClerAEO" (`znhtousavyecdkkuooys`) is unused and has no limiter table at all. Verified by
reading a live throttled row while unblocking the founder's own IP. Also recorded: blocked requests increment
the counter (an IP reached 33 against a limit of 10 by retrying), and the window is fixed to
the top of the hour rather than rolling.

---

## 2026-08-11 — Marketing site: competitor comparison pages removed
Founder instruction: "remove the competitor head to head. We want to preach and educate, not
the competition head on — we will end up inviting our customers to them." Deleted `/compare`,
its four `[slug]` pages, `compare-data.ts`, the "ClerAEO AI vs the field" block on Resources,
both footer links and the sitemap entries. `/compare` 404s in production and no page on the
site names a competitor. Same pass: pricing plan cards fixed in light mode (the featured price
used a white→teal gradient that vanished on the light card), learn cards to a 2+2 grid, and the
`llms.txt` footer link hidden while the file itself keeps serving — it is a live GEO signal for
our own domain and the exact thing we tell customers to ship.

---

## 2026-08-12 — Marketing site: narrative rework, engine rail, one type scale
`cleraeo-website` (separate repo, `main`, pushed). The founder review on 08-11 drove the hero
iterations; they landed here.

- **Hero** — NEW badge and eyebrow dropped, headline lowered, explanation presented as an
  engine "answer block" with four chips left of centre. The sentence now names all three jobs:
  track, fix, measure. A rail pinned to the hero foot lists all seven engines from the shared
  `ENGINES` config, so it cannot drift from the pricing page. Scrolls under 1100px, hidden
  under 720px.
- **"Why now" band** between hero and product story: Gartner stat, what ClerAEO does, who it is
  for, and a link into the GEO explainer.
- **Presence section** leads with "This is what your buyer sees." and shows a real sample
  ChatGPT answer naming competitors ahead of you, with rank, share of voice, sentiment and
  sources. "Track, fix and report" replaced by "Three steps. Then proof." — what happens after
  signup, which a first-time visitor needs before the screen names mean anything.
- **Particle stage** — the middle shape is a weighted cube instead of a galaxy, and the signal
  dot bounces off its six walls firing the same impact ripple as the orb. Morph is anchored to
  section offsets rather than raw scroll, so inserting a band no longer shifts every shape.
- **Type** — five competing display clamps (119/105/104/140/104px) collapsed into two tokens,
  10% smaller, shared line-height. Mobile's four extra clamps collapsed to one per tier.
- **Light mode** — invisible text fixed via a per-element pixel audit (MOST POPULAR badge, the
  inline-styled pricing heading, small uppercase mono now a deeper teal).
- **Free audit limit raised 5 → 10 per IP per hour.** The scan is pure static analysis of the
  target's own files, so there is no LLM cost and function usage is the only real ceiling; five
  turned away an agency checking a handful of client domains in one sitting. The 300/hour
  global abuse cap is unchanged.

---

## 2026-08-10 — Marketing site: explanatory homepage, evidence pills, learn hub
`cleraeo-website`, seven commits. Explanatory homepage rebuild, evidence pills, a 50-chip hero
pool that reshuffles on every page load, the learn hub, and the compare-SEO page. Founder
review pass: seven copy and layout changes, testimonial names swapped to non-Indian
placeholders, testimonials now name their companies, badge moved back inside the card, and the
invisible pricing CTAs fixed with real plan-card hierarchy. The email-a-copy promise was
dropped — the gate collects, it does not send. The health check now runs every 12 hours.

---

## 2026-08-10 — ClayHog exploits + UI steals shipped
Branch `feature/clayhog-exploits`. Built the three structural exploits and two approved UI
steals from the 2026-08-09 ClayHog teardown. `tsc` clean, 13/13 tests, `next build` green.

- **Market-aware onboarding** — "Where are your customers?" (required) in Step 1; stored in
  `brand_profiles.metadata.market` (**no migration**); injected into competitor + prompt
  suggestions. → [[Onboarding]]
- **Brand-sanity net** — `lib/brand-sanity.ts` + tests; generic terms/ingredients can no longer
  enter competitor suggestions or detected-brand chips. → [[Competitor Analysis]]
- **Invisible-prompt callout** — honest verdict + "See what to fix →" into Recommendations.
  → [[Prompt Portfolio]]
- **Narrated loaders** — `NarratedLoading.tsx` on Run-now scan + brief generation.
- **Informative topic filter** — real visibility % per topic in the Topbar dropdown (null ≠ zero).
- Founder decisions recorded: formula-tooltips steal **declined**; branded-404 pending explain.
- **Same day, copy + loader pass (founder request):** all em dashes removed from user-facing
  copy (634→0 in live surfaces; comma/period/colon instead; data-placeholder "—" for missing
  values deliberately KEPT, null ≠ zero) and a no-em-dash rule added to all 5 LLM system
  prompts that produce user-visible text (brief boilerplate rule 13b, 3 onboarding suggestion
  prompts, geo-audit entity check). Loading circles replaced with the **website's orbital
  logo**, ported as `app/components/OrbitMark.tsx` (same SVG as cleraeo-website's
  `SiteChrome.OrbitMark`, tokens-only colors, `durationSeconds` prop: 9s calm / 1.6s working) —
  used in both onboarding spinners and the BrandMark analyze loader; spin keyframes in
  dashboard.css. tsc + 13/13 tests + build re-verified green.

---

## 2026-08-09 — ClayHog competitive study: full master teardown
No code. Studied ClayHog (clayhog.com, ex-GeoNudge, ~7 mo live, bootstrapped) across four
sources: public site, two in-app browser-agent teardowns on a legitimate trial (brand: Pilgrim),
and 19 founder screenshots. Output: **`product-docs/docs/Competitive Intelligence/ClayHog/
ClayHog_MASTER_Competitor_Teardown_2026-08-09.md`** (Peec format) + UI/UX teardown file with
measured design tokens.

- **Attribution absence CONFIRMED twice** — their loop ends at Storyblok publish; our moat holds.
- **"Claude at $29 vs €299" wedge RETIRED** — in-app pricing is one credit slider with all 5
  models at every point (€29/10k→€299/100k, Agency €599). Public page is stale. [[Open Questions]]
  #15 resolved; [[Competitive Landscape]] carries the final retraction.
- Confirmed exploits: no brand-level market field (US-default sampling), ~40% competitor-detection
  precision for India (ingredients listed as brands), credit-pause pricing, metric-first UI.
- Their genuine edge: the free 9-section GEO audit with passage-level scoring — the steal list's
  Tier A targets /free-scan parity-plus; Tiers B/C cover product patterns (actionable thin-data
  callout, gap→create bridge, outline generator, market/locale onboarding).
- New open question #5 (trial vs hard paywall) remains the biggest strategic item raised.
Branch `feature/readiness-gate`. `/ai-readiness` existed since 2026-08-02 but **nothing linked
to it** — a grep found zero references anywhere in `app/`. This session made it the site's
top-of-funnel tool.

- **Email gate.** Score and verdict render the instant the scan returns; the four findings blur
  behind name + email. Unlock posts to `/api/demo-request` under a new `ai_readiness` source,
  carrying the score in `goal` so a lead row reads "scored 33/100" without a second lookup.
  The gate is deliberately soft (findings are already in the payload) — noted in the component.
- **Moved into `(marketing)`.** Route group parentheses keep the URL at `/ai-readiness` while
  the page inherits the site layout's pre-paint theme script and `site.css`. The 374-line
  stylesheet was re-tokenised from dashboard tokens to site tokens; the page had been
  hardcoded `data-theme="dark"` and now flips with the site toggle.
- **Nav.** "Free scan" in `NAV_LINKS` now points at `/ai-readiness` as "Free check"; the deep
  scan keeps the announce bar, the footer and the readiness card's own upsell. Rationale
  recorded in `site-config.ts`.
- **Bug fixed — duplicate email destroyed the earlier request.** `/api/demo-request` replaced
  `metadata` wholesale on unique violation, so a second request from the same address silently
  erased the first domain *and* the signal that they asked twice. Now appends to a `requests[]`
  history with the latest spread on top for backwards compatibility. Verified live: two scans
  from one address kept both notion.com (33) and stripe.com (73).
- **Bug fixed — invisible CTA.** `.site-root a { color: inherit }` is (0,1,1) and beat the bare
  CSS-module class, painting the upsell link `--stage-muted` on teal at **1.42:1**. Scoped
  under `:global(.site-root)` (plus `:hover`, which `.site-root a:hover` also out-specified)
  and lightened the gradient's dark stop: now 5.79:1 at its worst point.
- **Honesty.** "Nothing is stored" and "No signup" were false the moment a gate collects an
  address. Copy rewritten and `/privacy` extended to disclose the email capture and what the
  check does with the URL. → [[Marketing Site]]

Verified: `tsc` clean · 10/10 tests · `next build` green (103 pages, `/ai-readiness` static) ·
live scans against real sites · SSRF probes rejected (private ranges **and** the AWS metadata
IP) · rate-limit 429 confirmed at both API and UI · both themes · mobile/desktop/ultrawide, no
overflow · contrast audit.

**Superseded same day (see next entry):** the rate-limit migration was applied with founder
approval, and the "nav backdrop bug" got a real root cause. Adversarial logic/UI agents were
**not** run this session; verification was done directly.

## 2026-08-09 (later) — Hardening pass: durable rate limits, nav blur root cause

Founder authorized full ownership ("fix everything"). Same branch `feature/readiness-gate`.

- **Nav backdrop-filter, real root cause.** Earlier diagnosis (overflow: clip) was wrong. The
  served CSS contained **only `-webkit-backdrop-filter`** — Next 16's lightningcss, with no
  browserslist in the repo, compiled the standard+webkit pair down to webkit-only, and this
  Chromium (148) does **not** support the webkit alias (`CSS.supports` returns false). Safari
  got blur; Chrome got none. Fix: deleted the two handwritten `-webkit-` lines from `site.css`
  and added a `browserslist` to `package.json` (chrome/edge ≥100, firefox ≥103, safari ≥15.4).
  Output now emits both forms; nav computes `blur(18px)` site-wide. Lesson recorded: **don't
  hand-write vendor prefixes; let lightningcss target browserslist.**
- **Shared rate limiter applied and live.** Migration `20260809120000_shared_rate_limits`
  applied to Supabase (founder-approved). `rateLimitShared()` in `lib/rate-limit.ts` calls
  `consume_rate_limit()` via the admin client, falling back to the in-memory limiter if the
  RPC fails. Wired into `/api/public/ai-readiness` (both keys) and `/api/demo-request`.
  Function includes opportunistic pruning (~2% of calls sweep windows >24h old).
- **Security advisor caught a flaw in the first grant:** `anon` could execute the function via
  `/rest/v1/rpc/consume_rate_limit` and burn arbitrary counters — including the global one,
  locking the tool for everyone. Revoked; **service_role only** now. Migration file updated to
  match live.
- Test rows cleaned (`claude-test+readiness@…`, `a@b.co`, `claude-e2e-test@…`; `rate_limits`
  emptied after tests).

Stress-tested: limit trips at exactly 6th request · **429 survives a server restart** (the
failure mode that motivated the migration, demonstrated fixed) · 10 concurrent requests →
exactly 5×200 + 5×429, no race · malformed/oversized(413)/XSS/`javascript:` payloads all
rejected · punycode domains work · 52-URL internal crawl, zero broken links · console clean ·
`tsc` + 10/10 tests + build green.

Pre-existing advisor notices left alone (documented, not this session's scope): 20 tables with
RLS-enabled-no-policy (service-role-only pattern, includes `rate_limits` by design) and Auth
leaked-password protection disabled (dashboard toggle, founder's call).

## 2026-08-05 — Knowledge vault created
This vault (`docs/brain/`) built from the repo, `product-docs/`, the external ClerAEO folders
and 32 Claude Code session transcripts — 42 notes, 61 images, 436 internal links, all resolving.
Verified all 27 migrations applied and both git remotes reachable. Found and logged 9
[[Contradictions]].

Also added: root `CLAUDE.md` (agent instructions + retrieval routing, auto-loads when a session
starts in the repo) and a user-level `/cleraeo-vault` skill that loads the vault by absolute
path when a session starts elsewhere.

**Security item cleared:** `lib/auth-server.ts` — the JWT fallback flagged "fix before
production" on 2026-07-16 was verified fixed in code (`getClaims()` + issuer and role checks,
no local-decode path). Removed from [[Risks]] and [[Open Questions]]. → [[Security Posture]]

## 2026-08-03 — Final fixes batch (commit `4f3fa9f`)
Live first-scan feed (transient `scan_live_events`, real answers replacing six fake stage
messages) · honest success screen · day-one baseline and stale-data banners · optional verify
step · ultrawide cap 1560px · **reason-everything**: score-breakdown strip fed by real headline
components, KPI formula tooltips, Day N/3 tooltips.
Adversarial: 7 confirmed findings, all fixed — including **HIGH** goal routing sending every
user away from the only tab that rendered the live feed. Round-2 agent died mid-run (API error);
its checklist was completed manually. → [[Onboarding]], [[Visibility Score]]

## 2026-08-02 — Onboarding upgrades (commit `027ab7c`)
Goal routing · skip-ahead fast lanes · public `/ai-readiness` lead magnet (no auth, zero LLM,
rate-limited) · **`safeFetch` rewritten with IP pinning** closing the DNS-rebinding TOCTOU for
every consumer, plus 3MB body caps and drip-feed timeouts. → [[Security Posture]], [[Marketing Site]]

## 2026-07-28 — Onboarding redesign
Same design system as the app (dark by default on shared tokens) · brand-mark orbit ring that
reports state · progressive, sticky disclosure · motion polish, all neutralised under
`prefers-reduced-motion`. 3 verification rounds; 10 + 21 findings then 9/9 PASS + 8 new.

## 2026-07-28 — Workspace hub rebuild
Brand identity + **alias editor** + domain-verification UI (the API existed with no UI
anywhere) · real team list · usage meters replacing static limits · honest integrations.
**Two HIGH security fixes** (domain-verification bypass, TOCTOU race) and a migration-ordering
bug caught in round 2. 17 + 38 findings → 8/8 PASS + 5 new. → [[Workspace Hub]]

## 2026-07-28 — Site Health, three rounds
Full treatment → restored-audit bug fix (issues never persisted; `geo_audits.issues` added with
null ≠ zero) → Searchable-style fix list grouping 127 findings into 12 rule-level fixes.
Plus cannibalization verdicts (verdict only, no actions, by decision). → [[GEO Audit]], [[Cannibalization]]

## 2026-07-28 — Prompt Portfolio + Swap Advisor
Prompts reframed as a 20-slot portfolio with A–D grades and the free Swap Advisor.
14 + 12 findings → round-2 8/8 PASS, zero open defects. → [[Prompt Portfolio]]

## 2026-07-27 (evening) — Recommendations / KSE
Detectors 9 and 10 (`citation_win`, `prompt_winback`) · This Week's Plan · Impact×Effort
quadrant · Proof section with ship-marker sparklines · **weekly-opens quota moved to
server-side enforcement with payload redaction**. → [[Recommendation Engine]]

## 2026-07-27 — Section pass (scheduled 06:10 IST run)
Sources · Opportunities · Tasks · Prompts · Site Health · Workspace, all to the section standard
(verdict strips, QuickTask, 8b widgets). Plus the **QuickTask system** and the Competitors,
Mentions and Traffic rebuilds. Two verification rounds each.

## 2026-08-15/16 — Fix batch + adversarial cleanup (`fix/batch-2026-08-15`)
12-item fix batch, then a 5-lens adversarial verify (71 raw → 29 confirmed / 42 refuted),
then all 10 HIGH + 6 batch-regression MEDIUMs fixed and re-verified directly. Decisions
locked: **D1** first scan free (claimed via `running` scans row, not counted) · **D2** quadrant
axes = Visibility × Position Strength, sentiment rejected as unusable · **D3** SCORE_VERSION
bumped, sample reads deliberately NOT version-filtered · **D5** goals 5 → 7. Structural:
quadrant recomputed from sample-window composites (no more top-5 truncation zeros or mixed
units), `persistScanResult` running→children→completed, daily Vercel cron restored for
collect-samples (needs `CRON_SECRET` env), AA-safe `--btn-primary-*` tokens, per-platform
scores use single-engine coverage denominators. → [[Decision Log]]

## 2026-07-26/27 — Design system v2 (Turn 8b) + backend fixes
Deployed the 8b visual system, tokenized ~110 legacy color literals, fixed the CSP-blocked
icon CDN. Backend: B1 competitor position/sentiment · B2 per-prompt score granularity ·
**B3 the headline/chip contradiction root cause** (llmCoverage counted all 5 roster platforms
while 2 were connected) · B4 daily KPI history. → [[Design System]]

## 2026-07-16 → 07-23 — The 10 build chunks
Onboarding (07-16) · Competitor Analysis (07-17) · Sources & Citations (07-18) ·
GEO Audit + Tasks/Attribution + Prompt Intelligence (07-19) · Recommendation Engine (07-20) ·
Brief Generator (07-21) · AI Insights + GA4 (07-22) · Billing + Entitlements (07-23).
Each: deep-dive doc → build → fixtures → adversarial review → README → costing entry.
~155–165 hours total. → [[Cost Economics]]

## 2026-07-08 — Final review (the FR series)
3-agent adversarial review of all 16 planning docs. Retired two contradictory master docs,
dropped Copilot from V1, corrected the fictional margins, demoted attribution, gave Standard a
capped recommender, and set the narrow-launch strategy. → [[Decision Log]]

## 2026-06-24 → 07-08 — Planning era
Competitive research (Profound, Otterly, Peec, Semrush, Goodie, Menttion, Searchable — most via
hands-on account access and screenshot sweeps), 11 cluster deep-dives, the 76-feature tracker,
the master engineering spec, and pricing/unit-economics work. → [[Competitive Landscape]]

---
*Sources: `docs/UI_Fixes.md`, git log, `docs/costing/EXPENDITURES.md`, session transcripts.*
