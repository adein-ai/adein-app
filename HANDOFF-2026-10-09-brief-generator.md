# Handoff: Recommendation Quality V2, next session (2026-10-09)

Start here in the new chat. Supersedes `HANDOFF-2026-10-09-rec-quality-v2.md` (keep it for history).

Founder rules for this work: do not commit, push, apply migrations, run the fresh start or deploy
without an explicit go for that step. Show a screenshot before any deploy. No em dashes. Report
short. Never hide recommendations (founder ruling 2026-10-09, vault Decision Log).

## State

- Local branch `feature/rec-quality-v1` in this repo, on top of `main` `cfeb510`, all changes
  UNCOMMITTED, never pushed. The founder's team edits the same working tree in parallel (fresh-start
  `--confirm-count`/`--all` guards, "good products for X" as a category question): leave their
  files alone and rerun the gates on the combined tree.
- Done and verified this session: round 7 regressions fixed; 8-brand audit clean (rounds 10 to 13);
  regression tests (592 passing at last run); dashboard (Start here, What we noticed, early-data
  notice, work-card groups and steps); work-card briefs framing; dead `benchmark` gap type removed;
  Codex branch applied as working-tree changes; fresh-start script; vault and EXPENDITURES (Feature 29).
- Founder ruling 2026-10-09: nothing is held. Weaker cards are shown as "Early signal" with their
  reason (`grounding.earlySignal`), half weight, never Critical. Product-gap and conditional-claim
  cards are new. 0 held cards across all 8 brands in round 13.
- First client report for Onlinesurvey.ai: https://claude.ai/artifact/MFiyNfTRVSUnmKReecaKQA
  (private; founder shares it). Built from the app's cards plus Claude's wording; Change 1 checked
  against the live page.

## Do next, in order

1. **Fix the brief generator at the root** (`lib/briefs/boilerplate.ts`, `lib/briefs/generator.ts`).
   Six core problems are in vault `06-knowledge/Risks.md` (2026-10-09). Plan: one brief recipe per
   card type (improve, create, comparison, get listed, product gap, pick a page, conditional claim,
   early signal); pass real page facts (title, H1, opening, existing disclosure) and the card's top
   buyer prompts; neutral audience; an automatic card-consistency check (covers every verified
   change, adds none, keeps disclosure and "only if true") with one retry. Changing the boilerplate
   bumps `PROMPT_VERSION` and invalidates the prompt cache.
   Test: generate one brief per card type across several brands (Onlinesurvey.ai plus skincare)
   with `scripts/.tmp-brief.ts` (read-only, ~$0.02 each), show the founder all of them at once.
2. "N untracked brands" card (`lib/opportunities/detectors.ts` `detectUntracked`): real count in the
   title, filter retailers with `isRetailerName`. Needs the founder's go.
3. Independent adversarial review of the "no holding / Early signal" change and the brief fix
   (verification rule), fix confirmed findings, re-verify.
4. Gates on the combined tree: `npx tsc --noEmit`, `npm test` (clean shell, never with `.env.local`
   loaded), eslint on changed files, `npm run build`.
5. Each on an explicit go: commit (author must be
   `285291664+Rusty29-Pipelined@users.noreply.github.com` or Vercel blocks the deploy), push to
   `origin` only, apply migrations `20261008120000_recommendation_quality.sql` and
   `20261009120000_sales_channels.sql`, fresh-start preview then `--apply --confirm-count=N`, deploy
   after a screenshot.

## Useful commands (read-only)

```bash
set -a; . ./.env.local; set +a; export VISIBILITY_V3_ENABLED=true
npx tsx scripts/.tmp-audit2.ts <workspace ids>                     # 8-brand audit
npx tsx scripts/.tmp-brief.ts f8725bb4-2685-4aa0-972d-4188b360d435   # app's brief for the top card
npx tsx scripts/fresh-start-recommendations.ts                       # preview only
```

Workspaces: Onlinesurvey.ai `f8725bb4-2685-4aa0-972d-4188b360d435`, AMINU
`3ccdb493-6d36-492f-b1d3-997c1d7a90d8`, Communal `d695af49-4ea1-4983-ad8c-e4220b588acc`, d'you
`4499075c-c738-467a-b940-d8ab2ef5a866`, Dermalist `a3ee94b6-9487-427e-bb68-6ad55299fd95`, Oleum
Cottage `3f8d8cae-7270-467b-8f1c-ff3d4e3292e2`, Ravel `a4413d1e-0cd9-4ea2-bcbe-36ae46199782`,
Dot & Key `32a190c6-71a9-490b-a2db-d079de72064d` (paused and archived).

Audit outputs: `dry-run/brands/onlinesurvey-ai/preview/round*-audit.txt` (gitignored). Scratch
scripts `scripts/.tmp-*` are gitignored; delete them before commit. Dashboard preview harness:
launch config `recs-preview-v2` (port 3111, scratch copy of the repo; sync changed files and
regenerate data with `scripts/.tmp-score-preview2.ts` before use).
