# Mentions

Where and how the brand actually appears inside AI answers — the evidence layer behind
[[Visibility Score]].

## What it shows

- **Tone-split verdict header** — the sentence first: how often you appear and in what tone.
- **Filter rails** — presence, engine, tone.
- **"Without you" absent view** — the answers where you never appeared. This is the
  weakness-surfaces-itself principle: the product volunteers the misses.
- **Highlighting** — your brand in teal + bold, competitors dashed, so a wall of text becomes
  scannable at a glance.
- Brand is deduped out of competitor lists; matching is longest-name-first with word boundaries.

## Design rationale

Answers are long. The operator has four minutes. So the section answers "am I in the
conversation, and how do I sound?" before it shows a single raw answer, and every raw answer
is skimmable through highlighting rather than reading.

## Verification

Two overlapping adversarial agents (logic agent 6, UI agent 7) both confirmed findings → all
fixed → round-2 re-verify: all VERIFIED plus 2 residuals fixed. `tsc` + tests + build green.

A specific residual worth remembering: the grouped memo had to be checked twice — presence
filtering selects *groups*, so a naive filter amputated brand/competitor pairs. The tone
filter had the same latent failure and was checked for it explicitly.

## Code paths

`app/components/dashboard/MentionsPanel.tsx` · scan sample data via the shared workspace loader

## Related

Feeds and is fed by [[Visibility Score]] · [[Competitor Analysis]] ·
QuickTask creation from absent answers → [[Tasks and Attribution]]

---
*Sources: `docs/UI_Fixes.md` (2026-07-27 Mentions + Traffic pass). Curated 2026-08-05.*
