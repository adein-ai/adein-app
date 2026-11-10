# Adein — Codex agent instructions

Adein is an Answer Engine Optimization product: it tracks how visible a brand is inside AI
assistant answers, recommends fixes, and measures what moved after the brand ships them.
Pre-launch, feature-complete. Next.js + TypeScript + Supabase.

## Knowledge vault

The shared Adein knowledge vault is **`docs/brain/`** in this repo:
`/Users/tejsuniverse/Claude Code/ClerAEO/Codes/theAEO/docs/brain`.
It is also an Obsidian vault. Do not move or rename anything inside it.

Start at **`docs/brain/START-HERE.md`**, then **`docs/brain/HOME.md`**. Read selectively; never
load the whole vault.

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
| Security / audits | `03-architecture/Security Posture.md`, `05-operations/Maintenance Runbook.md` |

**The code is the truth.** Notes describe intent — verify against the source before making a
technical claim, and fix the note when they disagree. Current user instructions outrank
everything written here.

Check `docs/brain/06-knowledge/Contradictions.md` before trusting any older planning document.
`PROJECT_MEMORY.md` is stale and must not be used.

## Vault recall behavior

Whenever the user invokes **`$vault`**, says **"load the vault"**, types **`/vault`** as a normal
message, or asks an Adein question:

1. Read `docs/brain/START-HERE.md`.
2. Read `docs/brain/01-product/Current Status.md`.
3. Read only the 1 to 3 notes the routing table points to.
4. Confirm in one line what was loaded, then answer.

The real Codex skill invocation is **`$vault`**. `/vault` is only a conversational trigger in this
repo, not a native Codex slash-command registration; Codex does not create custom slash commands
from `AGENTS.md`. If the composer intercepts slash commands, use **`$vault`** or **"load the vault"**.

## Vault write behavior

When the user says **"save this to the vault"**:

- Put the content in the matching folder: `01-product`, `02-features`, `03-architecture`,
  `04-decisions`, `05-operations`, or `06-knowledge`.
- Write it as Markdown with Obsidian wikilinks.
- Add the file to `docs/brain/HOME.md`.
- Log it in `docs/brain/04-decisions/Change History.md` with today's date and **"via Codex"**.
- Never write secrets into the vault; variable names only. Values belong in `.env.local`
  (git-ignored).

Work is not done until the relevant note is updated and a dated entry is added to
`docs/brain/04-decisions/Change History.md`.

## Repo-specific rules

The marketing site does NOT deploy from this repo. Its pages come from `../cleraeo-lp-react`;
`../cleraeo-website` is only its backend (audit API, lead endpoint, crawler files). Marketing
changes go there.

1. Every section gets an adversarial logic agent and an adversarial UI agent — both themes,
   edge cases, empty states → fix all confirmed findings → round-2 re-verify → done only at
   zero bugs. `npx tsc --noEmit`, `npm test` and `npm run build` must pass. Full detail:
   `docs/brain/05-operations/Verification Standard.md`.
2. Push to `origin` only (`Rusty29-Pipelined/cleraeo-final`). Never push to `shubham`.
3. Every feature updates `docs/costing/EXPENDITURES.md` in the same session.
4. Feature plans are saved as PDFs in `docs/Feature Plans/`.
5. No dummy data in the live app, ever. Mockups go to PNG in `docs/` and are referenced in the
   report.
6. Honesty over polish. Never fabricate a number, never render a zero where data is missing,
   never claim causation where we only observe movement. Null ≠ zero. A sparkline requires a
   real time series.
7. Free features: build and list them. Costly features: don't build — list them with cost
   reasoning.
8. Never write secrets anywhere — not in the vault, not in chat. Variable names only; values
   live in `.env.local` (git-ignored).
9. Design: dark is default; no hardcoded colors, tokens only (`app/dashboard.css`); verify
   both themes and both ~1440px and ultrawide.

## Approval required before

Production deploy · database migration · data deletion or bulk modification · auth or permission
changes · billing changes · secret rotation · merging to a protected branch · customer
communication · installing new external services.

## Commands

```bash
npx tsc --noEmit && npm test && npm run build
```

Dev server: use the preview tooling with `.claude/launch.json` (`theaeo-dev`) — not `npm run dev`
in a raw shell.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
