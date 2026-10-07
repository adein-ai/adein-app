# Current Status

## 2026-10-08: Recommendation Grounding V1 live in production

- `main` = `5c3278a`, deployed; migration applied. Scans run as before; recommendations are grounded against each brand's site from the next 06:00 UTC cron. Domain verification no longer gates reading public pages.
- Watch after the first cron: how many recs land as `held` per brand (admin brand page), and whether any brand's site could not be read.
- Uncommitted on `main` (deliberate): SEO docs, roadmap, MCP plan, misc vault notes, Onlinesurvey.ai client report (never commit).

## 2026-09-27: seven-brand dry run agreed; Gemini moves to the Bright Data collector first

**Start with `HANDOFF-2026-09-27.md` at the repo root.** Supersedes the 2026-09-19 six-brand entry below.

**Production now:** `main` = `1d83c24` (parallel engines + onboarding allows 25 prompts), live and Ready on Vercel. The app is served at **`app.cleraeoai.com`**; `cleraeo-final.vercel.app` 307-redirects there; preview deployments sit behind Vercel SSO.

**Dry run, as agreed with the founder (2026-09-26/27):**
- **7 brands**, 25 prompts each, 4 engines (ChatGPT, Gemini, Perplexity, Claude), no plan limits.
- **7 scans per brand:** the founder's own onboarding scan is Day 0, then Days 2, 4, 6, 8, 10, 12. All 7 brands onboarded the same day.
- **Accounts:** `shuklatejanshu+dryrun01@gmail.com` to `+dryrun07`; Claude generates each password into `dry-run/accounts.local.csv` (git-ignored) and copies it to the clipboard one at a time, never printed. The founder signs up and onboards each brand personally, entering the 25 prompts. Prompt mix limit (2026-09-29): at least 13 Discovery, at most 6 Branded, at most 6 Comparison per 25 prompts.
- **Screenshots after every scan**, one folder per brand with a subfolder per scan day (`dry-run/brands/<brand>/day-00/` ... `day-12/`). The capture script logs in, so the founder launches it. **One 2 to 3 page report per brand after Day 12**, from all screenshots and stored data.
- **Cost:** about **$95** for 49 scans with Gemini on Bright Data (about $123 if Gemini stayed on the API). Caps: $20 per brand, $140 fleet. Oxylabs needs about 1,255 results; about 140 were used by the 2026-09-26 collector test.
- **Cross-account isolation** must be re-checked (the Settings/Team section landed after the last review).

**Order of work:** (1) fix the app URL settings after the domain move, (2) clean slate, (3) Gemini to Bright Data, (4) dry-run override, capture script, report generator, isolation check, (5) Day 0. Then the founder's parked changes in [[Latest Feature Changes]].

**Open risks from the domain move (not yet checked):** `NEXT_PUBLIC_APP_URL` in Vercel Production still reads `https://cleraeo-final.vercel.app`, which now redirects; Oxylabs callbacks and auth email links may use it. Supabase Auth Site URL and redirect allow-list likely still list the old domain.

**Clean slate (founder's action; Claude's delete was blocked by the safety classifier):** delete users `cleraeo.e2e.0719@gmail.com`, `shuklatejanshu+pilot01@gmail.com`, `dummy.cleraeo.test@example.com`, `shuklatejanshu+dummy01@gmail.com`, `shuklatejanshu+dummy02@gmail.com` and workspaces Minimalist, Avvatar Protein, Acme Corp. **Minimalist is unpaused and still spending on scheduled scans.** Keep Dot & Key (paused, grant reason renamed to `archived Dot & Key pilot ...` so the dry-run override skips it) and the admin `iamtejanshu@gmail.com`.

## 2026-09-19: six-brand dry run is the current founder plan; activation remains pending

