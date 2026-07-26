# UI Fixes — Section-by-Section Pass (started 2026-07-26)

Running log of UI changes agreed during the live review sessions. One section at a time;
each item gets checked off when deployed and verified in both themes.
Screen context: primary review on a 34-inch ultrawide — every fix must be checked at
~1440px AND ultrawide width.

## Visibility section (current)

- [x] 1. **Orbit chips must revolve.** The engine chips (ChatGPT, Claude, …) were static;
  they now revolve slowly around the dotted orbit circle (60s per revolution, text stays
  upright, phase-spaced evenly). Paused under `prefers-reduced-motion` (chips hold their
  phase positions).
- [x] 2. **Remove the "(±6%)" margin** from the AI Visibility Score card headline. The
  confidence margin stays available in the tooltip/subtitle data, but the headline shows
  the clean score only.
- [ ] 3. **Position + sentiment showing 0 / N/A** — explained (see notes below); product
  decision pending: either compute competitor position+sentiment from mention context in
  the parser, or relabel the radar axes honestly until then.
- [ ] 4. **Prompt Analysis layout** — too much dead space. ON HOLD: user is providing a
  design from the board. Do not improvise.
- [x] 5. **Explain the score calculation** — documented below and in chat.

## Spacing (global, pending)
- [ ] Content max-width cap (~1440–1520px) so ultrawide doesn't stretch cards
- [ ] Density pass: card padding 22→18px, section gaps tightened
- [ ] Wide-screen 3-column grid tiers instead of stretched 2-column

## Later sections (order agreed)
Prompts (awaiting A/B/C/D pick) → Competitors → Recommendations → Mentions → Tasks →
Sources/Traffic → Workspace tabs.

---

## Notes

### How the Visibility Score is calculated
`score` = share of tracked AI answers that mention the brand, over the selected window:
each scan asks every tracked prompt on every connected engine; the parser (alias-aware)
marks each answer mentioned/not; score = mentioned ÷ total answers × 100. Daily snapshots
(`daily_visibility_snapshots`) store it per day for the trend. The `(±N%)` was the
**sampling margin** from `computeConfidence()` (lib/visibility/confidence.ts): with few
answers/days the score could swing by that much; tier low/medium/high by days-of-data and
sample count. Removed from the headline per fix #2.

### Why position/sentiment are 0 or N/A
- **Your brand**: position = average rank of the brand within answers that mention it;
  sentiment comes from the per-answer parser output (`scan_prompt_results.sentiment`).
  Sentiment shows 0 on the radar when answers are overwhelmingly "neutral" (breakdown
  sentimentPoints ≈ 0) — common for factual list-style AI answers.
- **Competitors**: the pipeline only stores position/sentiment context for the *tracked
  brand's* mention rows, not per-competitor, so the radar deliberately renders N/A for
  competitor position/sentiment (CompetitorRadarCard note). Fixing it for real means the
  parser extracting per-competitor rank + tone per answer — a scan-pipeline change, not a
  UI one.
