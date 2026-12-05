# Change History

## 2026-12-06: scans unblocked locally, onboarding shows all 3 steps, duplicate API calls removed

- **Scans never ran.** Both live workspaces had 0 `visibility_runs`: `VISIBILITY_V3_ENABLED=false` (set twice in the local `.env`) and neither workspace in `VISIBILITY_V3_WORKSPACES`, so every Run Now answered 503 `scan_pipeline_disabled` (the legacy path is deleted). Local `.env` now has one `VISIBILITY_V3_ENABLED=true`. A read-only precheck of the run-now guards on the live workspace passed (kind onboarding, 3 engines, 6 prompts, spend guard open, not paused). **Every deployed environment that should scan needs the same flag.**
- **Onboarding skipped steps 2 and 3.** Any failed or `fallback` brand analysis (AI timeout, the 10/hour rate limit, unreadable JSON) called `completeAndRedirectToDashboard`, which saved generic starter prompts and jumped to the dashboard after step 1. Removed: a degraded analysis now fills an editable best-guess profile with a note, competitors prefetch in the background, and nothing is saved until step 3. After "Start My AI Visibility Scan" the summary shows "Starting your first scan…", then opens the dashboard 4 s after the scan request is accepted (it stays with the error if the scan could not start).
- **Duplicate API calls.** `/api/workspace/me` (which recomputes access + free-scan state) was fetched by the dashboard and three panels on mount: now one shared request with a 15 s cache (`lib/workspace-me-client.ts`; `fresh: true` after a scan). The legacy `scan-live` poll ran every 3 s forever when `kickoff=1` and no data, including on v3 while the pipeline was still unknown: now only on a known legacy pipeline and capped at 6 minutes. `/api/dashboard` no longer refetches on engine/topic filter changes (client-side filters).

## 2026-12-05: free trial (2 scans), read-only dashboard, Razorpay + payment ledger

- **Free trial.** An unpaid workspace gets two free scans: the onboarding scan (day 0) and a re-check of the same brand, prompts and engines on day 7 after the first onboarding batch. `app/api/scans/run-now/route.ts` no longer 402s the onboarding scan; the day-7 scan is `kind = on_demand` under run key `trial-recheck:v3:a<N>` (retryable up to 3 batches), excluded from the paid Run Now quota (`lib/visibility/v3/budgets.ts`). Logic: `lib/billing/free-scans.ts` (+ tests). `/api/workspace/me` returns `access.freeScans`. Only workspaces with no entitlement history qualify (lapsed subscribers do not).
- **Read-only dashboard.** The full-screen `PaywallGate` overlay for `locked` is replaced by `PlanStatusCard` on every section plus `PlanStatusMini` in the sidebar; Run Now copy and enablement come from the free-scan state for unpaid users. Grace and cancel banners unchanged.
- **No AI outside the two scans.** `suggest-brand-profile/competitors/prompts` return 402 for an unpaid workspace that already finished onboarding (`lib/billing/onboarding-guard.ts`). Discovery re-queue was already idempotent (unique run key), unchanged.
- **Onboarding errors.** Non-JSON responses no longer surface as "Unexpected token <"; the scan-kickoff error shows the server sentence, not a machine code.
- **Payments.** Razorpay subscriptions next to Stripe (`lib/billing/razorpay*.ts`, `/api/billing/razorpay/webhook`, `/api/billing/cancel`, checkout `provider`), payment ledger (`lib/billing/payments.ts`), provider-aware Sync, Billing page "Pay with" switch and Payments table. Entitlement writes now throw on failure; errored Stripe events are reprocessed on retry; Stripe return URLs fixed to `section=workspace&tab=billing` (were a non-existent section).
- **Migration written, not applied:** `20261205120000_billing_providers_payments.sql` (additive). Gap list and progress: Claude doc "Adein — Onboarding, Free Scans & Payments: Gaps and Progress".
- Checked: `tsc`, `npm test` (673 + new), `next build`. Not yet: live Stripe/Razorpay test-mode E2E, two-theme screenshots.


## 2026-12-03: Signup/onboarding P0 issue tracking & state fixes (`ISS-05`, `ISS-06`, `ISS-07`) (via Codex)

