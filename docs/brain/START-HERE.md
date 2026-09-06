# START HERE (agent entry point)

You are working on **ClerAEO**, an Answer Engine Optimization product. This vault is the
curated knowledge base. Read selectively — never load the whole vault.

## How to use this vault

1. Identify the task type.
2. Read **only** the notes listed for it below, plus anything they link to that you actually need.
3. **Verify against the code before making technical claims.** Notes describe intent; the
   code is the truth. If they disagree, the code wins and you fix the note.
4. Current user instructions always outrank anything written here.

| Task | Read first |
|---|---|
| Orientation / "what is this?" | [[Product Overview]], [[Current Status]] |
| Feature work | that feature's note + [[Design System]] + [[Verification Standard]] |
| Bug investigation | feature note + [[System Architecture]] + [[Change History]] |
| Anything touching data | [[Database Schema]] + the feature note |
| Pricing / packaging / quotas | [[Pricing and Plans]] + [[Billing and Entitlements]] |
| Cost questions | [[Cost Economics]] + `docs/costing/EXPENDITURES.md` |
| "Why is it like this?" | [[Decision Log]] |
| "Should we build X?" | [[Deferred - V1.5 and V2]] first — it may already be a no |
| Starting V1.5 or V2 | **First raise the open item at the top of [[Deferred - V1.5 and V2]]: the Standard→Pro upgrade trigger and the recommendation / cross-sell / upsell design. Do not start V1.5 or V2 work until the founder has answered it.** |
| Security / audit | [[Security Posture]] + [[Maintenance Runbook]] |
| Release prep | [[Verification Standard]] + [[Incident Runbook]] |
| Content, any channel | [[Content Agent]] first, it outranks the format guides |
| Carousels, stories, social visuals | [[Orbital Abstraction Visual System]] + [[Instagram Creative Director]] |

## Standing rules (non-negotiable)

1. **Verification rule.** Every section gets an adversarial logic agent *and* an adversarial
   UI agent, both themes, edge cases and empty states → fix all confirmed findings → round-2
   re-verify → done only at **zero bugs**. `tsc` + unit tests + `next build` must pass.
   Detail in [[Verification Standard]].
2. **Push to `origin` only.** Never to the `shubham` remote.
3. **Costing rule.** Every feature updates `docs/costing/EXPENDITURES.md` in the same session.
4. **Feature plans** are saved as PDFs in `docs/Feature Plans/`.
5. **No dummy data in the live app, ever.** Mockups go to PNG in `docs/` and get referenced
   in the report — see [[Screenshots]].
6. **Honesty over polish.** Never fabricate a number, never show a zero where data is missing,
   never claim causation where we only observe movement. This is a product principle, not a
   style note — it is the reason [[Tasks and Attribution]] is worded the way it is.
7. **Free features:** add and report them. **Costly features:** do not build; list with cost
   reasoning instead.
8. **Never write secrets into this vault.** Names of env vars only — see [[Environment and Secrets]].

## Keeping the vault true

A change isn't done until its note is updated. When you finish work:

- Update the feature note (behaviour, mechanics, verification status).
- Add a dated entry to [[Change History]].
- New locked decision → [[Decision Log]]. Deferred idea → [[Deferred - V1.5 and V2]].
- Something you couldn't resolve → [[Open Questions]] or [[Contradictions]].
- Never delete history; supersede it and say what replaced it.

## Facts vs assumptions

Notes mark uncertainty explicitly. `CONFIRMED` = verified against code, database or a live
run. `ASSUMED` = carried over from a planning document and not re-verified. `STALE` = known
to be out of date and kept only for history. If a note says nothing, treat it as CONFIRMED
as of the date at the bottom of the note.