The final dry-run decision is recorded in [[Dry Run Cadence Decision]] and supersedes the earlier
10-brand direction: run **6 brands**, with **7 full four-engine scans** on Days 0, 2, 4, 6, 8, 10
and 12. Set a $20 per-brand variable-usage cap and $120 fleet ceiling. The retired two-brand pilot
is now only a non-production verification of the required scheduler override, not the production
campaign. Before Day 0: the new Oxylabs account must show its full 2,000-result trial allowance;
one controlled ChatGPT collector scan must pass; the five-minute production heartbeat must be
verified; and the dry-run-only override must be tested. Do not purchase Oxylabs Micro solely for
this run.

## 2026-09-14: visibility reporting cleanup preview-deployed; production unchanged

The `fix/scan-based-visibility` working tree now has one customer-facing AI Visibility measure,
invariant coverage for equal numerator/denominator/percentage across comparable surfaces, a
day-one baseline that excludes Fresh Checks and open runs, clearer Overview/Citations/Brand Battle
cards, and Fresh Check labelled as an unpublished diagnostic. TypeScript, 411 tests, lint, Go API
tests and a production build pass. The exact-publication-cohort schema change was applied to the
production database (four nullable columns, verified present); `ed3cb35` is live as a ready Vercel
**preview**. Production remains on `main` until the preview dashboard is signed into and checked.

## 2026-09-14: Oxylabs callbacks live, Oxylabs trial expired, test-run dashboard fixes

**Start with `HANDOFF-2026-09-14.md` at the repo root.**

