# Risks

## 2026-12-05: the Go visibility service has no paywall

- 🔴 `services/api` `RunNow` (`internal/modules/visibility/workscan/service.go`) runs a paid scan with **no entitlement or free-trial check**. The dashboard calls it instead of `/api/scans/run-now` whenever `NEXT_PUBLIC_VISIBILITY_API_URL` is set (commented out in the local `.env`). Keep it unset in every environment, or add the same gate there, before opening signups.
- 🟠 Each trial signup costs ~$0.80 in scans (worst ~$3.50 with API fallbacks). Abuse via throwaway accounts is limited only by email verification, the fleet spend guard and the operator pause.


## 2026-10-09: the brief generator writes briefs that contradict their cards

Found by running it on Onlinesurvey.ai's top card. Systemic, so it affects every brand:
- 🔴 **One template for every card type.** The system prompt (`lib/briefs/boilerplate.ts`) is a "create new content" recipe (250-450 words, sections, rule 6: target phrase in title, H1 and first 200 words). Improve, get-listed, product-gap, pick-a-page and conditional-claim cards are forced through it, so briefs contradict "change only X".
- 🔴 **Blind to the real page.** The generator gets the target URL but not its title, H1, opening or existing disclosure, and only URLs for cited and placement pages. It guesses the layout.
- 🟠 **Anchors on internal labels.** The "target query" comes from card titles and topic labels or slugs, not the card's real top buyer prompts. Result: keyword stuffing.
- 🟠 **Facts as selling points.** Verified facts get front-loaded as ad copy; the self-published comparison disclosure exists only for new comparison pages.
- 🔴 **Unaware of V2 card types.** A product-gap card would get "write a page" for a product the brand does not sell; a conditional claim loses "only if true"; the early-signal reason never reaches the brief; the audience is hardcoded as a small D2C brand (wrong for B2B).
- 🔴 **No check against the card.** Post-generation checks cover fact tags and untagged claims only; nothing checks that every verified change is covered, nothing extra is added, the real prompts are used, and the disclosure and "only if true" are kept.

Planned fix (founder approved the direction, not yet the build): one brief recipe per card type, real page facts and top prompts in the context, neutral audience, and an automatic card-consistency check with one retry. Then one brief per card type across several brands for the founder to judge together.

## 2026-09-11: spend and schedule

- 🔴 **No per-brand spend cap.** Only the global monthly guard applies, at its $1500 default,
  because `VISIBILITY_MONTHLY_SPEND_GUARD_USD` is not set. Do not schedule the tick before the cap.
- 🟠 **Stranded reservations vs a small cap.** Killed runs leave reservations that count against
  the guards, and nothing sweeps them. Under a $10 cap a few can block a brand by themselves.
- 🟠 **A real tick may have run without approval** on 2026-09-11. If it submitted ChatGPT to
  Oxylabs, those runs expired unpolled. Unverified.
- 🟡 **Ledger and repo disagree:** 33 migrations in production, 31 files. A fresh replay would
  lack pg_cron and pg_net.
- 🟡 **Three config env vars are sealed as Secret** in Vercel, so `VISIBILITY_V3_WORKSPACES` can
  only be verified by behaviour.
- 🟡 **`.probe/*.mts` committed** in `2b595c1`. Env-only, no hardcoded credentials.

## 2026-09-07 — Scan v3 live verification limits

The real collector test exposed valid answers rejected because unused full-page HTML/transport fields exceeded the per-record ceiling. The fix projects required answer fields before enforcing the retained-record ceiling; all four existing snapshots replay successfully. The whole-snapshot 32 MB streaming cap remains, so large real collector jobs still require verification before rollout. A source-side output-field optimization was removed after uncertain submissions; their reservations are retained pending reconciliation, rather than silently repurchased.

V3 citation totals now include all sources, independent of the eight-row display cap. Entitlement lookup failures now fail closed. Legacy accessibility contrast findings and the legacy citation display behaviour remain outside these v3 corrections. No claim of zero possible defects or production readiness is made.


Active risks and technical debt. Review weekly per [[Maintenance Runbook]].

---

## 🔴 A full body of finished work is uncommitted

Found 2026-08-14. **102 code files (826 insertions, 610 deletions) are modified but uncommitted**
in the working tree on `feature/clayhog-exploits`, plus 9 untracked files. This is the entire
2026-08-10 ClayHog exploits + UI-steals + em-dash + OrbitMark effort that [[Change History]]
records as shipped and verified (tsc clean, 13/13 tests, `next build` green).

Verified is not the same as saved. Right now that work exists only as working-tree state: no
commit, no branch history, no diff, no remote. A `git checkout`, `git stash`, a failed merge or
a disk problem loses all of it, and the vault would still claim it shipped.

The same applies to 6 modified vault notes and 4 screenshots under `docs/brain/`, though those
are being committed as part of the 08-14 backfill.