- Documented all 3 signup/onboarding stages, DB/AI calls, completed fixes (`FIX-01`–`FIX-09`), and open P0/P1/P2 gaps in `docs/issues-p0/SIGNUP_FLOW_ISSUES.md`.
- `ISS-05`: Moved `salesChannels` into `WizardState` (`app/onboarding/state.ts`, `app/onboarding/page.tsx`) so Step 3 channel selections survive browser refresh.
- `ISS-06`: Updated `getUserPrimaryWorkspace()` (`lib/onboarding.ts`) and `GET /api/workspace/me` to return `goals: string[]` alongside `goal`.
- `ISS-07`: Scoped the Step-1 `"Try again"` retry UI in `app/onboarding/steps/BrandStep.tsx` to `!profile` so an unlocked fallback profile does not show a contradictory Step-1 blocker.
- `ISS-03`: Added `token_hash` (`verifyOtp`) support in `app/auth/callback/route.ts`, added `POST /api/auth/resend`, and wired a **Resend verification email** button in `app/auth/AuthForm.tsx`.
- `ISS-04`: Added `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `app/auth/reset-password/page.tsx`, `proxy.ts` bypass for `/auth/reset-password`, and **Forgot password?** mode in `AuthForm.tsx`.
- `ISS-02`: Added transactional `persist_onboarding_tx` SQL migration (`supabase/migrations/20261203120000_persist_onboarding_tx.sql`) and wired `lib/onboarding.ts` to call it RPC-first with pre-migration fallback.
- Added `scripts/db-migrate.mjs` (+ `db:migrate` / `db:migrate:status` npm scripts and unit tests in `scripts/db-migrate.test.mjs`) to check and apply `supabase/migrations/*.sql` via Supabase Management API (`SUPABASE_ACCESS_TOKEN`) or `SUPABASE_DB_URL` (`npx supabase db push`).

## 2026-11-28: Auth flow audit, callback error handling & dead Redux cleanup (via Codex)

- Audited the end-to-end signup, login, session management, logout, and onboarding flows.
- Confirmed session management works via httpOnly chunked cookies (`lib/auth-session.ts`), `proxy.ts` middleware, and `getRequestUser()` (`lib/auth-server.ts`) without Redux.
- Removed dead, unmounted Redux code (`lib/store/index.ts`, `lib/store/authSlice.ts`, `lib/store/themeSlice.ts`, and `app/providers.tsx`), which had zero imports anywhere in the app. Theme state continues to be managed by `app/components/dashboard/ThemeProvider.tsx`.
- Fixed `app/auth/AuthForm.tsx` to read and display `?error=` query parameters (`verification_failed`, `invalid_verification_link`) relayed by `/auth/callback`, and removed the unreachable `409` status branch.
- Added `resolveAuthRedirectOrigin()` (`lib/auth-origin.ts`) and wired it into `app/api/auth/signup/route.ts` and `app/auth/callback/route.ts` so email verification redirects distinguish local dev (request origin) from production (`NEXT_PUBLIC_APP_URL` / Vercel / forwarded host, ignoring localhost).
- Verified `npx tsc --noEmit`, `npm test` (649/649), and `npm run build` (60/60 routes) all pass.

## 2026-11-21: Zerply competitor teardown

- Read-only teardown of Zerply (zerply.ai) on the founder's Pro trial for Posterized (India): 27 screenshots, frame log, API and route map, and the workflow logic read from their public source maps. Saved in `ClerAEO/docs/Competitive Intelligence/Zerply/` (outside this repo); their source code was not copied anywhere.
- Main findings: recommendation "Fix with agent" handoff (prompt pre-written, auto-sent to their agent), a 14-day "Signal" with a recommendation lifecycle (new, still open, progressed, resolved, dropped, supersedes), per-engine live scan progress, factual-accuracy checks. Flattering relative grade (A at 23% mention), 4-engine cap, Claude as a paid add-on.
- Sales findings appended to [[Sales Knowledge Bank]]. Nothing built; the borrow list is for the founder to decide.

## 2026-11-20: design system revamp built (local branch, not pushed)

- Implemented the approved Claude Design pack (`design-system/`): the new shell, header, components, and the rebuilt Overview and Visibility pages. Every other page now runs inside the new shell with a legacy skin layer. See [[Design System]].
- Dark only; the earlier light-theme attempt is kept on local branch `design/attempt-2026-11-15`.
- Gaps kept honest: no competitor history lines, no share-of-voice change. See the note.

## 2026-11-19: competitor trials and first-scan cost researched

- New note [[Competitor Trials and First-Scan Cost 2026-11]]: who offers free trials (Otterly, ClayHog, Scrunch: 7 days, no card; Goodie and LLM Pulse need a card; Profound now enterprise-only), our first-scan cost (about $0.40 per signup on Standard engines, about $1.75 with grounded Claude or API fallbacks), and what actually limits opening signups (Vercel Hobby CPU, Oxylabs trial accounts, empty OpenAI fallback, bursts, abuse).
- Recommendation: 7-day no-card trial, Standard engines, snapshot plus one day-7 re-check. Awaiting founder decision (Open Question #5); nothing built.
- Same day, deeper pass per competitor (Otterly, ClayHog, Scrunch, Peec, Goodie, Profound, HubSpot) from our teardowns and their own pages. Levers found: no Claude in any standard trial (Otterly weights Claude 3x), ClayHog runs all engines on day 1 then ChatGPT only under a credit cap, Scrunch's FAQ names ChatGPT only with a card, Profound fixes trial prompts per industry so answers can be shared. Revised design: 15 prompts, three engines on day 0 and day 7, ChatGPT only between, about $0.72 per trial user; about $0.35 with a shared answer bank later.
- Stress test of that design against the code: analysis is 37% of trial cost; the tail risk is the API fallback (a week-long Oxylabs outage makes a trial about $5, and the $20 per-workspace fallback budget would not stop it). Seven invisible changes (batch analysis for background runs, no fallback on background trial runs, $1 trial fallback budget and daily trial cap, Gemini to Oxylabs, off-peak scheduling, audit cache, bot and duplicate guard) bring it to about $0.50, worst case about $1.70. Two founder-call options (pause inactive users, shared discovery answers) reach about $0.20 to $0.35.

## 2026-11-10: fresh analytics and Search Console for adein.ai

- The founder chose a fresh start over carrying old search history. Google Analytics: the account was renamed ClerAEO → Adein, and a new property **Adein AI** (id 563510071, India time, INR) was created. Its web stream is `https://adein.ai` with Measurement ID **G-GMS3P75HHE**. History-based page views are off because the site sends its own `page_view` on client-side page swaps (`adein-lp-react/src/App.jsx`). The old ClerAEO property (557083944, G-0KLD8WYVQE) was moved to GA's Trash Can on 2026-11-11 at the founder's request. It can be restored for 35 days, then it is deleted for good.
- Search Console: Domain property `adein.ai` verified by a `google-site-verification` TXT record in Namecheap. The record must stay in place to keep the property verified. `https://adein.ai/sitemap.xml` was submitted and read 56 pages. GA4 (Adein AI) is linked to it. The old `cleraeoai.com` property was removed from the account on 2026-11-11 at the founder's request. Getting it back means re-adding and re-verifying it.
- Site code, adein-lp-react, deployed to production on main (`82b2496`, `9f81453`) with the founder's go: the Measurement ID was swapped in `index.html` and `public/ga.js`. `vercel.json` now 308-redirects every cleraeoai.com and www.cleraeoai.com path to the same path on adein.ai. `/:path*` did not match the bare `/` on Vercel, so the homepage needs its own explicit rule. Checked on the live site: adein.ai serves G-GMS3P75HHE with no old ID left, and cleraeoai.com (1 hop), www.cleraeoai.com (2 hops) and inner pages all land on adein.ai.
- Still pointing to old ClerAEO accounts, to change once the new ones exist: the Calendly link after a demo request (`calendly.com/d/d24f-46v-369`, `Homepage.jsx`), and the LinkedIn company page `linkedin.com/company/adein-ai` (`SiteChrome.jsx`, `SeoContentPage.jsx`, `scripts/prerender.mjs`, schema `sameAs`).

## 2026-11-10: dependency security fixes (branch `security/deps-2026-11`)

- adein-final: Next.js 16.4.0 → 16.4.6 (critical advisory), plus `npm audit fix` (zod). 9 → 7 issues left, all moderate, in typescript-eslint's minimatch. It is dev-only lint tooling, and its latest release still includes the vulnerable version.
- adein-website: Next.js 16.4.6, puppeteer-core and zod via `npm audit fix`. 4 → 0.
- adein-lp-react: vite and body-parser via `npm audit fix`; @lhci/cli 0.15 → 0.16; `basic-ftp` pinned to ^6.2.6 through npm overrides. 26 → 4, all moderate, in the eslint 10 / minimatch dev chain. The only offered fix is a downgrade to eslint 9.
- Checked: tsc, tests and next/vite builds pass. Lint results are identical to main in both linted repos; those problems existed before these changes.

## 2026-11-10: product renamed ClerAEO → Adein (branch `rename/adein`, not committed or deployed)

- Name: **Adein** inside the app (no suffix); **Adein AI** on the marketing site, with "AI" in the teal accent. Every earlier entry in this vault that says ClerAEO was rewritten to say Adein in the same pass; the product was called ClerAEO before this date.
- Logo: the orbit mark is unchanged; only the wordmark text changed (Inter 600). Approved files are in `docs/brand/logo/`.
- The "Cler" character is paused. The app's "Cler Agent" item now reads "Adein".
- Backward compatibility: the crawler is now `AdeinBot`, but robots.txt rules written for `ClerAEOBot` still apply when a site has no AdeinBot rule (`lib/net/site-access.ts`). Domain verification issues `adein-verification` and still accepts the old `cleraeo-verification` record and tag (`lib/domain-verification.ts`). Saved browser settings (`cleraeo:*` and `cleraeo.*`) are copied to `adein:*` and `adein.*` on first load (`lib/legacy-storage.ts`).
- Also renamed on branch `rename/adein`: `adein-lp-react` (site pages) and `adein-website` (site backend), the 10 brand skills (`cleraeo-*` → `adein-*`), and `CLAUDE.md` / `AGENTS.md`.
- Domain (same day): the founder bought **adein.ai** and is retiring cleraeoai.com. adein.ai, www.adein.ai (308 to adein.ai) and app.adein.ai were added in Vercel, and DNS was set in Namecheap. Every cleraeoai.com URL and @cleraeo / @cleraeoai address in code, docs and internal files was switched to adein.ai. Still named cleraeo: the GitHub repos, local folders, the Supabase project and the `*.vercel.app` hostnames. Binary files (PDF, XLSX, DOCX) were renamed, but their contents still say ClerAEO.
- Checks: `tsc`, 640/640 tests and `next build` pass.

## 2026-11-06: repo backups and roadmap artifact

- Daily mirror backup of `adein-final` and `adein-website` on the founder's Mac (`~/Backups/git`, launchd 9 pm, dated snapshots under `refs/snapshots/<date>/`). Weekly Supabase dump script installed; it skips until `~/Backups/.db.env` holds the connection string.
- Access review: Ayush Paliwal (`ayushvpaliwal`) is a Write collaborator on both repos. GitHub Free does not enforce rulesets on private repos. Pending founder actions: Vercel auto-assign production domain off, cloud backup repo, DB connection string.
- Editable roadmap artifact published (private): road with a truck that advances as monthly tasks are ticked. Source `docs/reports/roadmap-road.html`. Target dates not set.

## 2026-10-21: manual-only trial grant (branch `feature/manual-only-trial`, not deployed)

- New grant mode for a single tester: an allow-list row whose `addons` include `"manual-only"` writes grant reason `dry-run manual-only allowlist <email>`. The scheduler never plans scans for it; the onboarding scan and Run Now still work, with 1 to 20 prompts (normal dry-run brands still need exactly 20). Excluded from the dry-run status email. Why: Vercel Hobby Fluid Active CPU is at 100% (4h26m in 30 days, 99.7% adein-final, almost all dry-run scan days); one scan costs about 5 min of CPU at 100 answers.
- Checked: all 7 old dry-run workspaces already have `visibility_paused = true` (data kept); campaign not paused. pg_cron: `visibility-tick` `*/5 6-8 * * *`, `visibility-tick-hourly` `0 0,12,18 * * *`.
- API check: Anthropic 200 (balance email says low), OpenAI 429 no credits, Gemini and Perplexity 200, Oxylabs job accepted, Bright Data token valid.

## 2026-10-18 — Fresh founder working list created via Codex

- Created [[Founder Working List]] as the new rolling capture list for ideas raised during Adein
  work. It deliberately imports nothing from the older pending-work board or historical roadmap.
- Added FW-001 for a quality-filtered, semi-automated platform and directory submission workflow,
  with its product placement and safety boundaries left explicit.
- Updated [[HOME]] to make the new list discoverable and label the older artifact as historical.

## 2026-10-11: RankBuddy competitor teardown added

- New note `06-knowledge/Competitor RankBuddy 2026-10.md`: onboarding, app structure, agent workflow, 13 services, 17 MCP tools, pricing, claims vs reality, how Adein competes.
- Sales Knowledge Bank: dated entry on RankBuddy marketing AI visibility and scheduling its agent says it cannot do.
- Docs only; no code, no deploy.

## 2026-10-09 — Recommendation release hardening via Codex

- Closed direct status and brief API paths that could reveal or act on weekly-locked recommendations.
- Made the final weekly-open claim atomic in Postgres, so concurrent requests cannot exceed the plan quota.
- Separated manual brief regeneration from free stale-card refreshes and rechecked staleness under the generation lock, preventing a race from consuming the weekly regenerate allowance.
- Invalid status JSON now returns 400; structured briefs no longer claim that Brand Kit fields were applied when the live generator does not use them.
- Final gates: TypeScript pass, 632 tests pass, production build pass (60 pages), and diff whitespace check pass. Uncommitted; migrations not applied; no push or deployment performed.

## 2026-10-09 — Brief paste-ready copy and evidence separation via Codex

- Replaced inline rendered `(source: …)` annotations for new briefs with clean `Paste-ready copy:` passages and a separate exact-quote evidence appendix.
- Added one-click copying for each clean passage in the recommendation drawer.
- Expanded claim protection to audience, positioning, suitability and quality language, and gave the semantic reviewer the exact source quotes so a fact tag cannot justify broader wording such as “on its free plan”.
- Added regressions for all three Onlinesurvey.ai review failures. Verification: typecheck pass, 615 tests pass, changed-file ESLint clean, production build pass (60 pages). Uncommitted; no migration, push or deployment performed.
- Follow-up from Claude's failed draft review: exact buyer-prompt quotations are exempt from deterministic claim checks; writer and reviewer rules now agree; count tags are checked against their referenced fact; grouped tags, disclosure labels, placeholders and regenerated-brief state are covered. Typecheck, 619 tests, changed-file ESLint, diff check and build pass. Live regeneration is left to Claude at the founder's request.

## 2026-10-09: First client report for Onlinesurvey.ai; brief generator tested and found unfit

- Shareable report for Onlinesurvey.ai (private artifact https://claude.ai/artifact/MFiyNfTRVSUnmKReecaKQA, founder shares it from its Share menu): top 3 changes with baselines from the 8 Oct scan. (1) Rewrite the highlighted summary box at the top of `/blog/ai-survey-tools-compared-2026`: 0% of 68 answers on 17 prompts. (2) Get listed on learn.g2.com/best-survey-tools: 0% of 28 answers on 7 prompts. (3) Improve `/blog/market-research-platform-enterprise`: 12.5% of 8 answers on 2 prompts. Measured at day 28 and day 60; AI traffic only once GA4 is connected (not checked). Change 1 was checked against the live page by eye.
- Ran the app's own brief generator on card 1 (read-only, ~$0.02, nothing saved). The brief passed the fact checks but contradicted its card and stuffed the URL slug into copy. Root causes are systemic (see [[Risks]] 2026-10-09 and [[Recommendation Quality V2]] Known limits). Fix not started; founder wants it first in the next session.
- Found: the "N untracked brands" card always says 3 (`detectors.ts` `.slice(0, 3)`) and does not filter retailers. Fix not started.
- The founder's team edited the same branch in parallel (fresh-start `--confirm-count` and `--all` guards, "good products for X" read as a category question). Gates must be rerun on the combined tree before commit.

## 2026-10-09: Holding removed; weaker cards shown as "Early signal" (branch, not deployed)

- Founder ruling: no card is hidden for uncertainty, sparse data, weak matching, unreadable pages or thresholds. Every former hold path now produces a shown card with an action and its reason; product gaps and conditional claims are new card types; the placement cap is removed. Scoring ranks early signals at half weight and never makes them Critical. Drawer shows the reason; the sparse notice now says cards are early signals.
- CTO/security audit made that ruling defensive at refresh, scoring, storage and migration layers; legacy held rows reopen as Early signals. Fixed generic concern shopping questions ("good products for oily skin") to recommend a concern collection rather than a buying guide.
- Closed the cron cross-request stale-brief race; serialized paid briefs per workspace; made spend reads fail closed and paginated; reserved brief spend before the paid call; escaped and bounded untrusted LLM context; preserved semantic citation queries; bounded JSON-LD traversal; made the fresh-start script require explicit scope and an exact preview count; removed internal exception text from opportunity API 500 responses; added mobile and modal accessibility hardening.
- Patched the production dependency tree to Next.js 16.4.0, Sharp 0.35.5 and source-map-js 1.2.2 after an advisory scan. Production `npm audit` reports zero vulnerabilities. The remaining advisory is confined to ESLint's development-only glob stack and has no patched upstream release as of this audit.
- 598 tests pass; tsc, eslint (0 errors), production build, full migration replay, lock/ACL/legacy-row checks and Supabase DB lint pass. See [[Decision Log]] 2026-10-09.

## 2026-10-09: Recommendation Quality V2 engine finished on the branch (not deployed)

- Fixed the round 7 regressions: Onlinesurvey.ai's top card again improves `/blog/ai-survey-tools-compared-2026`; brand-list questions (now including "alternatives to X") target only list-shaped pages; "buy a routine kit" is a product question; the tie step now runs on every refresh; rival pages show only the engines that cited them.
- Added 28 regression tests (intent, page content, ownership, engine, sitemap order). Dashboard: Start here (top 3), What we noticed, analysis-incomplete notice, work-card groups and steps. Briefs follow the target page and verified changes; self-published comparisons must disclose ownership. Removed the dead `benchmark` gap type.
- Brought in Codex's `codex/rec-quality-v2-support` as working-tree changes (no merge commit); took Codex's final `lib/source-types.ts`.
- Fresh-start script previewed read-only: 270 cards to archive in 8 workspaces, 1 kept. Nothing committed, pushed, applied or written to production. See [[Recommendation Quality V2]].

## 2026-10-08: Recommendation Quality V2 support built on an isolated Codex branch

- Added a structured retailer registry, strict sales-channel validation, additive profile storage,
  optional onboarding and Settings controls, and readable admin labels for new held reasons.
- Added a read-only fixture exporter and generated local, git-ignored fixtures for all eight active
  workspaces. The exporter uses the shared reporting scope, crawler policy, a 25-page citation cap,
  exact-URL cache and four workers per brand; it stores no page HTML.
- Read-only production investigation found Dot & Key is paused and archived, with its cards pinned
  to a legacy published period. The cohort migration is present. Seven citations in its current
  scope are opaque Gemini API redirect wrappers; no current scope for the other seven brands has
  them.
- Branch `codex/rec-quality-v2-support`; migration not applied; no push, merge, deploy or production
  write. Automated gates and final commit are recorded in the handoff report.

## 2026-10-08: Recommendation Grounding V1 live in production

- Merged `feature/rec-grounding-v1` to `main` (`5c3278a`, feature commit `ea07c72`), pushed to origin only; Vercel production deploy Ready. Founder skipped the preview screenshot for this deploy.
- Migration `20261007120000_recommendation_grounding.sql` applied to production before the push (additive: `grounding` column, `held` status, wider rec_type check, `site_inventories`, `product_facts`, `product_fact_sources`).
- Gates rerun before commit: tsc clean, 543/543 tests, build passing; no secrets in the diff.
- Commit held only grounding files. SEO docs, Founder Roadmap, MCP Server plan, Sales Knowledge Bank, Deferred notes and the Onlinesurvey.ai client report stay uncommitted on purpose (the report holds client data, keep it out of git).
- Effect: visibility scans unchanged for every brand. Recommendations change from the next daily cron (`/api/cron/collect-samples`, 06:00 UTC): each active brand's site is checked first; create recs become improve/consolidate when a page exists, and recs that fail validation are stored as `held` (admin brand page only).

## 2026-10-08: SEO completion live on adein.ai (Claude took over from Codex)

- Live (both `main`s, founder-approved): marketing `adein-lp-react` `a8d90c0`, backend `adein-website` `ad4eedb`. Article titles and descriptions (file 12), six glossary expansions (13), neutral rewrites of best-aeo-tools-2026 and profound-vs-peec-vs-otterly (pages/11), remaining stale-claim fixes (14) plus 3 more "ChatGPT and Claude today" sentences, llms.txt engine and comparison lines, 1200x630 og-image, homepage PNG to WebP (about 1.8 MB to 0.5 MB), BreadcrumbList schema, rate limit (20/min/IP) and safe body parsing on the two checker APIs. Live checks passed: 404, 308 redirect, canonicals, sitemap (no best-geo), schema, both checker APIs.
- Unresolved CONFIRMs published with safe wording: Adein row in comparisons says price on request, prompts "Depends on plan", countries "Not stated" (Q6/Q7 open). llms.txt still claims twice-daily sampling and sentiment scoring; not verified.
- LIVE (verified 2026-10-08 on adein.ai/resources, commit `fb8730a` on lp-react `main`): Article 8 upgrade (six causes) and new Article 9. Article 10, skincare data block and the data study wait for the dry run to end on Oct 11.

## 2026-10-08: domain verification removed as a gate for public pages (branch, not deployed)

- Founder decision after a competitor check (Ahrefs and Semrush crawl unverified sites politely; Otterly, ClayHog, Searchable, Peec need no verification). Grounding, product facts and the Site Health audit now read public pages under robots.txt rules for an identified AdeinBot (`lib/net/site-access.ts`); verification is optional. Onboarding's verify step removed. Reverses the 2026-07-19 rule (commit `a76c977`).
- Found and fixed on the way: the Site Health AI-bot matrix read wildcard rules like `Disallow: /*.pdf$` as a full block (existing bug), and a regex matcher that a hostile robots.txt could stall. Also on the branch: the citation-card fix ("Earned media" label, outreach steps, competitor-own-site rule).
- Gates: tsc, 540/540 tests, lint 0 errors, build; adversarial rounds 5 to 9, round 9 zero confirmed.

## 2026-10-07: Recommendation Grounding V1 built (branch, not deployed)

- **Security re-review via Codex:** fact refresh now fails closed on partial database writes and records its page-hash commit marker last; briefs retry and then reject unknown tags, malformed tags and untagged product assertions; failed competitor-URL reads hold editorial citation cards instead of suggesting impossible outreach; generated recommendation previews are git-ignored. Verification: TypeScript clean, 535/535 tests, lint 0 errors (58 existing warnings), production build and diff check passed. No migration, deploy, commit or push performed.
- Built on `feature/rec-grounding-v1` after the Onlinesurvey.ai report advised 5 new comparison pages for a site with 47. Recs now check the site first (create / improve / consolidate), get page findings, a metric with a real baseline, a control label and review windows, and are validated; failures are `held` (admin-only). Briefs may only cite verified product facts. Details: `02-features/Recommendation Grounding.md`.
- Found in passing: production's `opportunities_rec_type_check` rejects `citation_win`, `prompt_winback`, `offsite_action`, and the store ignored insert errors, so those three rec types never reached any customer since July. The migration fixes the check; the store now counts failed writes.
- Found: no active brand has a verified domain, so in production grounding would hold every content rec until domains are verified. Founder decision pending.
- Read-only preview on all 8 brands (`scripts/preview-recs.ts`, writes nothing). Onlinesurvey.ai: every tracked rival now points at its existing /blog page. D2C brands: no rival pages exist, so "create" is correct; their ingredient "X vs Y" articles are not mistaken for comparison pages.
- Gates: tsc, 519/519 tests, lint 0 errors, build. Two adversarial rounds (round 1: 22 confirmed, all fixed).

## 2026-10-05: Oxylabs account swapped to a new trial account

- Founder moved to a second Oxylabs trial account (1,000 credits) because the previous one was about 90% used. Local `.env.local` `OXYLABS_USERNAME` / `OXYLABS_PASSWORD` replaced and verified with one accepted job (HTTP 202). Vercel Production vars are the founder's step (then redeploy). Dry run needs about 1,255 results, so 1,000 credits is short by roughly 255; decision pending. No values recorded here.

## 2026-10-02: own-brand prompts for Oleum Cottage and Onlinesurvey.ai

- Both brands scored 0% on Day 0 and Day 2 because their "branded" prompts named competitors or no brand (0 of 82 answers contained the brand). Founder approved changing 2 prompts, one per brand, in place (same ids, still 20 each, is_branded true): Oleum `b1736e95` (was Cetaphil vs ceramide) -> "Is Oleum Cottage skincare good for sensitive skin?"; Onlinesurvey.ai `f6b7dbbf` (was survey platform with quota controls) -> "Is onlinesurvey.ai a good survey platform for market research?". Effective from their Day 4 scan (2026-10-02); Day 0/2 are not like-for-like with later days for these two.

## 2026-10-02: date-range picker parked for V1.5

- Founder parked a visibility date-range picker for V1.5 after a competitor check (Peec, Profound, Otterly use selectable windows). Recorded in `Deferred - V1.5 and V2.md` with the open headline decision. No code changed.

## 2026-09-27: app URL moved everywhere; Gemini to Bright Data live

- **App URL:** Vercel Production `NEXT_PUBLIC_APP_URL` changed from `https://adein-final.vercel.app` to `https://app.adein.ai` (feeds Oxylabs and Bright Data callbacks, signup email links, Stripe return links); production redeployed. Supabase Auth Site URL changed to `https://app.adein.ai` and `https://app.adein.ai/auth/callback` added to the redirect allow-list (it had not been done).
- **Bright Data was never configured in production:** `BRIGHT_DATA_API_TOKEN` was missing, so Gemini had always run on the API, scheduled scans included. The first attempt saved it under the wrong name (`BRIGHT_DATA_API_TOKEN_Gemini`, which the code does not read); re-added as `BRIGHT_DATA_API_TOKEN` (Production, Secret), wrong one deleted. `BRIGHT_DATA_WEBHOOK_SECRET` added. Supabase redirect list trimmed to the one `app.adein.ai` callback.
- **Scan tick was dead (found 2026-09-27):** every pg_cron call to `/api/cron/visibility-tick` returned 401 (all 360 responses in the 6-hour `net._http_response` window). Two causes: the job still called `adein-final.vercel.app` (now a redirect), and the Vault secret `visibility_tick_secret` matched neither `VISIBILITY_CRON_SECRET` nor `CRON_SECRET`. Fixed: `cron.alter_job` to `https://app.adein.ai/api/cron/visibility-tick`; a new random secret set in both Vault and Vercel `VISIBILITY_CRON_SECRET` (founder pasted, value never displayed); production redeployed. First 200 at 21:16 UTC. Unknown how long it had been failing: scheduled scans may not have run for days.
- **Dry-run hardening after external review + two adversarial rounds (2026-09-27):** exactly 20 scannable prompts per dry-run brand or no scan (Run Now shows the count; onboarding reads the grant strictly); capture needs exactly 7 valid unique accounts, today's scan of the expected kind (scheduled; onboarding on Day 0) and no open batch, runs all 7 in parallel at 10:00 UTC (90-min wait); status email moved to 12:00 UTC, lists all 4 engines ("did not run"), pages spend, shows unreadable data as unknown/ATTENTION, flags Run Now, off-day scans and staggered Day 0s, and emails even when the report cannot be built. `dry-run/day0/check-prompts.mts` counts prompts the app's way (READY / NOT READY), verified read-only against production. Round-1 "status route is POST-only" finding was wrong (GET is exported). Gates: tsc, 442/442 tests, lint 0 errors, build.
- **Dry-run build, branch `feat/dry-run-override` (not pushed):** `lib/visibility/v3/dry-run.ts` + scheduler branch: grants whose reason starts with `dry-run` get every prompt on Days 2, 4, 6, 8, 10, 12 after the first onboarding run, nothing before Day 0 or on other days; normal plans and the archived Dot & Key grant unchanged. Daily status email `/api/cron/dry-run-status` (Vercel cron 09:00 UTC, Resend via `RESEND_API_KEY` + `DRY_RUN_STATUS_EMAIL`; no send when unset). `dry-run/day0/grant-dry-run.sql` (manual grant, Claude add-on, active to 2026-10-31, $20 brand cap; 7 x $20 = the $140 fleet ceiling), EXPLAIN-checked against production. Capture runner `dry-run/tools/capture-all.mjs`, series builder `aggregate-brand.mjs`, report brief `report-brief-dry-run.md`. Isolation review: every workspace route derives the workspace from the caller's membership; every client-supplied record id is filtered by that workspace (tasks, opportunities, prompts, discovery, alerts, scan progress, dashboard and Run Now slugs). Gates: tsc, 427/427 tests, lint 0 errors, build.
- **Gemini routing (`lib/visibility/v3/roster.ts`):** onboarding and Run Now now send Gemini to Bright Data like ChatGPT goes to Oxylabs; the Gemini API is the fallback. Founder call: no Oxylabs fallback for Gemini (supersedes the 2026-09-26 "Oxylabs fallback" line). Gates: tsc, 417/417 tests, lint 0 errors, build. Controlled check through the production code path (`dry-run/cost-probe/2026-09-27-gemini-pipeline/`): 2/2 delivered in 55 s, status ok, model Flash-Lite, about $0.003.

## 2026-09-26/27: domain, production push, collector test, plan decisions

- **`app.adein.ai` live** (2026-09-25). Added to Vercel project `adein-final` (Production); GoDaddy DNS: CNAME `app` -> `601447fc4f9c5fff.vercel-dns-017.com.` plus a `_vercel` TXT verification record (now removable). Let's Encrypt certificate issued. `adein-final.vercel.app` set to a 307 redirect to `app.adein.ai`. Deployment Protection (Vercel Authentication, Standard) was already on, verified: preview URLs redirect to Vercel SSO. All domains are in the one Hobby account; `adein.ai` and `www` belong to project `adein-lp-react`. Cost $0.
- **Pushed to production (`main` = `1d83c24`, founder ran the push, Vercel Ready):** `perf/parallel-engines` fast-forwarded (`545ba9d` parallel engines and live engine cards, `7a185b6` docs) and `1d83c24` onboarding prompt cap 20 -> 25 (`app/onboarding/state.ts`; server Standard cap 30 and branded cap 6 unchanged). Gates: tsc 0 errors, 417/417 tests, lint 0 errors, build pass. The cap change applies to every new signup, not only the dry run.
- **Dot & Key:** `visibility_paused = true`; grant reason renamed to `archived Dot & Key pilot, kept as reference (was: dry-run ...)` so a `dry-run` override cannot pick it up. Founder approved.
- **Collector test, Gemini and Perplexity, API vs Bright Data vs Oxylabs** (20 Dot & Key prompts, market IN, API 1 run, collectors up to 4 runs with a 5-minute cap, $0.92 total). Gemini: Bright Data 80/80 delivered in 82 to 221 s, Oxylabs 60/60 in full runs; Dot & Key mentioned unprompted 40% (Bright Data) and 45% (Oxylabs) vs 0% on the API; India-localised 89% / 66% vs 50%; cost per answer $0.0015 / $0.00135 vs $0.0288. Perplexity: Bright Data 0/60 (never finished inside 5 minutes), Oxylabs 21/80 (Oxylabs faulted most jobs; some parsed "answers" were the prompt echoed back). Decision: Gemini to Bright Data with Oxylabs fallback; Perplexity stays on the API. Scripts and data in `dry-run/cost-probe/` (`collector-vs-api.mjs`, `oxylabs-run.mjs`, `collector-reps.mjs`, `analyze-collectors.mjs`, `2026-09-26-collector-vs-api/`). Two script bugs found and fixed during the test (Oxylabs Perplexity field names; Bright Data snapshot downloaded before it was ready); the partial run 2 was discarded.
- **Founder plan decisions recorded, not built:** [[Latest Feature Changes]]. Sales research and competitor verification: [[Sales Knowledge Bank]].

## 2026-09-25: final pre-dry-run scan on the new code (laptop), results

Branch `perf/parallel-engines` (`545ba9d`), run from the laptop against the production database; same 16 Dot & Key prompts as the 2026-09-24 baseline. Batch `4169dd1f`. Per engine, from scan start: Gemini 50s (16/16, $0.43), Perplexity 50s (15/16, one 429 at its unchanged cap of 4, $0.11), Claude 1m04s (16/16 at 16 concurrent, no rate limits, $1.02), ChatGPT via Oxylabs 16/16 ($0.05) but finished at 4m51s only because the laptop has no Oxylabs callback secret, so collection waited for the production 5-minute tick; on Vercel callbacks finish it in about 1m36s (2026-09-24 baseline). API engines done in 64s versus 3m18s sequential. Total $1.61. Live engine cards verified: all four showed "Updating" with dimmed figures, three switched to "Updated in this scan" while ChatGPT ran, headline held at the previous scan until the batch settled, then moved to 35.90% (14 of 39 analysed; 6 of 16 prompts are branded and excluded). Independent checker: tsc, 417 tests, lint 0 errors, build pass; no confirmed problems. Housekeeping: the Vercel preview has no API keys (all sensitive keys are Production-only) so previews cannot load dashboards; the laptop `.env.local` Oxylabs keys were updated by the founder; the production Oxylabs password was rotated and production redeployed (`main`, unchanged code); 16 stale reservations from the 2026-09-24 failed laptop test were released. Dot & Key has used 4/4 Run Now checks this month. Not deployed; production still runs `main`.

## 2026-09-24: faster scans and live engine cards coded locally, not pushed

Branch `perf/parallel-engines` off `origin/main`. Measured today on Dot & Key (16 prompts, 4 engines): a Run Now took 3m18s because engines ran one after another (Gemini 50s, then Perplexity 49s; ChatGPT via Oxylabs 1m36s; Claude 1m48s at 4 prompts at a time). Changes: `executeBatchRuns` runs a batch's engines concurrently (claims are atomic and spend reservations serialise on the advisory lock, so this is spend-safe); Claude defaults to 16 and Gemini to 10 concurrent prompts unless `VISIBILITY_GENERATION_CONCURRENCY` is set explicitly (Perplexity and ChatGPT API keep their caps of 4, the Oxylabs collector still submits one prompt at a time); while a Run Now or first scan runs, the Overview engine cards switch to each finished engine's result ("Updated in this scan"), running engines keep the previous figure dimmed ("Updating"), and the headline cards wait for the whole scan. Live values live in `v3.liveRoster`, read only by the Overview cards; every other surface stays on the reporting scope. Also on this date: the campaign pause set on 2026-09-16 was lifted on founder instruction, so scheduled scanning resumed; Oxylabs works again with the new key. Verified: tsc, 417 tests, lint 0 errors, next build, adversarial logic and UI reviews with round-2 re-verification. Not yet measured live: needs a Vercel preview and one paid fresh check (~$1.72), pending founder approval.

## 2026-09-22: sidebar, top bar and My profile finalised locally, not pushed

Shell restyled to DESIGN-SYSTEM section 4 (flat ground, hairline sidebar border, 32px rows, 56px top bar). Sidebar simplified to one uniform list; Settings sits in the list; brand name replaces the logo tile and the email as the account name. Top-right avatar (accidental logout) removed; profile menu at the bottom holds My profile and Log out. Workspace: Methodology and Alerts tabs removed, engine status moved to Integrations. New My profile page with change email and change password; delete account is built but switched off pending the workspace-deletion rule. Feature note: [[Workspace Hub]]. Presentation plus Supabase's own auth flows; no schema change, no migration.

## 2026-09-21: dashboard redesign coded locally (10 sections), not pushed

Branch `feat/dashboard-redesign` off `origin/main`. Overview, Prompts, Visibility, Mentions, Competitors, Traffic, Sources, Recommendations, Tasks and Site Health are rebuilt to the locked specs in `docs/Dashboard Redesign/`. Workspace, Settings and the shell are untouched. Presentation only, with one read-only additive field on `/api/workspace/sources` (`previous`). Verified locally: `tsc`, lint (0 errors), 411 tests, `next build`, and both themes at ~1440px in the browser. Not pushed, not deployed. Per-section notes are in the feature notes; open items are listed there and in the founder report. Mock files (`app/design-preview`, two `public/*.html`) were moved out of the repo to the backup folder.

## 2026-09-19: category-wise trending prompts and features recorded as a V2 candidate

Founder instruction: per category, give the customer the trending PROMPTS and the trending
FEATURES (the product attributes buyers are asking about). Recorded in
[[Deferred - V1.5 and V2]] under V2 candidates. Nothing designed, nothing built, no external-data
spend authorized.

**Resolved the same day.** The overlap with the **Category Trend Radar** entry added to **V1.5** one
day earlier (2026-09-18, entry below) was raised with the founder, who ruled: **keep it in V2, remove
the V1.5 one.** The two are **one feature**, not two. The V1.5 bullet in
[[Deferred - V1.5 and V2]] was struck through with a pointer to the V2 entry rather than deleted,
so the move stays visible; it must not be re-added to V1.5. The 2026-09-18 entry below is superseded
by this one and kept as history.

The consolidated V2 feature covers trending prompts, trending features and attributes (the dimension
added by today's ruling), and the original Trend Radar scope of emerging topics, questions, products
and themes. The honesty constraint carries over unchanged: nothing may be called trending from
Adein's own small prompt sample, so an external demand source with a recurring data-provider cost
and a source-quality decision is still required. Neither is authorized.

## 2026-09-18 — via Codex: Category Trend Radar added to V1.5

Founder requested a feature for current category trends. Added **Category Trend Radar** to
[[Deferred - V1.5 and V2]]: it will surface genuinely rising category topics, questions, products
and themes by market, connected to a brand's prompt opportunity. It must disclose its demand-data
source, geography and time window, and cannot label a topic trending from Adein's own small
prompt sample. No implementation or external-data spend was authorized.

## 2026-09-18: dry-run cadence finalised

Founder direction was consolidated in [[Dry Run Cadence Decision]] and revised to six actual brands. The run starts directly on Days 0, 2, 4, 6, 8, 10 and 12 (42 brand-cycles total); the prior pilot is removed because the necessary scan validation has already been completed. The five-minute visibility tick remains an execution heartbeat, not the scan cadence. The app variable-usage cap is $20 per brand and $120 fleet-wide. The six-brand schedule needs 1,260 of the Oxylabs free trial's 2,000 results, so Micro is not required solely for this run. Expected API cash spend is about $100.55; reserve $109.20 for conservative operating cost and $120 as the hard campaign ceiling, before any applicable tax. The normal customer plan schedules are unchanged; a grant-reason-scoped dry-run scheduler override remains to be built and verified before activation.

Via Codex.

## 2026-09-15: client UI copy simplified

Founder decision: remove explanatory subtitles below the main headings across sidebar sections and
do not expose visibility formulas or arithmetic in the client-facing UI. The internal methodology
source remains available to the team.

## 2026-09-15: Branded comparisons remain in Prompts

Founder revised the information architecture: keep the Branded comparisons card in the Prompts
section only, remove it from Overview and Competitors, and retain the agreed cleanup (no Brand
Score; misses first; recognised count second; answer placement separately).

## 2026-09-14: dashboard UI decision record saved to the vault

Added [[Dashboard UI Decisions and Change Record]] as the canonical record for the visibility
measurement rules, Overview/Visibility/Competitors changes, approved Topic Details direction, and
the final verification/deployment checklist. The local UI edits remain uncommitted and production
is unchanged.

## 2026-09-14: one reporting scope for every visibility number (branch `fix/scan-based-visibility`)

Founder instruction: same answers on every surface; dry-run accounts use the latest completed scan,
real customers the published reporting period. Detail and the per-surface audit in [[Reporting Scope]].

- New `lib/visibility/v3/reporting-scope.ts` (`loadReportingScope`, `cohortFromRows`,
  `coveringWindowDays`); `isDryRunWorkspace` moved there from `scan-store.ts`.
- `buildRunSeries` takes the run inventory and skips scans with a run still open;
  `settledScheduledBatchRows` and `scanBatchRows` added in `headline.ts`.
- Overview and Visibility page cards, the Competitors page (new default "Reporting period" button;
  7d and 30d kept) and Insights (label shows the scope) all read the scope. Insights'
  `buildPresenceScore` now takes current and previous cohorts; `buildPromptRanking` accepts them.
- Engine tiles and Brand Battle take a `sliceWindowDays` so a published period that ended days
  ago is never clipped by the plan window.
- Verified read-only on Dot & Key: Overview 33.33 = leaderboard 33.33 = Competitors 33.33 =
  Insights 33.33 (Competitors' old 7-day default read 35.71).
- Added reporting invariants that compare the headline, Overview ranking, competitor leaderboard
  and Insights on one cohort: same numerator, denominator and percentage; all-indeterminate data
  remains unmeasured rather than becoming 0%.
- Round-1 review fixes (founder rulings): the v3 date picker and the Competitors 7d/30d toggle are
  removed, the period control shows the fixed scope label (the scope is always the plan window);
  the published override applies only when the scope is the published period; leaderboard
  week-over-week reads live answers; a published period inside the loaded range is sliced, not
  re-read.
- Publication cohorts are now carried through the candidate, verification and published-headline
  stores. Once the pending migration is applied, new publications pin their batch IDs and the exact
  primary answer IDs; older rows retain the mismatch warning because their historic cohort cannot be
  recovered.
- Customer cleanup: the Overview has one AI Visibility KPI, a combined competitive-position KPI
  (rank + share of voice), and owned citations first; Brand Battle leads with misses; Fresh Check is
  explicitly an unpublished diagnostic; customer-facing visibility values include `%`.
- Gates: TypeScript, 411 automated tests, Go API tests, lint and production build all pass.
- Via Codex: commit `ed3cb35` pushed to `origin/fix/scan-based-visibility`; Vercel preview is
  ready. The four nullable publication-cohort columns were applied and verified on production
  Supabase. No production application deployment or `main` merge was performed.

## 2026-09-14: old visibility composite removed everywhere (branch `fix/scan-based-visibility`, not pushed)

Founder instruction: remove the old formula from everything and use the ruled one (mention rate).

- **Root fix:** `aggregateVisibility` returns the mention rate as `score` (two decimals).
  `computeCompositeScore`, the harmonic position quality, engine coverage in the score and the
  `WEIGHT_*` constants are deleted. Every surface reading `score` follows: topic card, matrix,
  per-engine chips, Competitors page, insights (competitor weakness, prompt ranking),
  opportunities (per-engine and topic gaps), task attribution.
- **Separate blends also removed:** Insights "AI Presence Score" (0.5 visibility + 0.3 SoV +
  0.2 coverage) is now "Visibility" in %; the per-prompt score (45 + rank + sentiment) is now
  100/0 per answer; the legacy "Why this score" weights strip and the `scoreBreakdown` field are
  gone; the opportunities point estimate uses the full mention rate, not a 50% weight.
- **Legacy (non-v3) path:** reads stored `mention_rate` instead of the stored composite `score`
  / `visibility_score` for the fallback, previous scan, trend snapshots and engine tiles.
- **Task attribution:** the aggregator version is stamped `<pipeline>+mention_rate`, so
  baselines taken on the composite are voided ("measurement pipeline changed") rather than
  differenced against mention-rate numbers.
- **Copy:** "/100" and "visibility score" wording on topic, insights and opportunity text now
  reads as a percentage of answers.
- **Found by the round-1 adversarial review, fixed:** the notification bell printed the stored
  composite `scans.score` as "visibility N%" (now `mention_rate`, or plain "Scan completed" when
  missing); the Go API service (`services/api`, Render `theaeo-api`) had its own composite
  (`ComputeCompositeScore`, weights, harmonic prompt score, "points out of 50/30/20" text). Go now
  uses `ComputeVisibilityScore` (mention rate, two decimals) and a 100/0 per-answer score. The
  breakdown's position and coverage points remain only as radar axes, never in the number.
- **Found by round 2, fixed:** the Go dashboard's fallback headline, previous-scan delta, trend
  and per-engine delta read stored `score` / `visibility_score` (composite on older rows); they
  now read stored `mention_rate` (0..1, shown x100), skipping rows without one. Latent only:
  that path runs when `NEXT_PUBLIC_API_URL` is set, which production leaves unset.
- **Not changed:** two-decimal display (founder ruling, see [[Contradictions]]); site-health,
  GEO audit and discovery scores (different metrics).
- **Gates:** tsc clean, 403 tests pass, lint 0 errors, production build green; Go build, vet
  and tests pass. No live UI pass: the local dev server reads production, which needs a founder yes.

## 2026-09-12 (evening): dashboard cleanup live; production prep for the dry run

- **Dashboard, live on `main` at `aa3fe9f`** after the founder reviewed it on localhost:
  - Flat ClayHog-style sidebar: Overview, then Monitoring and Actions groups; Settings, Upgrade
    and the user row sit at the foot. The brand switcher moved from the topbar into the sidebar
    card, and the sidebar logo turns at the site's 9s pace.
  - Removed: the Insights and Actions tab strips, the fresh-check helper text, the greeting
    emoji, and the "baseline scan N of 3" and "N days old" banners. The scan error is one line.
  - Type: headings 10% smaller, then the large ones another 10%. Subtitles use `--ink-500` at
    13px, and the faint grey is lifted.
  - Depth: the content area is a floating rounded panel with a shadow; cards lift off it.
  - Light theme matched to the website: `#EEF1F1` page, `#F4F6F6` panel, `#FAFAFB` cards, cool
    greys.
  - Launch orbit: 3 rings carrying all 5 nodes at their original angles. The sweep and pulse are
    sized to the outer ring (the first attempt left them off-centre, caught by the founder).
  - Gates: tsc, 381 tests, lint 0 errors. No adversarial rounds, by founder call for speed.
    Mockups are in `docs/mockups/`.
- **Production data, founder-approved:**
  - Market set to IN for Minimalist and Dot & Key.
  - Manual trial access for both extended to 2026-10-15. Minimalist's had expired on 2026-08-02,
    which is why the tick scheduled nothing.
  - pg_cron job `visibility-tick` scheduled every 5 minutes (job 1). First response 200 at
    12:20 UTC.
  - The 2026-09-11 tick did run: it scheduled nothing and spent $0.
- **Account cleanup prepared, not run:** an offline JSON export of 5 users and 3 workspaces is in
  `Adein/archive/accounts-removed-2026-09-12/` (outside the repo), together with
  `delete-old-accounts.sql` for the founder to run. Run it only after a new founder account is
  the operator, because the current operator id (dummy03) is one of the accounts it removes.

## 2026-09-12: dry-run command center built on `feature/dry-run-command-center` (not pushed, not deployed)

Operator-only panel at `/admin` for the 10-brand dry run. Temporary tooling; light verification by
founder instruction (tsc, 381 tests, lint 0 errors, production build, migration replayed fresh and
upgrade on local Supabase with the cap exercised in SQL). No adversarial rounds, no both-theme
screenshots yet (the page needs the founder's own session; the local dev server reads production).

- **Controls:** start/pause campaign; pause/resume a brand; per-brand spend cap with the counter
  start kept separate from the cap (a cap change never rewrites spend; "Restart counter" is its own
  logged action); market edit; collect a submitted run now; reprocess stored answers (no spend);
  request replacement answers for prompts missing an ok answer in the latest scheduled batch, with
  the estimate shown before confirm; sweep reservations whose runs are already closed.
- **Report:** `/admin/brands/<id>/report`, print-styled, two pages, browser Save as PDF. Mention
  rate overall and per engine, average position, published trend, co-recommended brands, cited
  domains, best and worst prompts. Every figure from stored rows over a 28-day window.
- **Pipeline hooks:** `lib/visibility/v3/admin-controls.ts` read by the scheduler (skips paused
  brands, plans nothing while the campaign is paused), the tick (queued runs stay queued while
  paused; submitted runs still collect) and on-demand enqueue. `paid-work.ts` passes the brand cap
  into the reserve RPC.
- **Migration `20260912120000_visibility_admin_controls.sql`:** `visibility_admin_settings`,
  `visibility_admin_actions` (audit log), `brand_profiles.visibility_paused / spend_cap_usd /
  spend_cap_since`, `visibility_admin_spend(since)` aggregate, and the reserve function redefined
  with two optional cap arguments (old 8-argument overload dropped). All service-role only.
- **Gate:** page and API both resolve the operator from the session against
  `VISIBILITY_OPERATOR_USER_IDS`; anyone else gets a bare 404 (verified on the local server).
- **Isolation review** (read-only agent pass over routes, read model, RLS, worker, reserve RPC):
  no cross-workspace path found; 10 brands in 10 accounts is safe. Two low-severity
  defence-in-depth notes: `progress-preview.ts` and `raw-store.ts` filter by run id only, both
  reachable solely after a workspace-scoped lookup.
- **Founder review on the local server, then three additions:** next-scan column per brand,
  fallback counter tile (runs + extra cost), open-alerts section with Acknowledge.
- **Security/error review (one agent, both lenses), four confirmed and fixed:** replacement
  estimate and request now ignore runs still in flight (would have bought prompts twice);
  `admin-replace:` batches no longer consume the customer's Run Now quota
  (`budgets.onDemandBatchesSince`); admin CSS and theme moved out of the layout into
  `AdminShell` so a non-operator's 404 is indistinguishable from any other; tick reads the pause
  flags once per tick and once per brand instead of per run. Cap arguments are only sent to the
  reserve RPC when a cap exists, so this code is safe to deploy before migration 32 is applied.
- **Not done, deliberately:** feature plan PDF, adversarial UI round, unit tests for the new
  modules. Add them if the panel outlives the dry run.

## 2026-09-09 — Final dry run, vendor decision, and the cost picture

**Final dry run.** Minimalist (IN), 30 prompts, all engines in parallel, per-engine concurrency caps in place. ChatGPT via Oxylabs; the rest on their APIs.

| Round | Engines | Time | Visibility | Prominence | Cost |
|---|---|---|---|---|---|
| R1 | 3 (ChatGPT, Gemini, Perplexity) | **2.46 min** | 80.68% | 47.54 | $1.06 |
| R2 | 4 (+ grounded Claude) | **2.42 min** | 71.43% | 60.67 | $2.21 |

Per engine, R2: ChatGPT/Oxylabs 145.3s 30/30 at 60.00%, 364 citations, 136 shopping; Claude 63.8s 23/30 at 73.91%; Perplexity 55.8s 29/30 at 72.41%; Gemini 47.3s 30/30 at 80.00%. Zero positions unavailable in either round.

**Adding Claude costs money, not time.** Both rounds land at ~2.4 min because ChatGPT's collector (~146s) is the critical path and every API engine finishes inside 64s. But grounded Claude is **$1.20 of a $2.21 round** — 54% of cost for 25% of the engines.

**Grounded Claude economics, measured:** $0.052 per answer. Normalised to full delivery a 30-prompt 4-engine round is ~$2.45 against ~$1.06 without Claude, a **2.3x multiplier**. At Pro scale (80 prompts, ~10 refreshes/month) grounded Claude alone is roughly **$126/brand/month** against **$28** for the other three combined — 82% of per-brand LLM cost. This supports the existing decision to sell Claude as an add-on rather than bundle it.

**ChatGPT via Oxylabs is 2% of round cost** ($0.045 of $2.21) while being the slowest engine and the only source of shopping data (266 products across the two rounds; the API path yields none).

**Do not read the round-to-round visibility difference as a signal.** 80.68% vs 71.43% is a denominator effect plus genuine LLM variance: ChatGPT's own mention rate moved 76.67% -> 60.00% on identical prompts between two runs minutes apart, while prominence moved the other way (47.54 -> 60.67). Two single rounds are exactly what the published headline must never be, which is why it reads a 28-day (Standard) or 14-day (Pro) window.

**Earlier the same day — the A/B that settled the vendor question.** 40 prompts, 4 engines: Round A (ChatGPT via Oxylabs) 3.24 min, 76.10% visibility, $6.64. Round B (all API) 3.35 min, 62.82% visibility, $9.81. Same speed, 32% cheaper, and **ChatGPT's mention rate was 75.0% via the collector against 32.5% via the API** on identical prompts. Every other engine agreed within 5-7 points across the two rounds. The collector reads the web interface a buyer actually sees; the API returns a thinner answer that mentions the brand less than half as often. Shipping on the API path would have under-reported ChatGPT presence by half.

**Concurrency sweep (40 prompts, ChatGPT API and Perplexity, at 4 / 10 / uncapped).** Higher concurrency is not faster, it just fails louder: ChatGPT delivered 40/40 in 175.2s at cap 4, 23/40 at 10, and 4/40 uncapped; Perplexity delivered 39/40 in 84.2s at cap 4, 17/40 at 10, and 6/40 uncapped. Throughput per delivered answer is flat (~2.2s for Perplexity) at every setting. **Caps are now 4 for ChatGPT and Perplexity**, uncapped for Gemini and Claude. Perplexity's header says `x-ratelimit-limit: 1`, but the retry layer recovers into it and dropping to 1 would triple wall clock to save one answer.

**Vendor account state (checked 2026-09-09):** OpenAI and Anthropic both ran out of credit mid-session and were topped up. Perplexity, Gemini, Oxylabs and Bright Data were fine. Perplexity's 429s were always a plan concurrency limit, never an exhausted balance.

**Operational hazard, seen three times today:** killing a run mid-flight strands its budget reservations. One occurrence leaked $47.56 across 29 operations, which then counted against the monthly spend guard and blocked further work until cleared by hand. There is no sweeper. This is on the known-issues list and it is real, not theoretical.

**Branch state:** everything is on `feature/scoring-v3`, 21 commits off `scan-rebuilt` at `2413f05`, **not pushed**. `scan-rebuilt` is unchanged and in sync with origin, so it remains a clean rollback point.


## 2026-09-08 (evening) — Oxylabs added as the ChatGPT collector; Perplexity rate-limit fixed

**Measured, then built.** A four-way vendor benchmark on 40-60 real prompts: Bright Data 344s at 30 prompts and 313s at 60 (flat in prompt count, a fixed ~5 min queue); Cloro 13.5 min at 30 on its free tier (concurrency 1, and its async batch queue executes serially too, so the batch endpoint helps submission only); **Oxylabs 55s at 30 and 135s at 60**. Oxylabs also returns more: 495 citations and 195 shopping products across 40 answers, the model id (`gpt-5-6`), and `geo_location: "India"` demonstrably applied (rupee pricing, Indian brands) — which closes the vault's open question about whether a country parameter actually reaches the engine. Sharding Bright Data into 4 concurrent jobs made it *worse* (254s vs 189s): the floor is its queue, not our submission shape.

**Run now, measured end to end.** Four engines in parallel, ChatGPT on the collector: **3.15 min**, versus 6.94 min sequential and ~8 min for the original hybrid rounds. ChatGPT is the critical path; everything else finishes inside 106s. Claude works fine on the DIRECT path (40/40 in 106s) — its earlier failure was entirely `isAsyncSubmission` routing scheduled Claude through Anthropic Message Batches, which sat at 0 of 13 processed after 9 hours.

**Perplexity was never broken, it was rate limited.** 21 of 40 answers returned 429 at concurrency 10, and the partial run silently shrank the visibility denominator, which read as its mention rate collapsing from 82-92% to 30-40%. Generation concurrency is now capped per engine (Perplexity 4), since four vendors do not share a rate limit. Verified against the exact failing configuration: 40/40, zero rate limits.

**Oxylabs adapter.** ChatGPT collects through Oxylabs Push-Pull; Bright Data keeps ai_overview, ai_mode and copilot, which Oxylabs cannot serve (verified: 400 Unsupported source for all three, plus every Copilot name variant). The vendors differ structurally — Bright Data sends one job for N prompts, Oxylabs one job per prompt — so `visibility_runs` gained `vendor_job_ids`, a jsonb list index-aligned with `submitted_jobs`. It is a separate column rather than folded into `submitted_jobs`, on the founder's call, because that column means "the prompts we asked for" and is read by the recovery path.

**The adversarial review earned its keep again: 19 confirmed defects, all fixed.** The critical one was routing sending ChatGPT to Oxylabs without checking Oxylabs could do the work. With credentials unset — the state of every environment, since `.env.example` did not mention them — the submit threw inside `paidOperation`, which by design converts a thrown call into a stranded reservation; `triggerFallback` was never reached, so no fallback was bought, the run died as a "storage" fault, and the budget hold counted against the monthly guard forever. The canary runs on ChatGPT and would have broken identically. **This is observed, not theoretical: $47.56 of exactly these holds leaked during the day's benchmarking and blocked further work.** Routing now refuses a vendor that is uncredentialed, cannot serve the engine, or has no country name for the market, and falls back rather than committing. Also fixed: the country table covered 9 of the 12 markets the product sells (NL, JP, BR would have bricked ChatGPT); no per-job error isolation, so one unreadable job discarded every answer already bought; a partial delivery at the deadline was discarded whole rather than kept; the engine guard; the tile status reading only the singular id column; and a migration edited in place that was a no-op on already-migrated databases.

**Verified live, not only under test:** a 5-prompt run through the real worker resolves to oxylabs, persists 5 ids with `vendor_job_id` null, completes in 122s with 5/5 answers, 86 citations, 18 shopping products, evidence-bearing analyses, every answer traceable to its own job id, and every paid operation published with none stranded.

370 tests, tsc clean, lint 0 errors, build green, all 31 migrations replay clean plus the upgrade path.

**Open:** Oxylabs' ChatGPT price per 1K is not published (JS-rendered is $1.35/1K, so ~$0.00135/answer inferred, roughly level with Bright Data) and the pricing module still uses one rate for both vendors. The canary's `collector_build_changed` alert is permanently dead for ChatGPT, since Oxylabs records carry no page build id.


## 2026-09-08 — Scoring and publication rebuild implemented on `feature/scoring-v3`

Branch cut from `scan-rebuilt` at `2413f05`. Implements all ten founder-ruled changes. Gates: tsc clean, **331 tests pass**, lint 0 errors and 55 pre-existing warnings (none added), production build succeeds. One adversarial logic pass and one adversarial UI pass, single round by founder instruction; independent verification is being run separately by the founder.

**Detection first.** An alias that is also an ordinary word now needs supporting evidence before it counts: proper-noun use mid-sentence, a possessive, a brand marker, a list head, or corroboration elsewhere in the same answer. Capitalisation alone is insufficient, since a sentence can open with the ordinary word. "A minimalist formula" no longer counts as the brand Minimalist, and the audit's three false positives are pinned as regression tests. Competitors run the same alias builder and the same gate as the target. Position derives only from gate-cleared spans, so a rejected descriptive use cannot take position 1, and an extractor claim that cannot be located in the text is no longer a mention. `ANALYSIS_VERSION` bumped, so previous analyses are preserved verbatim and simply stop being read.

**Metrics.** `Visibility = mentionedAnswers / analysedAnswers x 100` over discovery prompts only, within the reporting window. `Prominence = 100 x sum(1/position) / analysedAnswers` as a separate index, monotonic by construction (a test pins that gaining a mention can never lower it, which is exactly what the old positionQuality got wrong). A mention with no determinable position leaves both sides of prominence and is counted and flagged rather than scored as absence. The 0.5/0.3/0.2 composite no longer defines any customer-visible number; the "Why this score" weights strip is replaced by a plain statement of the arithmetic.

**Publication.** New migration `20260908120000_visibility_published_headlines.sql`: published headlines, verification holds, and `visibility_runs.excluded_from_headline`. Publication is idempotent on `(workspace_id, batch_key)` enforced by a unique index, so a refresh, a replayed webhook or two concurrent ticks converge on one row and cannot advance the smoothing state. A batch publishes only when every run in it is terminal. Movement of 10 points or more opens one verification hold with a one-cycle deadline while the previous verified result and its timestamp stay on screen; verified movement publishes in full and is never capped.

**Honesty.** All significance language removed and a test asserts none can appear. Incomparable periods read "Change not yet confirmed" with the exact delta still in the details. The fixed confidence margins are deleted rather than reused: they were constants, not intervals, and nothing consumed them.

**Fresh checks.** Allowances unchanged at 4 and 8. Marked excluded from the headline at queue time; a test proves twenty positive fresh checks move the published figure by nothing. Button, counter, hint and result panel all call it a fresh check and say it does not change the published figure.

**Dashboard.** Visibility / Prominence toggle where each metric carries its own history, value and change indicator; points are published periods, not days; a period with no value breaks the line rather than plotting a zero; methodology breaks are marked. Mentions gained a drill-down showing the sentence behind each counted mention and why it counted. Two decimals throughout.

**Adversarial review found 14 real defects, all fixed on the branch.** Two were critical. First, `publish-job.ts` reasoned about run statuses that do not exist (`done`, `no_surface`) while the worker writes `completed` / `partial`, so no batch ever settled and no headline could ever have been published; the test that should have caught it hardcoded the same invented status. Second, `resolveVerification` had no production caller, so the first movement of ten points or more would have frozen a workspace's headline permanently behind "Update being verified" and blocked every later publication. Third, and worst for the stated purpose of the work: the evidence gate's marker regexes contained ordinary English and were tested *before* the descriptive rules, so "come from minimalist formulations", "like minimalist packaging" and "clean products" all counted as brand mentions. Only the single literal string in the test was rejected.

Also fixed: the hero showed a live window recompute while the explanation beneath quoted the published period's counts, so a half-landed batch moved the headline and the number contradicted its own explanation; the old composite still drove the hero sparkline and the per-engine tiles, so a tile could read 61 beside a headline of 42; the fresh-check panel blended every manual run in the window and stamped it with the current time; the raw and smoothed prominence lines used independent y-scales, so smoothing appeared to do nothing whenever the maximum was the final point; prominence inherited visibility's change label, confirmation state and percentage-point unit; publication ran per daily batch rather than per reporting interval, writing several rows per period and advancing smoothing daily; the scheduled-run query was capped rather than paged, so a truncated page could make an in-flight batch look settled; the 5-point delta dead band hid any real movement under five points entirely; and the version bump would have emptied every reporting window on deploy day, now handled by a bounded re-analysis pass that reuses the stored extraction and costs nothing.

**Known and not fixed:** competitor aliases are threaded through the analysis but the `competitors` table has no aliases column, so competitors are still matched on name alone; `splitSeries` picks one collection method per engine and the losing method's rows leave the window without being surfaced except through the verification check; and `ProminenceResult.analysedAnswers` counts usable-position answers while `VisibilityResult.analysedAnswers` counts all analysed answers, which is a live trap for any caller printing both.

**Not done:** both-theme UI screenshots. The dev server reads production Supabase, which has neither the v3 migration nor this one, and the local-database route needed minted auth tokens. Flagged for the founder rather than worked around. Production migration and deployment remain behind an explicit go. Plan PDF: `docs/Feature Plans/2026-09-08 Scoring and Publication Rebuild.pdf`. Costing: EXPENDITURES.md Feature 19.


## 2026-09-08 — Scoring formula audit and noise quantification (analysis only, nothing implemented)

Read-only session on `scan-rebuilt` at `2413f05`. Gates re-verified green: tsc clean, 275/275 tests. Recomputed the shipped 50/30/20 composite from stored answers and reproduced the published COMPARISON.md exactly, then found seven defects: position quality conditioned on mentions only (a genuine inversion where more mentions lowers the score), binary engine coverage, the two stacking into a 32-point single-answer cliff (verified against a real cell), a second disagreeing composite in `lib/insights.ts:350`, missing position rendering as 0 and sorting best-in-class, closed-denominator SoV with no roster floor, plus Codex's common-word brand false positives. Measured the noise directly across 142 real answers in three replicate pairs: **42% of brand mentions vanish between identical runs**, predicted by position (19% at 1st, 62% at 9th or lower), because the answer's brand-list length varies by 2.9 on average. Tested five metric definitions; reciprocal rank cut mean swing from 13.2 to 3.7 points, a 3.6x noise reduction. Benchmarked Peec, Profound and Semrush: none blend position into the headline, none use repeats (Profound measured 11% precision gain for 10x cost), consensus is breadth over depth at ~300 answers for ±5 points. Key structural finding: **the 28-day window already reads ~360 answers and meets the industry bar; the volatility came from comparing single 24-answer rounds.** Also found 867 of 1,138 stored analyses are synthetic load-test fixtures. Full detail, ranked fixes and reproduction scripts in [[Scan v3 Scoring and Noise]]. No product code changed, no rows modified.

## 2026-09-08 — Visibility volatility diagnosis via Codex

Audited existing local Minimalist API and two hybrid batches without new vendor calls or database writes. Reproduced 66.7% to 41.7% mention rates; found three adjective-only brand false positives, producing offline corrected 62.5% to 33.3%. Same six neutral prompts, four engines and paired request hashes; Gemini loses four genuine mentions. Recorded contextual/locality differences, small-sample limits, fixed non-statistical confidence margins, and separate method-cohort risks. Recommendations preserve selected prompts and use validated repeated measurement/period reporting rather than a hard cap on changes. Implementation remains pending. See `dry-run/visibility-volatility-audit/FINDINGS.md` and [[Visibility v3 Pipeline]].

Newest first. The running detail lives in `docs/UI_Fixes.md`; this is the readable timeline.
**Add a dated entry here whenever substantial work lands** — see [[START-HERE]].

---

## 2026-09-08 — Full API/hybrid comparison and streaming collector recovery

Founder requested one API baseline plus two full seven-prompt hybrid rounds for both Dot & Key and Minimalist, India, four engines, unchanged models/prompts. Large Gemini snapshots (36 MB and 49 MB) exceeded the old whole-JSON limit. Snapshot downloads now use NDJSON and discard unused transport fields per record; limits remain 32 MB per wire record, 1 MB per retained record, 32 MB total retained, 256 MB wire, 500 records and a 60-second read deadline. Recovered the already-paid snapshots with 7/7 answers each. 35 collector tests and all 274 automated tests pass; TypeScript passes. Comparison and pricing evidence: `dry-run/scan-v3-verification/COMPARISON.md` and `COMPARISON-PRICING.md`. No model downgrade or prompt reduction; no production deployment.

## 2026-09-08 — V3 Sources integration and visual checks

Overview captured for two brands in light/dark at 1440 and 2560 widths. Sources exposed a legacy-table loader; enabled v3 workspaces now use the v3 primary-series samples, without legacy fallback. Both local account data checks and TypeScript/build passed; US Sources verified populated in browser. Evidence: `dry-run/scan-v3-verification/context-results.json` and `Reviews/scan-v3-live-ui/`.

## 2026-09-07 — Real local database and four-engine vendor verification

Applied all 29 migrations to free local Supabase and passed 10 real database/Auth/PostgREST isolation, concurrency, budget and recovery scenarios. Real IN/US tests found oversized browser payloads discarding paid answers; projection fix passes 33 collector tests and replays all four paid snapshots. Corrected v3 prompt counts, citation totals, null-comparison wording, period labels and Top-3 denominator wording. Full suite: 272 passed; TypeScript/build passed; lint 0 errors/55 existing warnings; production dependency audit 0 known vulnerabilities. Live results and limitations are in `dry-run/scan-v3-verification/`. No hosted migration or deployment; no additional agents.

## 2026-09-07 — Scan v3 targeted fixes and local verification via Codex

Implemented the five round-5 findings and seven additional review findings on `scan-rebuilt` above `6b6d982`: paid-result recovery, truthful completion/coverage, atomic batches, durable accounting and reservations, safe submission replay, worker lock draining and fail-closed entitlements. 269 tests, TypeScript, production build and local SQL checks pass. No agents or real scans; Supabase migration, live integration, UI and rollout gates remain pending. See [[Visibility v3 Pipeline]] and `dry-run/scan-v3-handoff/codex-fix-verification.md` for evidence and limits. Changes remain local.

## 2026-09-07 — Scan v3 built end to end on `feature/scan-v3`; round-1 reviews recorded, fixes pending

Executed the approved scan rebuild plan through step 12 round 1. Step 0 pilots: Bright Data dataset
ids for Perplexity, Gemini, Copilot and AI Mode captured from the marketplace; AI Overviews needs the
SERP API and a zone; Perplexity's collector is auth-walled (stays on the API); grounded Claude with
`max_uses` 1 measured at about $0.045 direct / $0.027 batch per answer. Built: migration
`20260907120000_visibility_v3_pipeline.sql` (NOT applied), `lib/visibility/v3/**` (neutral request
builder, four API adapters incl. Claude batches, collector client + ingest + webhook, brand-agnostic
analysis, stores with claim lock, worker with fallback, rolling scheduler + shadow, 5-minute tick,
budgets, canary, kill switch, alerts, read model), routes, dashboard UI (roster, Brand Battle,
progress strip, methodology, alerts, verbatim mentions, collection settings), and the legacy primed
scan path deleted. Gates at checkpoint `8ac0b3c`: tsc clean, 171 tests, next build green. Three
adversarial reviews produced 1 critical (webhook ingestion), 6 high and many medium/low findings,
all recorded unfixed in [[Scan v3 Review Round 1]] with file ownership for the fix pass. Not pushed;
nothing touched the live database. Feature note: [[Visibility v3 Pipeline]].

## 2026-09-07 — Upgrade trigger and upsell design parked as the gate for V1.5 / V2

Founder instruction: why a customer upgrades from Standard to Pro, and the recommendation,
cross-sell and upsell mechanics, are not designed and must be decided before any V1.5 or V2 work.
Recorded at the top of [[Deferred - V1.5 and V2]] with routing rows in START-HERE and CLAUDE.md so
it is raised first whenever V1.5 or V2 starts. Copilot / AI Overviews / AI Mode entry marked
superseded (now in Pro launch scope).

## 2026-09-07 — Pricing and collection decisions finalised

Founder locked Standard $29 and Pro $99 shapes, the collector-first architecture with API fallback
in a labelled series, grounded Claude on Pro with a one-search cap and Batch API, and removed the
downgrade options. Recorded in [[Pricing Discussion]] section 9 and [[Decision Log]]. Next: the
Gemini collector pilot and grounded Claude measurement, then the production rebuild (feature plan
PDF in `docs/Feature Plans/`).

## 2026-09-06 — Pricing Discussion note added; plan shapes recosted on the collector path

New note [[Pricing Discussion]] in 01-product records the day's measured per-engine costs, the
Stripe fee scenarios, Standard ($29, 30 prompts, weekly, pick 3 engines, 4th at +$19) at 77 to
82% margin and Pro ($99, 80 prompts, every 3 days) at 67% with all seven engines and Claude
model-only, or 49% with grounded Claude. Gemini via the Bright Data collector proposed (pending a
free pilot). Competitor pricing verified and saved as [[Competitor Pricing 2026-09]]: Adein is
the cheapest like-for-like four-engine offer at both tiers. Open: Pro engine list, grounded
Claude measurement, Gemini collector pilot, AI Overviews collector price, Stripe account country.

## 2026-09-06 — Bright Data ChatGPT collector pilot: 90/90 fresh answers, $0, India-correct

Verified Bright Data's "ChatGPT Search by Prompt" scraper (docs, license, price $1.50/1k after
5,000 free/month; notes in `dry-run/cost-probe/VENDORS-collection.md`). Token stored as
`BRIGHT_DATA_API_TOKEN` via `scripts/set-env-key.sh`. Only uppercase `country` codes work; the
`geolocation` field returns nothing. Pilot: same 30 prompts x 3 reps, country IN, three separate
jobs (`dry-run/cost-probe/2026-09-06-brightdata-pilot/`, `bd-run.mjs`). Result: 90/90 records,
0 errors, 90 distinct send timestamps, jobs took 363/175/255 s for 30 prompts, search ran on 94%,
shopping cards on 41% (13 prompts), mean 4.9 citations, model field `gpt-5-6` on 14 records and
null on 76. Cost $0 (free tier), $0.135 at list, plus $0.27 Haiku analysis. Country IN made
answers Indian on prompts with no India cue (credit cards: HDFC Regalia, Axis Atlas; car insurance:
ICICI Lombard, HDFC ERGO; protein: MuscleBlaze, Nutrabay) where the API answered for the US.
Brand-set agreement vs the API baseline is low (recall 51%, top pick 40%) and within-collector
consistency 0.49 vs API 0.54. Differences and risks catalogued in
`dry-run/cost-probe/COLLECTOR-vs-API-differences.md`. Decision pending founder review.

## 2026-09-06 — Downgrade test: cheaper ChatGPT and Claude models change the measurement

Same 30 prompts x 3 reps against the benchmark baseline, plus two reviewer agents reading answers
side by side. gpt-5.4-mini with `search_context_size: low` is a no-op (identical cost). Dropping
the reasoning parameter halves ChatGPT cost ($0.016 vs $0.036) but halves search too and matches
the baseline top pick on only 35% of prompts. gpt-4.1-mini (~$0.013 billed) is stale (all queries
dated 2024) with polluted citations. Claude Haiku ($0.003 vs $0.008) flips India skincare top picks
to global mega-brands and hallucinates more. Decision: keep gpt-5.4-mini reasoning-low and
Sonnet 5; downgrades are labelled tradeoffs only. Baseline rep-to-rep brand agreement is ~0.54,
which justifies multi-sample cadence. Harness gaps found: no market/language in the generation
request, grounded flag must follow actual search use. Report: `dry-run/cost-probe/DOWNGRADE.md`.

## 2026-09-06 — Four-engine cost benchmark run; Pro cadence unaffordable at $59

All four engine keys are now in `.env.local` (OpenAI key replaced with the founder's own,
Perplexity and Gemini added via the new `scripts/set-env-key.sh` dialog). A standalone neutral
harness (`dry-run/cost-probe/run.mjs`) ran 30 mixed-category unbranded prompts x 4 engines x 3
repetitions (360 answers) plus a separate Haiku analysis pass, for $6.57. Launch configuration
benchmarked: gpt-5.4-mini + web search, claude-sonnet-5 model-only, sonar, gemini-3.8-flash +
Google Search (thinking low). Prices verified against official pages the same day.

Result: **$0.073 per prompt across four engines** incl. analysis. Standard (30 prompts, weekly)
= ~$9.50 LLM/month, ~52% gross margin at $29. Pro (60 prompts, every 3 days) = ~$43.80 LLM/month,
~15% margin at $59, 35% at $79. ChatGPT is half the cost (search content billed as 13k input
tokens per answer); Gemini bills grounding per query ($14/1k) and ran no search on 46% of
answers. Full report: `dry-run/cost-probe/2026-09-06-full/REPORT.md`; machine-readable
`results.json`. Decisions pending (founder): Pro cadence, ChatGPT search depth or model, prices.
The product scan path is still the primed single-call pipeline; the harness is the target design.

## 2026-09-05 — Codex connected to the shared vault (via Codex)
Added root `AGENTS.md` with the shared vault path, entry-point and selective-retrieval rules,
task-to-note routing, recall/write behavior, contradiction guidance, and secret-handling rules.
`CLAUDE.md` remains unchanged; Claude Code and Codex now use the same `docs/brain/` knowledge
vault. Clarified that `/vault` is a conversational trigger here, while native Codex slash-command
autocomplete is not registered by `AGENTS.md`. Installed the global Codex skill `vault`, invoked
as `$vault`, for explicit vault loading.

## 2026-09-05 — Future Evolution Strategy saved (via Codex)
Added [[Future Evolution Strategy]] to the product section and indexed it in [[HOME]]. The note
captures the proposed evidence-first scan redesign, Standard/Pro cadence, recommendation flow,
pilot sequence, cost optimisation, category intelligence, and staged services marketplace.

## 2026-08-25, video format replaced; the founder's video plan became the agent

The founder supplied a complete **video series plan** and it was installed as the operating
manual for all Adein video. Full record: [[Video Series]].

**What changed.** Video moves from the animated fake group chat (90 to 180s, Adein silent, held
since 2026-08-22) to a **30 to 90s story world**, default 45 to 60s, with speaking characters,
shot lists, camera and editing direction, thumbnail concepts and a 7 to 15s Wednesday teaser.
Adein now speaks, sparingly, and delivers the investigation trigger, the reveal or the final
insight.

**What was installed.**
- `~/.claude/skills/cleraeo-video/SKILL.md` rebuilt from 1.5KB to 26KB: the founder's 28
  sections verbatim, plus a §29 carrying forward the house rules that survive the change.
- New vault note [[Video Series]], indexed in [[HOME]].
- [[Content Agent]] §"The video series format" marked SUPERSEDED, the chat-thread text kept
  collapsed for history. Weekly-contract row 8 corrected from "chat-thread, 90 to 180s" to the
  Saturday 30 to 90s video.

**The cast is now specified in full.** Core seven for month one (Adein, CMO, SEO Person, D2C
Founder, Agency Account Manager, AI Answer, Competitor) and seven held back until 10 to 15
videos in. Two rules carry real risk: the SEO Person is never made to look stupid, and AI Answer
is never goofy. The Competitor never speaks.

**Workflow is now gated.** Five scored story directions first, reject under 75, founder selects,
only then a full script. Package quality gate is 80/100 minimum.

**Cost fallout.** Four scripts written earlier the same day (two episodes, two teasers, for
`the-76-8-split` and `the-purchase-coin-flip`) are in the retired chat-thread format. Their
insights, evidence and captions survive; the scripts need rewriting or retiring. Awaiting the
founder's call.

**Unchanged.** Rendering is still paused. Nothing has ever been published.

---

## 2026-08-24, Orbital Abstraction visual system built; carousels became generative

The `cleraeo-carousel` skill was rebuilt from a thin router into the full visual system.
Full record: [[Orbital Abstraction Visual System]].

**The problem.** Direction 3a mapped nine meanings onto one construction, a concentric ring
series, so every post looked the same and only the bullseye moved. Worse, a contact sheet
rendered at 160px showed the hairline geometry was **invisible at feed size**: the device
defining the whole direction did not exist where the scroll decision is made.

**The fix.** 16 construction families, each pinned to a meaning nothing else can express,
selected by what a frame says rather than at random. Five of them are container families that
place content on a lifted panel with the orbit geometry cropped behind it. Both light and dark
ship, using the real `.site-light` tokens.

**Gates now enforced in code, each found by looking at a render:**
- **Mass rule.** Every frame needs a filled disc 88px+, a stroke 8px+, 20+ elements, or a panel.
- **Reserved bands.** No filled shape may touch the type block, footer or lockup. Caught five
  real collisions on the first deck, including a disc on the footer and nodes on two headlines.
- **Story safe zones** plus a block-height estimate, because checking where a block starts
  misses overflow into the footer.

**Founder rulings recorded:** no em dashes anywhere (this **reverses** the original 3a spec);
type stays cornered, settling the conflict with Content Agent section 12; quote cards use Inter
not Instrument Serif; X and Reddit are text only with no canvas; a family must name a meaning
nothing else can, or it is cut.

**Deleted at founder instruction:** the third-party `instagram-carousel` skill (420x525px,
Poppins, silently overrode the Adein system) and the old thin `cleraeo-carousel`.

**Open conflict, needs a ruling.** The dry-run deck names **seven engines** in two places that
read as measured monitoring, but FR-2 and [[Product Overview]] say **V1 monitors four**, with
Copilot dropped. Seven is right for the free readiness scan and for category education; anything
describing repeated measurement must say four until V1.5. Treat a seven-engine measurement claim
in a carousel as a blocker until ruled. Same class of error as the Copilot tile in
[[Workspace Hub]].

**Dry run only.** First deck at `content/drafts/ai-answers-are-not-rankings/` in both themes
plus three stories. Nothing published, section 42 holds.

---

## 2026-08-23 — Content agent gaps closed; first full weekly dry run
**Four gaps found and filled**, then one complete weekly cycle run end to end through the
skill stack. Nothing published — §42 holds.

**1 · The renderer could ship a blank slide on a clean exit.** `check()` only guarded
*over-length* copy, and `audit.mjs` only measures text that **exists** — so a missing or
misspelled field rendered as an empty string, passed every measured check and exited 0.
Found by rendering a `cover` with `title`/`sub` instead of `headline`/`kicker`: the slide came
out with an eyebrow, a footer and a void where the headline belonged. Fixed with a **closed
schema gate** in `build-carousel.mjs` that runs before Chrome starts (missing/blank required
field · unknown field name · unknown slide type → exit 2, nothing renders), plus an
**`empty-element`** check in the auditor as the backstop. Verified: the original bad deck now
exits 2 and names the fix; a deck exercising all ten slide types exits 0 in both styles.

**2 · The weekly deliverable contract had no home.** It lived in `references/weekly.md`, which
the workspace rebuild deleted, leaving §34 with a day rhythm but no output floor. Restored into
**`cleraeo-content-os` §34** as a table, with the video length corrected to §20's 45–60s (the
old note said 90–180s).

**3 · `drafts/` and `archive/` did not exist** though the skills write to them. Created.

**4 · Advisories printed twice** — the warning list accumulated across the per-slide and PDF
render passes, inflating the count. Deduped.

**First dry run: "The 76/8 Split"** — `content/drafts/the-76-8-split/`. Flagship scored 91/100
from a 12-idea round. Spine: AI Overviews take 76% of citations from top-10 pages, standalone
assistants 12% (Ahrefs, 15,000 queries, July 2025). Delivered the full §34 contract bar the
blog draft, which was declined under §33. Two ideas were **rejected on sourcing** (§38) — the
"68% zero-click" and "earned beats owned" figures trace only to vendor blogs, not a primary
source. Carousel and stories both render **exit 0, zero defects, zero advisories**.

**Note:** `cleraeo-content-os/CONFLICTS.md`, referenced in the 2026-08-22 entry below, no
longer exists. Its six conflicts were absorbed into the Master as resolutions (7–9 slides,
80/100 gate, video paused, cast locked, stories lock). The pointer below is stale, not the
decisions.

## 2026-08-22 — Content Operating System installed; 7 third-party skills added
Founder issued the **Adein Content Operating System v1.0** and a skill hierarchy:
**Master Skill = brain · installed skills = tools · platform rules = execution · human approval
= publishing gate.** Built as `~/.claude/skills/cleraeo-content-os/` plus six sub-skills
(`cleraeo-brand`, `-carousel`, `-linkedin`, `-x`, `-reddit`, `-video`), with brand truth split
into `content/brand/{visual-system,voice,characters,product-truth}.md` and content folders
`ideas/ approved/ published/ archive/`.

**The Master resolves the open cast question** — Marketer · CMO · SEO person · AI · Competitor ·
Adein. The Orbi-derived names are formally retired.

**Six conflicts logged** rather than silently resolved, in `cleraeo-content-os/CONFLICTS.md`:
carousel length (Master 7–9 vs the 3–8 cadence lock) · quality gate (80 vs 75) · video (Master
schedules it, founder paused it) · content mix (different axes, both apply) · cast (resolved) ·
stories (lock holds, Master silent).

**Seven third-party skills installed** at founder request: `instagram-carousel`,
`carousel-generator`, `claude-carousel` plugin, `linkedin-marketing`, four Reddit skills,
`x-thread-writer`. One failed — `kvsdileep/linkedin-writer` has malformed YAML frontmatter.
**Three breach the publishing gate:** `reddit-post` and `reddit-cultivate` auto-post by driving
Chrome over AppleScript (both scored High Risk), and `linkedin-marketing` publishes via the
third-party Publora API (6 Socket alerts). Flagged for disabling; drafting use only.
`carousel-generator` outputs ChatGPT Image prompts including typography, which breaches the
no-image-model-typography rule — restricted to story architecture per Master §28.

---

## 2026-08-22 — Instagram Creative Director brief; content-agent defect fixes
Founder issued a full **Instagram creative brief** — positioning, reference weights (Orbi 25 /
Duolingo 20 / Mailchimp 20 / Grammarly 15 / Notion 10 / Figma 10), a 40/30/20/10 feed balance,
five content families (STORY · AI · INSIGHT · CULTURE · PRODUCT), grid and thumbnail rules, a
banned list, and a hard **≥75/100 ten-axis quality gate**. Recorded in
[[Instagram Creative Director]]; operational copy at
`~/.claude/skills/cleraeo-content/references/instagram-director.md` and wired into the skill's
load order, generation steps and self-check gate.

**Supersedes** the 2026-08-05 `vivid` lock (saturated rotating gradients on Instagram): the
brief requires a neutral black/off-white/grey foundation, **one** strategic accent, and colour
carrying hierarchy rather than decoration. `slides.css` has not been rebuilt yet, so the
renderer still emits the old style — flagged in both notes rather than glossed.

**Two defects fixed in the content agent:**
1. **Video length contradiction** — six places (`SKILL.md` ×2, `weekly.md` ×3, `channels.md`)
   still specified a "40–45s office sketch" while `video-series.md` and the *binding*
   `preferences.md` rule specified the **90–180s chat-thread** format. The self-check gate was
   actively forcing correct scripts back to the wrong length.
2. **Carousel overflow protection was a character-count guess** ("will likely clip"). Replaced
   with `assets/audit.mjs` — measures the rendered DOM for clipped text, a 22px font floor, and
   WCAG contrast against the true background including gradients and gradient-filled text.
   Renderer now exits **2** on any defect.

Audit of the 2026-08-15 deck (first run of the new gate) confirmed by measurement what a visual
review flagged: hero stat `1%` at **2.97:1**, `THEN` label at **1.89:1**, page counter failing
**8 of 10** slides in both styles; 12 defects vivid, 11 editorial, 2 stories. Two false-positive
classes were found and eliminated first — the decorative glow at `bottom:-300px` inflating
`.slide` scrollHeight on every slide, and background-colour being read *under* an opaque
gradient. **Video generation paused** at founder's request: scripts and specs only, no MP4,
pending a separate video-director brief.

**Visual system rebuilt to the brief, and Adein wired in.** `slides.css` replaced (old file
kept as `slides-legacy.css`): neutral near-black ground, **one** accent (`#14e3d3`) marking the
single most important thing per slide, every composition anchored top-and-base instead of
centre-floated, a persistent progress rail replacing the counter that was failing contrast on
8/10 slides, and punch reduced from 1-in-3 rotating gradients to **one accent-ground slide per
deck** (renderer warns above one). Two new slide types **draw** proportions instead of typing
them — `dots` (100 cells, N lit) and `bar` — which is the change that makes "1%" legible at
thumbnail size.

**Adein** arrived from the founder as `Adein/assets/cler-mark.svg` — a full character (off-white
body, teal halo and orbit dots, black face), not the orbital logo mark. Copied to
`skills/cleraeo-content/assets/cler/cler-neutral.svg` with fixed width/height stripped and every
part classed (`cler-body`, `cler-halo`, `cler-dots`, `cler-face`). A per-ground recolour was
built and then **removed on founder instruction — "only use the white one".** Character
consistency over per-slide contrast tuning, which is the Duolingo principle in the brief. His
body fill is 1.4:1 on the teal accent ground, but checked against a render his black face
carries him and he reads fine; light paper is the one ground he cannot survive (off-white on
off-white) and the renderer advises against it. Opt in per slide with `"cler": "right" | "left"`. Note this supersedes the 2026-08-04 "sphere with an aperture"
description — the founder redesigned him.

**Six defects found and fixed during the rebuild**, four of them invisible to the eye:
`space-between` over flat sibling lists scattered three blocks into a hole mid-frame · the
orbital mark went teal-on-teal and disappeared on punch · the decorative quote glyph had no
style and would have rendered at browser-default 16px · a speculative margin rule collapsed the
bar caption's spacing · `story-tap` was absolutely positioned at a fixed offset and landed on
the headline · `padding-right` failed to clear the mascot because padding stays inside the
border box, so the element still measured full width (fixed with `margin-right`).

**New auditor check: `mascot-overlap`.** Stacking order settles which element paints on top; it
does nothing for legibility. The check caught a story headline running straight through Adein's
body and then caught the padding-vs-margin bug on the retry. Regression is green across all six
render paths — carousel vivid and editorial, stories, both with and without Adein, and light
theme — **zero measured defects**.

**Two founder calls, same day.** (1) **Adein the mascot stays; the cast changes.** Adein —
sphere, aperture, three orbiting dots, level ring, never speaks — is drawn as **deterministic
SVG** extending the `.om-ring` / `.om-dot` mark already in `slides.css`. No mascot artwork
exists anywhere on disk (verified) and none is needed, which is the same reason AI video was
rejected for it in 2026-08. The Orbi-derived cast (Sandra, Marc, Megan, Brian) must **not** be
reused — the brief bans copying characters, so an original Adein cast gets proposed once and
kept consistent. (2) **Instagram cadence: 1 carousel (3–8 slides) + 3 stories per week**, down
from 8–10 slides and 2–3 stories. Propagated through `weekly.md`, `carousel.md`, `stories.md`,
`channels.md`, `SKILL.md` and the binding `preferences.md`. Consequence flagged: stories expire,
so the carousel is the only grid tile — the brief's "first 9–12 posts" grid takes 9–12 weeks
unless batched.

---

## 2026-08-20 — New-design marketing site LIVE on adein.ai; old UI retired
The Claude Design handoff (homepage light+dark, pricing, resources, free scan) was implemented as
a React/Vite site (`adein-lp-react`) and took over **adein.ai** the same day. Then the
rest of the site was rebuilt in the new design too — 17 articles, 22 glossary terms, privacy,
terms, a `/demo` page, and the **real GEO audit at `/scan`** against the existing API — with
**every route prerendered to static HTML** (titles, meta, canonicals, Article/FAQPage/DefinedTerm
JSON-LD) so crawlers and answer engines get full content. `adein-website` was cut down to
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
but **not yet run** · D4 brand is "Adein", orbital mark everywhere (Sidebar's letter "C"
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
No product code. Second pass the same day, on the founder's call that the vault holds Adein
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
  of, in the separate `adein-website` repo. Recorded below. → [[Marketing Site]]
- New open question #16: a standalone Adein agent running outside Claude Code, on a local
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
"Adein" (`znhtousavyecdkkuooys`) is unused and has no limiter table at all. Verified by
reading a live throttled row while unblocking the founder's own IP. Also recorded: blocked requests increment
the counter (an IP reached 33 against a limit of 10 by retrying), and the window is fixed to
the top of the hour rather than rolling.

---

## 2026-08-11 — Marketing site: competitor comparison pages removed
Founder instruction: "remove the competitor head to head. We want to preach and educate, not
the competition head on — we will end up inviting our customers to them." Deleted `/compare`,
its four `[slug]` pages, `compare-data.ts`, the "Adein AI vs the field" block on Resources,
both footer links and the sitemap entries. `/compare` 404s in production and no page on the
site names a competitor. Same pass: pricing plan cards fixed in light mode (the featured price
used a white→teal gradient that vanished on the light card), learn cards to a 2+2 grid, and the
`llms.txt` footer link hidden while the file itself keeps serving — it is a live GEO signal for
our own domain and the exact thing we tell customers to ship.

---

## 2026-08-12 — Marketing site: narrative rework, engine rail, one type scale
`adein-website` (separate repo, `main`, pushed). The founder review on 08-11 drove the hero
iterations; they landed here.

- **Hero** — NEW badge and eyebrow dropped, headline lowered, explanation presented as an
  engine "answer block" with four chips left of centre. The sentence now names all three jobs:
  track, fix, measure. A rail pinned to the hero foot lists all seven engines from the shared
  `ENGINES` config, so it cannot drift from the pricing page. Scrolls under 1100px, hidden
  under 720px.
- **"Why now" band** between hero and product story: Gartner stat, what Adein does, who it is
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
`adein-website`, seven commits. Explanatory homepage rebuild, evidence pills, a 50-chip hero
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
  logo**, ported as `app/components/OrbitMark.tsx` (same SVG as adein-website's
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
This vault (`docs/brain/`) built from the repo, `product-docs/`, the external Adein folders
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

## 2026-10-08 — via Codex: V2 brief generator release hardening

Audited and hardened the uncommitted Recommendation Quality V2 brief generator on `feature/rec-quality-v1`. Added complete stale-input detection, real-page URL fallback, deterministic plus independent semantic card/condition/disclosure/scope validation, bounded paid calls, in-lock regeneration enforcement, optimistic `last_seen_at` persistence, exact updated-row checks, direct API weekly-lock enforcement, safe regeneration retry state and accessible status/error announcements. Two adversarial review tracks were rerun after fixes until both reported zero remaining bugs in scope. Gates: TypeScript clean, 611 tests pass, production build pass, changed-file ESLint clean, full ESLint 0 errors (54 existing warnings), production dependency audit 0 vulnerabilities. No paid model call, database write, migration, commit, push or deployment.

## 2026-10-08 — via Codex: public crawler policy hardened before deploy

Closed the release-audit gaps introduced when domain verification stopped gating public-page reads. The shared crawler now applies a brand-host and robots-path policy to the initial URL and every redirect hop; sitemap, child-sitemap and fallback discovery check the policy before fetching; Site Health, grounding, facts, competitor discovery, llms.txt and the public readiness checker pass the policy through; and robots.txt `429` pauses crawling instead of being treated as a missing file. Added regression coverage for foreign-host/disallowed redirects, 429 handling and disallowed discovery paths. No migration or deployment was performed.


## 2026-09-09 — via Codex: final LLM audit

Audited final-llm-setup at 87999c0, corrected confirmed security/collector/scoring/UI findings locally, and completed automated and local SQL verification. See [[Final LLM Audit 2026-09-09]] and dry-run/final-llm-audit/REPORT.md. Production remains NO-GO; no commit/push/merge/deploy/paid scans.


## 2026-09-10 — via Codex: focused hosted launch check

Verified unchanged audited source and read-only Vercel/Supabase state. Identified production branch/settings/schema setup blockers; no deployment or paid checks. See [[Final LLM Audit 2026-09-09]].


## 2026-09-10 — Production release: merge, fixes, migrations, Bright Data dropped

Merged 33 commits to `main` (scan v3 rebuild, scoring/publication rebuild, Oxylabs collector,
final LLM audit fixes). Fast-forward, no conflicts. Then an adversarial audit of the merged tree
found 14 issues; 3 were false positives from a stale vault claim that `shared_rate_limits` was
unapplied (it was applied by hand on 2026-08-09 and never stamped). The other **9 were fixed**:
the Visibility Quadrant plotted the brand on the v3 mention rate and competitors on the retired
composite, the v3 engine tile showed two different unlabelled numbers, `analyseAnswer` returned
"ok" when the analysis LLM had failed, ScoreChart crashed on an empty trend, `completeRun`
orphaned paid answers on a spend block, two v3 routes queried absent tables ungated, and three
panels read tables with no writer left. Gates: tsc clean, 381/381, build green.

**All four pending migrations applied.** Ledger now 31, matching the 31 files. While applying,
a trimmed copy of the v3 pipeline file created `visibility_v3_monthly_spend` without its
revoke/grant, leaving it callable by `anon` — with a null workspace argument it aggregated spend
across every workspace. Caught by the Supabase security advisor, fixed, verified service_role
only, and the migration file now re-asserts the ACL after its final definition so a replay cannot
repeat it.

**Vercel production branch switched** from `feature/design-8b` to `main`. Production had been
serving `ced03c5` from 4 September; pushes to `main` had been deploying nothing.

**Bright Data dropped** (founder decision). ChatGPT via Oxylabs, falling back to the OpenAI API;
Gemini, Claude and Perplexity via their own APIs. This costs `ai_overview`, `ai_mode` and
`copilot`, which are collector-only and 400 on Oxylabs — parked, not cancelled. Requires no code
change: `methodFor` already routes to `"api"` when no collector vendor can serve, and unconfigured
engines are filtered out of the roster.

**The 5-minute tick moved out of `vercel.json`** to pg_cron + pg_net inside Supabase. Hobby caps
cron at once per day and *fails the build* on anything faster; a daily tick would expire every
scheduled collector run at its 30-minute deadline and discard paid work. GitHub Actions rejected:
private repo, 2000 free minutes/month. Full reasoning in [[Visibility Tick Scheduling]]. Revert to
Vercel cron after upgrading to Pro — steps are in that note.


## 2026-09-11: tick infrastructure, sign-in copy, and the three remaining jobs

- `f1fc4c9`: the sign-in panel said "Engines wired today: ChatGPT and Claude", hardcoded. It now
  reads the live engine-availability map server-side. Gates green (tsc, 381/381, build).
- pg_cron 1.6.4 and pg_net 0.20.4 enabled (migration `enable_pg_cron_pg_net_for_visibility_tick`,
  no repo file). The founder added the Vault secret `visibility_tick_secret` through the dashboard.
  The cron job is **not** scheduled.
- **Correction to the 2026-09-10 entry:** the ledger is 33, not 31. The ACL fix and the pg_cron
  migration were applied after that count, and neither has its own file in the repo.
- Tick requests reported as sent from Postgres on 2026-09-11 (a wrong-secret probe, then a real
  tick the founder had not approved) are **unverified**. The read-only check is in the handoff.
- Founder requirements: a $10 per-brand spend cap that holds until the founder resets it, and an
  admin panel to reset it. Neither exists. The 5-minute cadence is on hold while the founder's
  team checks whether Oxylabs can call back instead of being polled.
- Standing rule recorded: nothing is fired without the founder's explicit yes for that action.

Handoff: `HANDOFF-2026-09-11.md` at the repo root.

# 2026-11-25 — branch release audit (via Codex)

Reviewed `design/system-revamp` against `main` across all 27 commits. Removed the dashboard import of the local demo fetch override. TypeScript, 649 JavaScript tests, Go race tests, lint, production build, and full npm dependency audit passed. The test and lint scripts were adjusted to work with the existing local environment and ignored temporary scripts. Local unauthenticated access checks passed. Signed into the local production build with a disposable account and checked all redesigned navigation sections, both themes, no-data states, and a populated tracked-prompts table. A 375px check revealed a full-screen mobile sidebar; fixed and re-verified its collapsed header and navigation. Adversarial reviews found and fixed a robots-policy bypass, a partial-day prior-window error, an implicit seven-day v3 scope override, keyboard-inaccessible chart controls and dialogs, period mismatches on Sources/Recommendations, a recommendation badge inconsistent with the selected period, and fabricated competitor `±0` changes. A read-only local v3 run showed the corrected default scope label. Populated visibility charts and GA4 visits remain unverified for this account. See `docs/reports/2026-11-25-branch-release-audit.md`; the branch is not yet certified for deployment.

The official Go vulnerability scan initially found 16 reachable standard-library issues under local Go 1.26.5. The API now requires Go 1.26.11 in `go.mod`; race tests passed and the vulnerability scan reported no findings under that patched version.
