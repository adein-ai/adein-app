# Items to record in the vault at step 14 (not fixed, deliberately)

## Open Questions

1. **`recommendations/` is a stale August mirror inside the typecheck.** `recommendations/lib/opportunities/detectors.ts` (files dated 2026-08-09) duplicates the opportunities code, still imports `@/lib/visibility/dashboard-builder`, and is inside the tsconfig include. Widening `BuiltTopicRow.score` to `number | null` broke it, and the same one-line null guard was applied there to keep tsc green. Decide: delete the mirror, or exclude it from typechecking. It will keep breaking type changes in `lib/`.

2. **Topic filter asymmetry after R4-U3.** An all-indeterminate topic renders "not measured yet" with no filter, and disappears entirely under a single-engine filter, because `promptAnalysis` is verdict rows by construction and carries no per-engine indeterminate count. Both states are honest, they are just inconsistent. Options: carry an `indeterminateCount` per topic on the payload, carry the unfiltered topic list alongside, or accept it and say so in the card subtitle. Founder call.

3. **Standard-only test scope leaves four paths unproven.** The founder scoped the stress test and the dry run to Standard on 2026-09-07. Google AI Overviews, Google AI Mode, Copilot and the Claude Batch path are Pro or add-on only and will therefore never run before launch. Record so nobody later assumes they are proven. Claude grounded can be covered on Standard by enabling the $9 add-on on one test brand.

## Risks

4. **Citations KPI silently caps at eight domains.** `payload.citations` is `.slice(0, 8)`; the Overview KPI sums `count` over those eight rows while the caption prints `citations.length`. So both the headline "Source links in AI answers" number and "Across N cited sources" undercount whenever a workspace cites more than eight domains. Pre-existing legacy behaviour, not introduced by v3, but it is a number shown to a customer that is lower than the truth. Raising the cap also changes the Sources page payload.

5. **Workspace access fails open on an entitlements read error.** `lib/billing/entitlements.ts` `getWorkspaceAccess` returns `active: true` when the entitlements read errors. The new onboarding quota exemption inherits this. Pre-existing, outside the v3 diff, flagged by the round 3 security review.

6. **Two legacy accessibility items measured and left alone.** The notification icon at `OverviewPanel.tsx:108` (`--dv-pos` on the light card) computes 2.18:1, under even the 3:1 non-text threshold. The score-ring stroke and the industry-ranking series colour are fills, not text, and were left per the design rule.

## Contradictions
7. The plan's step 13 spec (2 workspaces x 80 prompts x 7 engines, Pro included, and the $32.94 Pro COGS reconciliation) is superseded by the founder's 2026-09-07 decision: Standard only, 2 brands on separate accounts, onboarding plus 3 to 4 rounds. The Pro COGS reconciliation moves to whenever Pro is actually tested.
