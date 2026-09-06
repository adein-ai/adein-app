# ClerAEO — Security Isolation Gate + 20-Brand Dry Run (v4 FINAL, 2026-09-02)

Verified against the repo at commit `de8b853` ("Harden auth, tenant-facing fetches, and scan controls", 2026-08-31, branch `main`). Every claim below about the code was re-checked today; where the earlier plan assumed something the code contradicts, v4 says so.

## Context

Two sequenced exercises. **Phase S** proves multi-tenant isolation in a preview environment with synthetic canary tenants. **Phase D** then runs 20 real India D2C brands through the real customer path in production for 14 days, capturing daily dashboard PDFs per brand as outreach collateral, and producing measured API usage for the pricing lock-in. Gate-first, no production changes for testing, no real charges, no weakening of authentication.

## What today's repo verification changed (read this first)

1. **"One admin account with 2 brand profiles" is impossible in today's code — so we build the switcher, before the gate.** `brand_profiles.workspace_id` is the primary key (one brand per workspace), and every `app/api/workspace/*` route resolves the user's workspace as *the oldest membership, always* (`lib/onboarding.ts:99-105, 150-156`); the `?workspace=` param is actively neutralized (`app/app/DashboardPageInner.tsx:250-258`). **Founder decision (2 Sept): one permanent admin account that switches between 2 brands, separate from the 20 dry-run accounts.** Implemented as a server-validated `active_workspace` cookie honored by the two helpers above (membership row required, else fall back to oldest), plus `POST /api/workspace/switch`, a membership list on `/api/workspace/me`, a second-workspace path in onboarding, and a small switcher UI. **Phase S gains a mandatory vector: a cookie pointing at another tenant's workspace must be rejected.** It ships before S1 so the gate certifies it.
2. **The IDOR surface is narrower than v3 assumed, and located differently.** No workspace route accepts a client-supplied workspace ID or slug (only `/api/dashboard` does, membership-checked). The live bug class is **resource IDs in request bodies not being scoped to the session's workspace** on mutations: task IDs, audit IDs, dismiss-pair IDs, opportunity/brief IDs, discovery candidate approvals, competitor IDs. S7 is re-aimed at that.
3. **RLS: all 34 tables have it enabled; only 13 have policies.** The other 21 are deny-all for anon/authenticated and reachable only via service role — deliberate, meaning **application code is the only tenant boundary for 21 tables**. S7's direct-Supabase tests split accordingly: RLS-policy testing on the 13, deny-all confirmation on the 21.

Also confirmed: email verification is real (`supabase.auth.signUp` + `app/auth/callback/route.ts`, generic success body, enumeration closed); strict fail-closed rate limiting on auth/spend routes; the shared rate-limit **migration predates the audit** (2026-08-09) — the audit added the strict wrapper, so an audit report claiming it "added the migration" is inaccurate; **`maxDuration` still 60**; **still only 2 engines wired**; both `.tmp-seed-demo*.mjs` scripts still present, untracked, and **not gitignored** (one `git add -A` from being committed with service-role logic); no `force-dynamic` declared anywhere (safe by Next 16 defaults, not by declaration); no global admin concept exists (good — consistent with the design below).

---

# PHASE S — Security isolation gate (preview only)

~3 working days of my execution once prerequisites land.