**Recommended action:** commit the 102 files before starting anything new, then push to
`origin`. Until then, treat the branch as volatile and avoid any operation that touches the
working tree. → [[Maintenance Runbook]]

---

## 🔴 Credentials pasted into chat transcripts

During development, secrets were pasted directly into Claude Code sessions and now sit in
plain text in `~/.claude/projects/*/`. Found in the transcript sweep:

- An **Anthropic API key** (`sk-ant-api03-…`, June 2026 session)
- A **Supabase anon key** (JWT, May 2026 session)
- **Gmail app passwords** (two, for the Reddit and job-crawler agents)
- A test-account password, in `docs/BUILD_BRIEF_2026-07-27.md` — **this one is committed to git**
- An API token for a third-party service

**Recommended action:** rotate the Anthropic key and both Gmail app passwords; rotate the test
account password and scrub it from the build brief. Transcript files are local-only, but they
are unencrypted and are copied by any full-disk backup.

**Prevention:** never paste a secret into a chat — put it in `.env.local` and tell the assistant
the variable name. → [[Environment and Secrets]]

---

## 🔴 Nothing outside the repo is backed up

The original PRDs, engineering specs, competitive intelligence, brand assets and all 32 session
transcripts live only in `~/Cleraeo AI/`, `~/Claude Code/ClerAEO/` and `~/.claude/`. **No git,
no cloud sync observed.** A disk failure loses the entire planning history.

**Recommended action:** at minimum, a versioned copy of `~/Cleraeo AI/` and
`~/Claude Code/ClerAEO/docs/`. → [[Source Register]]

---

## ✅ RESOLVED — auth fallback path

`lib/auth-server.ts` was flagged on 2026-07-16 as trusting JWT claims without signature
verification. **Verified fixed on 2026-08-05:** `verifyAccessToken` goes through supabase-js
`getClaims()`, additionally checks `role === "authenticated"` and the expected issuer, and
there is **no local-decode fallback** anywhere in the file. Not a launch blocker.
→ [[Security Posture]]

---

## 🟠 The build is currently broken

Uncommitted marketing-site work leaves `next build` failing (missing
`app/components/site/glossary`). Until that lands, there is **no deployable state** — and the
[[Verification Standard]] requires a green build. → [[Current Status]]

---

## 🟠 Zero real-world validation

Every feature is fixture-verified and adversarially reviewed, but the product has **one test
workspace, 6 scans and 240 prompt results**. Not proven: the live scan feed end-to-end, Stripe
checkout, GA4, day-28/60 attribution measurement (which needs 60 days of elapsed time), or
behaviour across 5 different brands.

The 5-brand dry run is the single highest-value remaining activity. → [[Current Status]]

---

## 🟡 Attribution can't be proven for 60 days after launch

[[Tasks and Attribution]] is the differentiator, and its final measurement only exists 60 days
after a customer ships something. The first real proof point is therefore ~2 months after the
first design partner acts on a recommendation. Plan messaging accordingly — see [[Launch Plan]].

---

## 🟡 Competitor history cannot be backfilled

Movement charts and predictive scoring both need daily snapshots that don't exist yet. Every day
before the snapshot table ships is a day of data permanently lost.
→ [[Deferred - V1.5 and V2]]

---

## 🟡 Single-person dependency

One founder holds the product context; the codebase was largely AI-built across many sessions.
This vault is the mitigation — it only works if it stays current. → [[START-HERE]]

---

## 🟡 Dead Go service

`services/api` holds an outdated contract, is disabled by an unset env var, and still has live
`npm run api` scripts. Either port it or delete it. → [[Contradictions]]

---

## 🟡 Technical debt worth tracking

- `docs/UI_Fixes.md` is 406 lines of append-only log — useful, but it is becoming the place
  knowledge goes to hide. This vault should absorb the durable parts.
- `DECISION_LOG.md` stopped being updated after the section-rebuild era.
- `scoring.test.ts` has pre-existing TypeScript errors, noted repeatedly as "pre-existing" and
  never fixed.
- Only one test file exists (`lib/visibility/scoring.test.ts`); everything else is verified by
  ad-hoc fixture suites rather than a runnable suite.

---
*Compiled 2026-08-05.*


## Added 2026-09-07 (scan v3)

- **Round-1 review findings are unfixed** on `feature/scan-v3`; the branch must not be deployed before [[Scan v3 Review Round 1]] is closed at zero (critical: webhook path never ingests collector snapshots and doubles spend through API fallback).
- **No live-database run yet.** All 171 tests use fakes; PostgREST quirks (1000-row cap, numeric strings, `.select()` after `.update()`) were reviewed by reading only. The branch-DB stress test (plan step 13) is the first real proof.
- **Bright Data dependency:** Perplexity collector auth-walled; Copilot unlocated; AI Overviews needs a separate SERP zone; vendor may retain prompts (privacy line shipped in the methodology panel and brand settings).
- **Grounded Claude cost** above plan estimate (see Open Questions).