- Production `main` = `c1f075a`: Oxylabs callbacks (`/api/webhooks/oxylabs`, `OXYLABS_CALLBACK_SECRET` set in Vercel), submits one prompt at a time (2+ concurrent hit Oxylabs' ~10/s limit and lost 3 to 6 of 16 prompts), status reads 8 at a time; progress box removed; engine tiles show only %; trend chart always has axes.
- Committed locally, not pushed: `fix/scan-based-visibility`. Test accounts (grant reason starting "dry-run") show every card from the newest scan; competitors table uses mention rate for everyone; Brand Battle's blended score replaced by average position.
- Oxylabs trial expired (401 on every request): ChatGPT fails each scan until renewed. OpenAI fallback key still invalid.
- Measured: Oxylabs answer time dominates (last answer 58 to 348 s); prompt count barely matters; callbacks save up to 60 s. Fresh checks run engines one after another (2 min 44 s, about 1 min 55 s if parallel; not built).
- Dry-run license rules and scheduling are parked until the founder says.

## 2026-09-12 (evening): dashboard cleanup live; founder account and the 10 brands next

- Production `main` = `aa3fe9f`: the command center plus the dashboard cleanup. Supabase has 34
  migrations. The 5-minute tick is scheduled.
- v3 is on for Minimalist, and for Dot & Key if the founder updated `VISIBILITY_V3_WORKSPACES`
  (not confirmed).
- **Gap:** the Standard plan refreshes each prompt once every 7 days, so the dry run's "full
  scan every other day" needs a cadence change. Not done yet.
- **Founder queue, in order:**
  1. Create the new founder account.
  2. Set its id in `VISIBILITY_OPERATOR_USER_IDS`, plus `VISIBILITY_V3_ENABLED=true`.
  3. Run `delete-old-accounts.sql`.
  4. Start the Vercel Pro trial.
  5. Sign up the 10 brands (5 IN, 5 US).
- **Then Claude:** dry-run entitlements and markets for the 10 brands, and the cadence change.
  Details in [[Change History]].

## 2026-09-12 (later): command center migrated and pushed to `main`

Migration `visibility_admin_controls` applied to production with founder approval (ledger now
34); verified: both new tables RLS on and closed to `authenticated`, three `brand_profiles`
columns present, exactly one 10-argument reserve function. `main` fast-forwarded to `900c412`
and pushed; Vercel deploys from it. **Remaining:** `VISIBILITY_OPERATOR_USER_IDS` in Vercel
Production (no Vercel CLI on this machine, founder sets it in the dashboard), then a redeploy so
the variable is read. Until then `/admin` returns 404 for everyone, by design.

## 2026-09-12: command center built, waiting on the founder for migration + deploy

Branch `feature/dry-run-command-center` (local, not pushed) carries the operator panel at `/admin`
and migration 32 (`visibility_admin_controls`). Gates green: tsc, 381 tests, lint 0 errors,
build, local migration replay fresh + upgrade. Isolation review: safe for 10 separate accounts.

**Founder decisions taken in this session:** 10 brands (5 IN, 5 US), 7 alternate-day scans, all
4 engines, ~$180 at the measured $2.60 per full scan; 2-brand pilot first. Per-brand cap is set
from the panel, not hardcoded. Vercel Pro trial starts after the panel is live.

**To go live, three founder yeses in order:** (1) apply migration 32 to production; (2) add the
founder's auth user id to `VISIBILITY_OPERATOR_USER_IDS` in Vercel; (3) push the branch to
`origin` and merge to `main`. Then the founder signs in on the local server so both-theme
screenshots can be taken before the deploy go. The panel is read-only-safe before the migration
(shows a notice, controls disabled).

## 2026-09-11: production runs `main`; three jobs before the dry run

Supersedes everything below. **Start with `HANDOFF-2026-09-11.md` at the repo root.**

- Vercel's production branch is `main`, not `feature/design-8b`. `2b595c1` confirmed live;
  `f1fc4c9` pushed, its deploy not confirmed.
- Supabase ledger: 33 migrations. All four v3 migrations were applied on 2026-09-10, plus an ACL
  fix and pg_cron/pg_net. The repo has 31 migration files.
- 11 env vars added to Vercel Production. The v3 pipeline is on for Minimalist only.
- Engines: ChatGPT via Oxylabs with OpenAI API fallback; Gemini, Claude and Perplexity via API.
  Bright Data dropped, so AI Overviews, AI Mode and Copilot are off.
- The 5-minute tick is **not scheduled**. pg_cron, pg_net and the Vault secret are ready.

**Before the dry run:** (1) a per-brand $10 spend cap the founder can reset; (2) an operator admin
panel to reset it, which does not exist yet; (3) schedule the tick, pending the founder's team on
Oxylabs callbacks. Details and open questions are in the handoff.

## 2026-09-09 (later): branch pushed to origin as `final-llm-setup`

The work formerly described below as "local only" is now on the remote. Nothing else changed:
no merge, no migrations, no deploy.

```
origin/main              ced03c5   production. 27 migrations applied. UNCHANGED.
  |
  +- origin/scan-rebuilt    2413f05   pushed, NOT merged, NOT deployed. UNCHANGED.
       |
       +- origin/final-llm-setup  34526db   PUSHED 2026-09-09, +23 over scan-rebuilt
            (same commit as the local `feature/scoring-v3`, which is retained as a local alias)
```

Pushed to `origin` (Rusty29-Pipelined/cleraeo-final) only. The `shubham` remote was deliberately
not written to.

**Gates re-run immediately before the push, at `34526db`:** `tsc --noEmit` exit 0; `npm test`
370 passed / 0 failed; `npm run lint` 0 errors (57 pre-existing unused-var warnings). The
production build was not re-run: HEAD is byte-identical to the commit already gated green on
2026-09-09, and the working tree carried no tracked changes.

**Commit count, corrected:** 23 commits over `scan-rebuilt`, not the 21 recorded in the entry
below nor the 24 quoted in the session handoff. `git rev-list --count scan-rebuilt..HEAD` is the
authority.

**Still outstanding, unchanged by this push:** merge to `scan-rebuilt`, merge to `main`, apply the
four migrations in order, deploy. Production is confirmed still at 27 migrations, last stamp
`scan_live_events`, verified against the live project on 2026-09-09. Every item in the founder
setup list below still applies.

**Local env note:** `.env.local` now carries `OXYLABS_USERNAME` and `OXYLABS_PASSWORD`, so that
line in the setup list below is satisfied locally but not in production. `.env.local` still has
no `VISIBILITY_V3_ENABLED` and no `VISIBILITY_V3_WORKSPACES`, and still carries the legacy
`VISIBILITY_V2_ENABLED=true`, so a local dev server runs the legacy read path, not v3.


## 2026-09-09 — scoring rebuild + Oxylabs collector complete on `feature/scoring-v3`, nothing pushed

**Where the code sits — three layers, none of them deployed:**

```
origin/main            ced03c5   production. 27 migrations applied.
  |
  +- origin/scan-rebuilt  2413f05   PUSHED, +6 commits over main, NOT merged, NOT deployed
       |
       +- feature/scoring-v3        LOCAL ONLY, +21 commits, NOT pushed
```

The v3 neutral two-stage pipeline has **never reached production**: `visibility_v3_pipeline` is not
among the 27 applied migrations. `scan-rebuilt` is pushed but unmerged, so it is a clean rollback
point and remains untouched by this work.

**What is on `feature/scoring-v3`** (working copy
`/Users/tejsuniverse/Claude Code/ClerAEO/Codes/theAEO`):
1. The ten scan-rebuild rules: brand-evidence detection, mention-rate visibility, prominence index,
   prominence-only smoothing, scheduled publication, verification holds, cautious change reporting,
   two-decimal display, fresh-check isolation, traceable dashboard.
2. Oxylabs as the ChatGPT collector, Bright Data retained for ai_overview / ai_mode / copilot.
3. Per-engine generation concurrency caps (ChatGPT 4, Perplexity 4).
4. Fixes for 19 adversarially-confirmed defects plus the Perplexity and ChatGPT rate-limit bugs.

**Gates at last commit:** 370 tests, tsc clean, lint 0 errors, production build green, all 31
migrations replay clean plus the upgrade path on an already-migrated database.

**Four migrations are unapplied in production, and order matters:**
`shared_rate_limits` -> `visibility_v3_pipeline` -> `visibility_published_headlines` ->
`visibility_oxylabs_vendor`. Production stamps migrations by NAME, not filename timestamp; check
that at apply time. Migrations must land before the code that reads those tables.

**Release sequence, three separate approvals:** push `feature/scoring-v3` -> merge to
`scan-rebuilt` -> merge to `main` -> apply migrations -> deploy. The migration step is the
irreversible one and must not ride along with a branch push.

**Founder setup still required before production:** `OXYLABS_USERNAME` / `OXYLABS_PASSWORD` (a Web
Scraper API user, not an API key), plus the pre-existing `BRIGHT_DATA_SERP_ZONE`,
`BRIGHT_DATA_WEBHOOK_SECRET`, `VISIBILITY_V3_ENABLED`, `VISIBILITY_V3_WORKSPACES`,
`VISIBILITY_CANARY_WORKSPACE_ID` and an https `NEXT_PUBLIC_APP_URL`. Without Oxylabs credentials
ChatGPT falls back to Bright Data rather than failing, by design.

**Not done:** both-theme UI screenshots. The dev server reads production Supabase, which has none
of the new tables, so the new dashboard has no data to render. Decide whether to point a dev
environment at the local database or seed a staging workspace.

**Known and unfixed, deliberately:** competitor aliases have no schema column so competitors match
on name alone; `splitSeries` drops a losing collection method's rows from a window without
surfacing it; `ProminenceResult.analysedAnswers` and `VisibilityResult.analysedAnswers` count
different things; collector pricing uses one rate for both vendors; the `collector_build_changed`
canary is permanently dead for ChatGPT because Oxylabs records carry no page build id. Full list in
[[Open Questions]] and the 2026-09-08 entries in [[Change History]].

**Operational hazard:** killing a run mid-flight strands its budget reservations, which then count
against the monthly spend guard until cleared by hand. Seen three times on 2026-09-08/09, once
leaking $47.56 across 29 operations and blocking further runs. There is no sweeper.


## 2026-09-08 (later) — Scoring and publication rebuild built on `feature/scoring-v3`

All ten founder-ruled changes are **implemented**, superseding the "nothing implemented yet" line
below. Branch `feature/scoring-v3`, cut from `scan-rebuilt` at `2413f05`, six commits, not pushed.
Gates: tsc clean, 331 tests, lint 0 errors, production build green. One adversarial pass each on
logic and UI (single round, founder instruction).

The composite is gone from every customer-visible number. Visibility is the mention rate;
prominence is a separate, monotonic index; smoothing touches prominence only. The published
headline is now a stored fact with a batch identity, so a refresh cannot move it and a fresh check
cannot influence it. A 10-point movement opens one verification hold rather than publishing blind.

**Open, needs the founder:**
- Both-theme screenshots could not be taken: the dev server reads production Supabase, which has
  neither the v3 migration nor the new one. Decide whether to point a dev environment at the local
  database or to seed a staging workspace.
- The focused validation test (Minimalist, 40 unbranded prompts, 4 engines, 3 rounds, 480 answers)
  is estimated at **~$35** at the measured $0.073 four-engine per-answer rate. Needs budget
  approval; it has not been run.
- Production migrations remain unapplied: `shared_rate_limits`, `visibility_v3_pipeline`, and now
  `visibility_published_headlines`. Production has 27 migrations and matches by name, not by
  filename timestamp.


## 2026-09-08 — Scoring formula ruled, noise quantified, nothing implemented yet

Branch `scan-rebuilt` at `2413f05`, local in sync with origin, working tree clean of tracked edits.
Gates green: tsc clean, 275/275 tests.

The founder ruled the visibility formula (mention rate) and the SoV denominator (closed, minimum 3
competitors at onboarding) — see [[Decision Log]]. **None of it is implemented.** The scoring audit
found seven defects in the shipped composite, including a genuine inversion where more mentions can
lower the score, and a 32-point single-answer cliff verified against real data.

The volatility that triggered this (Minimalist 66.7% then 41.7%) is now explained and measured:
**42% of brand mentions vanish between identical runs**, driven by position, and the answer's
brand-list length varies by 2.9 brands. The structural finding is that **the 28-day window already
reads ~360 answers and meets the industry precision bar** — the volatility came from comparing single
24-answer rounds, which is not what a customer sees.

Next session picks up from [[Scan v3 Scoring and Noise]] section 8 (ranked fixes). Verify the 28-day
window aggregation first; it decides whether trends are reportable at all.

## 2026-09-07 — Scan v3 verification update (local, not deployed)

`scan-rebuilt` at `6b6d982` plus local fixes: 272 automated tests pass, TypeScript and production build pass, production dependency audit reports zero known vulnerabilities. All 29 migrations apply on free local Supabase; all 10 database/security/recovery scenarios pass. Real four-engine IN/US tests are recorded in `dry-run/scan-v3-verification/`. Final UI screenshots, billing reconciliation and hosted configuration remain gates. Production migration is unapplied. See that folder's report for the latest live results.


*As of 2026-08-16. Update this note whenever the answer to "where are we?" changes.*

## Update 2026-09-04 (supersedes the lines below where they conflict)

**Update 2026-09-07 (supersedes 09-04 where they conflict):** the scan rebuild is BUILT on branch
`feature/scan-v3` (checkpoint `8ac0b3c`, not pushed, migration not applied). Round-1 adversarial
reviews are done and their findings are recorded unfixed in [[Scan v3 Review Round 1]]; the next
session runs the fix pass, round 2, the branch-DB stress test (ask first), then asks for the push go.
The legacy primed scan code no longer exists on that branch. Active branch on disk is
`feature/scan-v3`; `main` is still at `ced03c5` plus the vault commit `6856238` on
`codex/remove-legacy-marketing`. Detail in [[Visibility v3 Pipeline]].

Dry run 1 (Dot & Key, real customer path, local dev on the live DB) proved the flow end to end, then exposed a critical methodology defect: the scan primes the answer with the target brand, stores no raw answer and invents citations. All answer-derived numbers from the current pipeline are invalid. Redesign, cadence and pricing decisions are in [[Dry Run 1 and Scan Redesign]] and `dry-run/HANDOFF-scan-redesign.md`. Marketing surface removed from the product app (`ced03c5`); branch `main`. The 20-brand dry run is on hold until phases A and C of the redesign ship.

## One line

Pre-launch, mid-fix-batch. A live onboarding test (08-15) showed every self-serve signup
dead-ended at a silent 402 + paywall; a 63-file fix batch on `fix/batch-2026-08-15` is
**uncommitted and unfinished** — 2 of 10 confirmed HIGH findings fixed. Resume from
`HANDOFF-fix-batch.md` at repo root. Detail in [[Change History]] (2026-08-15/16 entry).

**Corrections to the 08-05 snapshot below:** `next build` is GREEN (the "broken until glossary
lands" claim was stale); the active branch before the fix batch was `feature/clayhog-exploits`,
not `feature/design-8b`; the working tree carries ~106 uncommitted marketing-site files that
predate the fix batch.

## Where the code is

| | |
|---|---|
| Repo | `Rusty29-Pipelined/cleraeo-final` (private) |
| Working copy | `/Users/tejsuniverse/Claude Code/ClerAEO/Codes/theAEO` |
| Active branch | `feature/design-8b` — head `4f3fa9f`, in sync with origin |
| Other branch | `feature/v1-chunks` — the earlier chunk work, merge target once approved |
| Remotes | `origin` (push here only) and `shubham` (**never push**) |
| Database | Supabase `ycgzmcqzgkpupfjjqfbz`, us-west-2, healthy. All **27 migrations applied**. |

**Uncommitted in the working tree:** the marketing-site work (glossary / compare / pricing
pages) plus dashboard and onboarding edits. A previous session noted this tree will fail
`next build` until the glossary module lands — verify before any release. See [[Marketing Site]].

## What is built and verified

All 14 subsystems in [[HOME]] are built, fixture-verified and adversarially reviewed to the
[[Verification Standard]]. Feature-level verification tables live in each feature note.

Recent completed passes: Prompts Portfolio + Swap Advisor · Site Health (3 rounds) ·
Cannibalization verdicts · [[Workspace Hub]] + security hardening · [[Onboarding]] redesign ·
goal routing + skip-ahead + public `/ai-readiness` · final fixes batch (live first-scan feed,
day-one banners, ultrawide cap, score-breakdown strip). Detail in [[Change History]].

## What is NOT done

| Item | Blocked on | Owner |
|---|---|---|
| **5-brand dry run** | Founder time; needs paid test scans | Tejanshu |
| **Live Stripe E2E** | ~15 min Stripe dashboard setup (products, prices, webhook) | Tejanshu |
| **Live GA4 E2E** | Google Cloud service account + `GA4_SERVICE_ACCOUNT_JSON` | Tejanshu |
| **Reddit source in discovery** | Free Reddit OAuth app (~2 min), else degrades gracefully | Tejanshu |
| **Google Ads volume anchor** | MCC account + developer token (days–weeks approval) | unassigned — see [[Open Questions]] |
| **Marketing site** | LIVE in the new design on cleraeoai.com (`cleraeo-lp-react`); old repo is backend only — see [[Marketing LP React Site]] | done |
| **End-to-end proof of live scan feed** | Deferred to the first dry-run scan | with the dry run |
| Spacing / density pass | Open UI item | — |

## Known-stale beliefs to ignore

- `product-docs/PROJECT_MEMORY.md` says clusters 2–6 are "NOT STARTED" and engineering
  "NOT STARTED". **Both are false** — everything is built. That file is a historical
  planning artifact.
- "3 migrations pending" (and every "apply-at-the-end pile" note in the feature READMEs) is
  **resolved** — all 27 are applied, verified live against Supabase on 2026-08-05.
- Feature READMEs reference Supabase project `szpramiskmycrjhawvzw`, which no longer exists.

Full list in [[Contradictions]].

## Next actions

1. ~~Finish and commit the marketing-site work~~ — done 2026-08-20; site rebuilt and live in the new design.
2. Stripe + GA4 setup (both are dashboard clicks, not code).
3. 5-brand dry run — the first real end-to-end proof.
4. Then: narrow launch per [[Launch Plan]].

---
*Verified against git, Supabase and the working tree on 2026-08-05.*
