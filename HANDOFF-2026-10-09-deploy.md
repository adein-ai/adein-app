# Handoff: Recommendation Quality V2 + structured briefs, ready for overview and deploy (2026-10-09)

Start here in the new chat. Supersedes `HANDOFF-2026-10-09-brief-generator.md` and
`HANDOFF-2026-10-09-rec-quality-v2.md` (keep both for history).

## Founder rules (standing)

- Nothing goes live without a screenshot shown to the founder and an explicit go, every time.
- Each production action needs its own explicit go: commit/push, migrations, deploy, fresh start.
- No em dashes. Report short. Never hide recommendations (Early signal instead).
- Do not add work the founder did not ask for. Answer questions directly first.

## State

- Repo `theAEO`, branch `feature/rec-quality-v1` on top of `main` `cfeb510`. Everything UNCOMMITTED.
- Claude finished all code fixes; three independent reviews and a security audit ran, every confirmed
  finding was fixed. Gates at end of session: `tsc` clean, 632/632 tests (clean shell), eslint clean on
  all 51 changed code files, `npm run build` passes.
- The founder's team then ran their own security and review checks: DONE (founder, 2026-10-09).
- Next for Claude: take an overview of whatever the team changed, rerun the gates, then deploy on the
  founder's go.

## What changed this session (briefs)

- Briefs are now STRUCTURED recommendations, no ready-made copy (founder decision: ClerAEO recommends,
  the client writes, no guarantees). `lib/briefs/structured.ts` (`structured_v2`) is the live path,
  called from `generateBrief` in `lib/briefs/generator.ts`.
- Fixed layout: Recommendation (title + priority line), Early signal (if any), Visibility gap, Target page
  or placement, Current state, Recommended change(s), Primary buyer query, Recommended structure, Verified
  facts available for use (with sources), Retain, Confirm before acting, Avoid, Success measure.
- The model returns JSON for judgment fields only; code validates (real buyer query from the card's top 5,
  fact keys must exist, one change per card change, conditions kept) and renders. One retry, then a
  fallback built from the card's own data. A brief is never empty.
- Rules: facts picked first, then the buyer query they answer; structure steps never suggest claims in
  the model's words; every line comes from the real page or card data; cards without buyer queries
  show no gap or measurement claim.
- Sample outputs: `dry-run/brands/onlinesurvey-ai/preview/briefs-round1-top1-os.md` and `-aminu.md`.

## Other fixes this session

- Untracked-brands card (`lib/opportunities/detectors.ts`): real count in the title, retailers filtered,
  stable key `untracked:all`.
- Improve and claim card keys include the host (`lib/opportunities/work.ts` `cardPageKey`).
- Fresh-start script pages through all rows (`scripts/fresh-start-recommendations.ts`).
- Dashboard: sectioned briefs show the first block as the lead, with line breaks
  (`OpportunitiesPanel.tsx`, `dashboard.css` `.rc-brief-lead`). The fuller sectioned display is ON HOLD
  until plans are decided (founder).
- `usedBrandKit` is now false for structured briefs (the Brand Kit is not used).
- `.gitignore` now excludes `dry-run/brands/onlinesurvey-ai/` (real client reports and PDFs).

## Deploy sequence (each step on an explicit go, screenshot before deploy)

1. Overview the team's changes, rerun gates: `npx tsc --noEmit`, `env -i HOME="$HOME" PATH="$PATH" npm test`,
   eslint on changed files, `npm run build`.
2. Screenshot: dashboard preview harness `recs-preview-v2` (port 3111, scratch copy; sync `app/` and `lib/`
   from the repo, regenerate data with `scripts/.tmp-score-preview2.ts`, inject a brief into the top row).
3. Commit with author `285291664+Rusty29-Pipelined@users.noreply.github.com` (Vercel blocks other
   authors). Never commit `scripts/.tmp-*` or `dry-run/brands/onlinesurvey-ai/` (both ignored). Push to
   `origin` only.
4. Apply migrations BEFORE the code goes live: `20261008120000_recommendation_quality.sql`, then
   `20261009120000_sales_channels.sql`. Both re-runnable. Code shipped first BREAKS opening unviewed cards
   and brief generation ("temporarily unavailable") and new cards fail to save. Apply before the push, since
   the push triggers the auto-deploy. Rolling the app back after the migration is safe.
5. Deploy (Vercel auto-deploys from the repo).
6. Fresh start: preview `npx tsx scripts/fresh-start-recommendations.ts` (2026-10-09 preview: 304 cards to
   archive in 8 workspaces, 1 kept as task-linked), then
   `--apply --all --confirm-count=<exact preview count>`.
7. Verify live: generate one brief on the live app (Onlinesurvey.ai top card) and check the layout.

## Open items (not blockers)

- Fresh start also archives already-paid briefs; a card that returns gets a new brief.
- Old brief code (recipes, reviewer, paste-ready rendering) is unused but still exported and tested.
- Gitignored `scripts/.tmp-seed-demo2.mjs` holds a test-account password; rotate if that account exists.
- Polish in briefs: single quotes, facts read stiffly as quoted, headline may repeat the brand.
- After launch: give Onlinesurvey.ai its brief and measure at the checkpoint (about 14 days after done).

## Useful commands (read-only)

```bash
set -a; . ./.env.local; set +a; export VISIBILITY_V3_ENABLED=true
npx tsx scripts/.tmp-briefs-all.ts --limit=1 --out=os f8725bb4-2685-4aa0-972d-4188b360d435
npx tsx scripts/fresh-start-recommendations.ts
```

Workspaces: Onlinesurvey.ai `f8725bb4-2685-4aa0-972d-4188b360d435`, AMINU `3ccdb493-6d36-492f-b1d3-997c1d7a90d8`,
Communal `d695af49-4ea1-4983-ad8c-e4220b588acc`, d'you `4499075c-c738-467a-b940-d8ab2ef5a866`,
Dermalist `a3ee94b6-9487-427e-bb68-6ad55299fd95`, Oleum Cottage `3f8d8cae-7270-467b-8f1c-ff3d4e3292e2`,
Ravel `a4413d1e-0cd9-4ea2-bcbe-36ae46199782`, Dot & Key `32a190c6-71a9-490b-a2db-d079de72064d`.
