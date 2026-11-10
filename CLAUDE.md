# Adein — agent instructions

Adein is an Answer Engine Optimization product: it tracks how visible a brand is inside AI
assistant answers, recommends fixes, and measures what moved after the brand ships them.
Pre-launch, feature-complete. Next.js + TypeScript + Supabase.

## The marketing site does NOT deploy from this repo

The public site (still at `cleraeoai.com` until the Adein domain is live) is two other private
repos: the pages come from **`Rusty29-Pipelined/cleraeo-lp-react`** (local: `../cleraeo-lp-react`),
and **`Rusty29-Pipelined/cleraeo-website`** (local: `../cleraeo-website`) is now only its backend
(free audit API, lead endpoint, robots/sitemap/llms.txt). The `app/(marketing)/` tree still
present here is the pre-split copy and is no longer wired to anything — editing it changes
nothing on the live site. Repo and folder names keep "cleraeo" after the 2026-11-10 rename.

This has already cost real time once: the free AI readiness check was built here, worked
locally, and returned 404 on the live domain for as long as it existed, because production was
never looking at this directory. Marketing-site changes go in the other repo.

## Read the knowledge vault, not the whole repo

Curated knowledge lives in **`docs/brain/`**. Start with **`docs/brain/START-HERE.md`** — it
routes you to the 2–4 notes relevant to the task. `docs/brain/HOME.md` is the full index.

**Retrieve selectively.** Never load the whole vault. Typical orientation is START-HERE plus
one or two notes.

| Task | Read |
|---|---|
| "What is this?" | `01-product/Product Overview.md`, `01-product/Current Status.md` |
| Feature work | that feature's note in `02-features/` + `03-architecture/Design System.md` |
| Bug hunt | feature note + `03-architecture/System Architecture.md` |
| Data / schema | `03-architecture/Database Schema.md` |
| Pricing, quotas | `01-product/Pricing and Plans.md` |
| Cost | `01-product/Cost Economics.md` + `docs/costing/EXPENDITURES.md` |
| "Why is it like this?" | `04-decisions/Decision Log.md` |
| "Should we build X?" | `04-decisions/Deferred - V1.5 and V2.md` — it may already be a no |
| Starting V1.5 or V2 | **First raise the open item at the top of `04-decisions/Deferred - V1.5 and V2.md`: the Standard→Pro upgrade trigger and recommendation / cross-sell / upsell design. Do not start V1.5 or V2 work until the founder has answered it.** |
| Security / audits | `03-architecture/Security Posture.md`, `05-operations/Maintenance Runbook.md` |

**The code is the truth.** Notes describe intent — verify against the source before making a
technical claim, and fix the note when they disagree. Current user instructions outrank
everything written here.

Known stale beliefs are listed in `06-knowledge/Contradictions.md`. Check it before trusting an
old planning document.

## Standing rules

1. **Verification rule.** Every section gets an adversarial logic agent *and* an adversarial UI
   agent — both themes, edge cases, empty states → fix all confirmed findings → round-2
   re-verify → done only at **zero bugs**. `npx tsc --noEmit`, `npm test` and `npm run build`
   must pass. Full detail: `05-operations/Verification Standard.md`.
2. **Push to `origin` only** (`Rusty29-Pipelined/cleraeo-final`). **Never** push to `shubham`.
   Work on a branch; current branch is `feature/design-8b`.
3. **Costing rule.** Every feature updates `docs/costing/EXPENDITURES.md` in the same session.
4. **Feature plans** are saved as PDFs in `docs/Feature Plans/`.
5. **No dummy data in the live app, ever.** Mockups go to PNG in `docs/` and are referenced in
   the report.
6. **Honesty over polish.** Never fabricate a number, never render a zero where data is missing,
   never claim causation where we only observe movement. Null ≠ zero. A sparkline requires a
   real time series.
7. **Free features:** build and list them. **Costly features:** don't build — list them with
   cost reasoning.
8. **Never write secrets anywhere** — not in the vault, not in chat. Variable names only;
   values live in `.env.local` (git-ignored).
9. **Design:** dark is default; no hardcoded colors, tokens only (`app/dashboard.css`); verify
   both themes and both ~1440px and ultrawide.

## Approval required before

Production deploy · database migration · data deletion or bulk modification · auth or permission
changes · billing changes · secret rotation · merging to a protected branch · customer
communication · installing new external services.

## Keep the vault true

Work isn't done until its note is updated: the feature note, a dated entry in
`04-decisions/Change History.md`, plus `Decision Log`, `Open Questions`, `Contradictions` or
`Risks` as applicable. Never delete history — supersede it and say what replaced it.

## Commands

```bash
npx tsc --noEmit && npm test && npm run build
```

Dev server: use the preview tooling with `.claude/launch.json` (`theaeo-dev`) — not `npm run dev`
in a raw shell.
