# Change History

Newest first. The running detail lives in `docs/UI_Fixes.md`; this is the readable timeline.
**Add a dated entry here whenever substantial work lands** — see [[START-HERE]].

---

## 2026-08-09 — Free AI Readiness check becomes the funnel entry point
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