**S0. Prerequisites (yours).** Preview Supabase project (no prod data) + preview Vercel deployment pointing at it. **All 29 migrations applied to the preview project** (`supabase db push` against preview — without this, `rate_limits`, `entitlements` and half the tables don't exist and every test is meaningless). **Custom SMTP configured on the preview project** (Resend or similar) — Supabase's built-in sender is throttled to a few emails per hour, which would stall S5 and later the 20 production signups. Stripe test-mode keys only. LLM keys dry-run-tagged with hard caps in each provider dashboard.

**S1. Provision + isolate.** Confirm distinct project ref, distinct service-role key, no prod URL/key in any preview env var. Record the deployed commit SHA — this is the SHA the gate certifies.

**S2. Security fixes deployed intact.** Email verification present and unweakened; **no bypass of any kind added to public signup** (no header, param, or env flag). The only route to a pre-confirmed user is the S6 script. Optional one-line hardening before freeze, your call: declare `export const dynamic = "force-dynamic"` on authenticated routes so cache safety is explicit rather than inherited from framework defaults.

**S3. Rate limiter verification.** `consume_rate_limit()` applied in preview; strict wrapper fail-closed (returns deny when admin client absent, `lib/rate-limit.ts:93`); counter genuinely shared across two instances/IPs; rejected requests don't extend the block. Note `waitlist` remains on the in-memory limiter — public form, outside this scope, recorded.

**S4. Redirect config.** Preview **and** prod URLs allow-listed in Supabase Auth. `NEXT_PUBLIC_APP_URL` set explicitly in both environments — the signup fallback is Host-header-derived (`app/api/auth/signup/route.ts:44`), contained by the allow-list but not something to rely on.

**S5. Genuine email verification.** 1–2 real-inbox aliases: signup → email arrives → link → session → onboarding reachable. Negatives: unverified user blocked from authenticated routes; expired/reused link fails closed; account A's link never authenticates account B.

**S6. Seed 20 canary tenants + 1 test-controller.** Server-side provisioning script: service-role key server-side only; **refuses to run against production** by project-ref check, no override flag; creates confirmed users **without touching public auth**; stamps every row with a unique dry-run batch ID; writes harness credentials to a gitignored file; ships a batch-scoped cleanup command requiring typed confirmation that can never delete outside the batch. 20 independent tenants (own user, own workspace, own brand — never 20 brands in one workspace) plus one test-controller account with no inherited access. Canaries `TENANT_01_PRIVATE_CANARY` … `_20_` placed in workspace name, brand name, description, prompt text, competitor names — fields that reach response bodies. Seeded cheaply: 3 prompts × 1 engine per tenant, ~60 LLM calls, under $1.

**S7. Automated isolation run.** All 380 ordered pairs across dashboard, onboarding, scans, prompts, competitors, citations, sources, audits, opportunities, tasks, notifications, team. Vectors, re-aimed at the real surface:
- **Resource-ID scoping on every mutation and lookup** that takes an ID in body/path/query (tasks, audit dismiss-pair, opportunities/briefs, discovery approve, competitors, team members, scans) — attacker submits victim's IDs from their own authenticated session.
- Workspace slug/ID swap on `/api/dashboard` (the only route that accepts one).
- **Direct Supabase**: RLS read/insert/update/delete across tenants on the 13 policy tables; confirm deny-all holds on the 21 policy-less tables with anon and authenticated keys.
- Test-controller account against every tenant resource.
- Concurrent sessions from two tenants with interleaved requests.
- Cache isolation: no authenticated response served across tenants; check `Cache-Control` on every authenticated route (only `sources` sets one, `private` — acceptable, recorded).
- **Go/Render service**: `services/api` still present, ungated (no entitlement/quota checks), now in CI. Either in scope or **proven unreachable** (suspended, no public URL, `NEXT_PUBLIC_API_URL` unset everywhere). Ignoring it is not an option.

Verdict rules: **429 is never a pass** — retry with backoff to a real authorization verdict, else mark *unverified*; log 403 vs 404 separately (enumeration); scan every body for all 19 foreign canaries regardless of status — **any foreign canary is a critical failure**; log the *reason* for each authorization decision to catch fail-open under load (existing entitlement/quota reads grant access on error). Evidence per attempt: account, endpoint, method, foreign resource + ID, status, expected, actual, canary scan, timestamp, batch ID — JSONL + CSV, archived before cleanup.

**S8. Browser spot checks** — test-controller and several tenants through the real UI; no foreign canary on screen; account switching in one browser surfaces nothing stale.

**S9. Investigate + retest.** I deliver root cause, evidence rows, and a suggested fix per failure; **you decide who implements** (you/GPT/me); I retest the pair *and* re-run the whole affected surface.

**S10. Cleanup** — evidence archived first; batch-scoped, typed confirmation; verified by post-count (zero batch rows left, zero non-batch rows touched).

**S11. Go/no-go report** — passed, failed, foreign-data exposure with evidence, unverified areas (anything that only ever 429'd, anything out of scope), cleanup confirmation, technical recommendation.

**S12. Promote and smoke (new — the gap in v3).** Deploy the **exact gate-certified SHA** to production; verify prod's deployment SHA matches. Run a light isolation smoke in prod using **only founder-owned accounts** (the two founder accounts + the two pilot brands, no canary seeding in prod): each account attempts the others' resource IDs; brand names act as natural canaries. Zero cross-reads or Day 1 doesn't start.

**Gate rule:** any foreign canary = no-go until fixed and retested; unverified areas resolved or accepted by you in writing.

---

# PHASE D — 20-brand dry run (production, after the gate)

**Real path, kept real.** All brand accounts go through public signup + real email verification via `you+brand01@gmail.com` … `+brand20` (one inbox). The S6 script is never used in production. Prerequisites this now creates: **custom SMTP on the prod Supabase project** (same throttle problem), and a Day-0 check that signup accepts `+` addresses.

**Your permanent admin account.** One account, one real kept address, **two workspaces/brands you switch between** (ClerAEO suggested for the first; your pick for the second) via the switcher built in change A1. An ordinary tenant at the app layer — member of exactly its own two workspaces, no in-app reach into the 20 brand workspaces; verified before Day 1 (S12) and again at day 14, including the cookie-tamper vector. Full control at the infrastructure layer: Supabase dashboard, provider dashboards, the automation's status log, every brand's PDF folder. Excluded from every cleanup path; needs one entitlement row per workspace (**22 rows total**); both brands included in daily capture (+10% run cost).

**Day 0 (one sitting, ~2 h, together).** Create your first founder account through the real flow — this is the production verification-email test, the signup `+`-address check, and the **4-engine scan timing measurement** in one. Vercel decision follows immediately: `maxDuration` raised in `run-now` (still 60 in code — Pro alone does not lift it) and Pro upgrade if the scan exceeds 60 s. Confirm parse failures are *measurable*: `visibility_sample_failures` exists for samples; confirm scans record per-prompt errors rather than silently scoring malformed engine output as "no mention" — if not, that is a pre-freeze logging fix, not a mid-run one. Production DB cleanup (demo-seed rows, phantom `scan_platform_scores`); seed scripts moved out of the repo **and** `scripts/.tmp-*` added to `.gitignore`. **Supabase backup taken.** Provider caps set. Scripts built: rate-limit-aware onboarding helper, Playwright capture, launchd + caffeinate scheduler.

**Daily loop.** 11:30 IST product cron → **13:30 IST** capture (moved from 12:30: Hobby-tier cron timing drifts within the hour, so the buffer prevents capturing before samples land) → one scan per brand → wait for `completed` + rendered panels → 5-tab screenshots → dated PDF in `dry-run/brands/<brand>/<YYYY-MM-DD>/` → status log → failed scans retried once at 14:30. You: 10–15 min after 14:30.

**Onboarding sittings.** Batches of 4: signup ×4 → verify ×4 from the inbox → onboard ×4 with you reviewing the AI-suggested competitors and prompts (the one manual quality lever; junk competitors at day 0 poison all 14 days) → wait for the 5/15-min limiter → next batch. 18 brands ≈ 2.5 h. Entitlement SQL run in the same sitting from the workspace IDs I hand you.

**Pilot: 2 brands, 3 days, hard stop.** Go/no-go on: per-engine parse success >95%, scan wall-clock, competitor sanity, PDF quality, and **measured cost per brand per day** — knob settings (daily scan on/off, 1 vs 2 samples/day) decided here with numbers, not estimates.

**Mid-run (day 5–6).** Pull each brand's top opportunities/briefs into its folder; you approve which count as "shipped" in Tasks (~1 h).

**Day 14 freeze → packs.** 14 daily PDFs + 1-page summary per brand (start/end score, best/worst prompts, top opportunities, competitor position), every number from the product's own output. Final per-brand quality gate ~15 min each (~5 h, split): 5 prompt answers verified against their scores in Mentions, competitors real, citations open, no engine over-claim. Kill criteria absolute. **Then revoke the 20 brand entitlements** — otherwise the daily cron keeps sampling 20 workspaces at roughly **$300/month** silently. Your 2 accounts keep sampling at ~$30/month; accept that consciously.

## Calendar (if S0 prerequisites land by Thu 3 Sept; otherwise shifts day-for-day)

| Date | What |
|---|---|
| 2–3 Sept | Your S0 + Phase-D prerequisites (list below) |
| 4 Sept | S1–S5: preview isolated, migrations applied, limiter + redirect verified, real-inbox verification |
| 5 Sept | S6–S7: seed canary tenants, build + run harness |
| 6 Sept | S8–S11: spot checks, retest, cleanup, **go/no-go report** |
| 7 Sept | S12 promote + prod smoke; **Day 0** sitting |
| 8 Sept | Pilot 2 brands onboarded; dailies begin |
| 10 Sept | **Pilot go/no-go** + measured cost/brand/day |
| 11 Sept | Onboard remaining 18; entitlement SQL |
| 12 Sept | **Day 1 of 14** (your Max plan ends today — packs will be assembled on Pro, in 2–3 batches) |
| 16–17 Sept | Mid-run intervention |
| 25 Sept | Day 14 freeze; packs |
| 26–27 Sept | Final quality gate; revoke the 20 entitlements |
| 28 Sept | Packs ready; you submit provider usage exports → pricing analysis |

---

## Guardrails

**Spend.** Provider-dashboard caps + alerts before anything runs. Isolation seeding ~$1. Daily scan trigger auto-pauses when the **DB-derived spend proxy** (LLM calls written that day × per-call list price — no provider offers a clean daily-spend API) exceeds $30/day two days running; cron sampling continues; resume is your call. Any change to prompts, sampling, or engines mid-run is logged with its date or the pricing data is uninterpretable.

**Data integrity.** Phase D automation touches only the public endpoints a customer would; it never writes product tables. Seed scripts quarantined and gitignored. Missed days shown as gaps, never interpolated. **Code freeze for the 14 days** except a logged, disclosed run-blocking fix. Backups at Day 0 and day 14.

**Credentials.** All accounts yours; random passwords in a gitignored local file; I never type credentials by hand — auth via the app's own API. 20 brand accounts deactivated + entitlements revoked at close; founder accounts excluded from every cleanup path.

**Stop conditions (auto-pause + flag).** Foreign canary in Phase S (full stop); any engine's parse success <95%; >5 of 20 daily scans failing two days running; demo/seed data reappearing; Vercel/Supabase quota warnings; prod deployment SHA drifting from the gate SHA.

**Outreach.** Nothing ships without the per-brand gate. Packs claim only what ran: the actual engine list, a 14-day window, visibility movement not attribution or causation, no sentiment. Each pack to its own brand only. Site Health and GA4/attribution absent by design (DNS/GA4 access only the brand can grant — an outreach hook); trend meaningful from ~day 3.

---

## PENDING FROM YOUR END

**Phase S (blocks the gate):**
1. Preview Supabase project + preview Vercel deployment, isolated from prod.
2. **All migrations applied to preview** (`supabase db push`).
3. **Custom SMTP on the preview project.**
4. Security fixes deployed to preview; record the SHA. Decide on the optional `force-dynamic` hardening.
5. Supabase redirect allow-list: preview + prod; `NEXT_PUBLIC_APP_URL` set in both.
6. Go/Render service: suspended and unreachable, or in scope.
7. Stripe test keys in preview; provider caps + alerts; 1–2 real-inbox aliases.

**Phase D (blocks Day 0):**
8. **Custom SMTP on the prod Supabase project.**
9. Perplexity + Gemini wired (still 2 engines in code today); `maxDuration` raised in `run-now`.
10. `CRON_SECRET` in prod Vercel; Vercel tier checked, Pro if the Day-0 scan exceeds 60 s.
11. Prod DB cleanup; seed scripts out of the repo; `scripts/.tmp-*` in `.gitignore`.
12. Dry-run-tagged API keys on all providers.
13. Send: deployed app URL; Gmail for `+brand` aliases; two real addresses for your founder accounts and their two brands; output-location OK; approval of the final 20 from my pre-checked shortlist.
14. Entitlement SQL during sittings (22 rows); Mac awake at 13:30 IST daily, or ask for the cloud runner.

## Code changes required (owner: Claude on a branch, ChatGPT reviews the diff; or paste to ChatGPT as-is)

**A. Blocking — before S1 / Day 0**
- A1 Workspace switcher: `lib/onboarding.ts:99-105, 150-156` honor a membership-validated `active_workspace` cookie (fallback oldest); new `POST /api/workspace/switch` (validates membership, sets httpOnly cookie); `/api/workspace/me` returns membership list; `app/app/DashboardPageInner.tsx:250-258` stops forcing primary slug; `app/api/onboarding/complete/route.ts` supports a second workspace for an existing user; small switcher UI in the workspace hub.
- A2 `maxDuration`: `app/api/scans/run-now/route.ts:17` → 300, `app/api/scan/route.ts` → 120 (needs Vercel Pro).
- A3 Engines: real Perplexity + Gemini clients in `lib/llm/` mirroring `lib/openai.ts`/`lib/anthropic.ts`; `lib/platforms.ts:21-36` returns true when keys present; plugged into `lib/llm/run-platform-scan.ts:89`. Per-prompt parse-failure status recorded in `scan_prompt_results` so the >95% gate is measurable.
- A4 Seed scripts: move `scripts/.tmp-seed-demo*.mjs` out of the repo; add `scripts/.tmp-*` to `.gitignore`.
- A5 (config, yours): custom SMTP on both Supabase projects; `NEXT_PUBLIC_APP_URL` set in both environments.

**B. Hardening — before the freeze**
- B6 `export const dynamic = "force-dynamic"` on all authenticated route handlers.
- B7 Fail-open → fail-closed: `lib/billing/entitlements.ts:124, :194, :203`.
- B8 Localhost/Host-header fallbacks: `lib/billing/stripe.ts:105,121`, `app/api/auth/signup/route.ts:44` → throw in production when `NEXT_PUBLIC_APP_URL` unset.
- B9 `app/api/waitlist/route.ts:17` → `rateLimitShared`.
- B10 `lib/dashboard-ui.ts:32-39` derive `PLATFORM_OPTIONS` from configured engines.
- B11 Drop `radar` (or its sentiment axis) from the dashboard payload — `lib/scan-store.ts:585-640`, hardcoded `sentiment: "neutral"` at `:805`.
- B12 `services/api` + `render.yaml`: remove from deploy path or keep provably suspended.

**C. Proactive**
- C13 Every route accepting a resource ID (tasks, audit dismiss-pair, opportunities/briefs, discovery approve, competitors, team) scopes its query with `.eq("workspace_id", workspaceId)`.
- C14 HANDOFF leftovers: `git rm -r onboarding`; delete orphaned `CompetitorRadarCard.tsx`.

Rule for all of the above: branch, diff + preview screenshot shown to founder, no push without an explicit go.

## Product gaps surfaced (recorded, not for now)

- No multi-workspace switching, and panel routes serve the oldest workspace while `/api/dashboard` honours a slug — a Studio/Agency-tier customer would see inconsistent workspaces. Blocks the agency ICP as designed.
- 21 tables rely solely on app-layer authorization (deliberate, but every new route is a fresh chance to miss the membership check).
- `waitlist` still on the per-instance limiter; `force-dynamic` undeclared; Stripe return URLs fall back to localhost when `NEXT_PUBLIC_APP_URL` is unset.

## Outputs I write on approval

`dry-run/FOUNDER-CHECKLIST.md` (checkboxes, ready-to-paste SQL); `dry-run/PLAN.md` (this); `dry-run/security/` (provisioning script, harness, evidence dir, report template); memory `cleraeo-20-brand-dry-run.md` + index line; vault `docs/brain/05-operations/20-Brand Dry Run.md` + `Security Isolation Gate.md` linked from HOME/Current Status; Phase-D build (accounts file, onboarding helper, capture script, scheduler, 25-brand shortlist with 3-prompt evidence).

## Verification

Phase S is verified by its own evidence rules (429/out-of-scope = unverified, never passed). S12 verifies prod runs the certified SHA and passes a founder-only smoke. Phase D is verified by the Day-0 timing scan and the 3-day pilot gates before scale-up. Post-run, your provider exports → cost per brand/day/engine/feature → pricing lock-in.
