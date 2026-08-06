# Cannibalization

Two of your own pages competing for the same AI answer, splitting your authority.
Part of [[GEO Audit]].

## Detection

A pair is flagged when either holds:

- **Citation overlap** — 2+ of your own URLs cited on one prompt, or
- **Embedding similarity ≥ 0.85** (pages of ≥300 words)

Dismissals are persisted per pair (`/api/workspace/audit/dismiss-pair`), so a deliberate
decision doesn't resurface every audit.

## The verdict (option 1 — no actions, by founder decision)

Each pair gets an automated verdict built from stored page data:

- **Stake line** — "AI cites both for `<prompt>` — authority is split."
- **Keep vs Redirect duel** — green/red cards with each page's score and cited status.
- **Plain-English why.**
- Both pages strong → an amber **differentiate** verdict instead.

**Winner logic is deterministic:** higher audit score wins; near-ties broken by cited status;
close and both cited → differentiate; unscored pages → an honest "re-run the audit" note.

## What was deliberately NOT built

No copy-paste snippet, no guided pathway, no Task button on cannibalization pairs — **user
decision**: the operator acts on their own here. Snippets/briefs and site-write automation are
logged for later (V2 / "Cler Agent") in [[Deferred - V1.5 and V2]].

This is a good example of the product's restraint: the analysis is complete, the automation is
not, and that gap is a choice rather than an omission.

## Code paths

`lib/geo-audit/cannibalization.ts` · `lib/llm/embeddings.ts` · `/api/workspace/audit/dismiss-pair`

## Screenshots

![[mocks-cannibal-verdict.png]]
![[geoaudit_cannibalization.png]]

---
*Sources: `geo-audit/README.md`, `docs/UI_Fixes.md` (2026-07-28). Curated 2026-08-05.*
