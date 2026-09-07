# Round 4 findings for the READ-MODEL / UI fixer (scan v3)

**R4-U1 (medium) isVerdictRow narrowing silently undercounts citations.**
`lib/scan-store.ts:1129-1130` (filter) -> `:1202` (citation loop). Citations come from row.raw.citations and do not depend on the analysis, but the citation map now iterates discoveryRows, which round 3 narrowed from isObservedRow to isVerdictRow. 40 stored answers, 6 with a parse_error analysis carrying 3 real citations each: the Citations KPI (OverviewPanel.tsx:481) drops by 18 and "Across N cited sources" can lose whole domains, with nothing explaining the gap.
Fix: build the citation map from the observed set (`rows.filter(r => primaryIds.has(r.raw.id) && !r.raw.is_branded && isObservedRow(r))`) and leave only the verdict-bearing builders (prompt table, radar, quadrant) on discoveryRows. Add a test.

**R4-U2 (medium) The engineFilter sample line contradicts the score card beneath it.**
`DashboardPageInner.tsx:649,673`, `VisibilityHero.tsx:352-356`, `VisibilityScoreCard.tsx:54`. Under a platform filter, platformScore.hasData === false (non-indeterminate samples only, dashboard-builder.ts:341) sets confidence.message "No answers stored yet for ChatGPT in this window", while engineFilter.sampleCount = tile.sampleCount counts primary observed rows including indeterminate ones (read-model.ts:455). ChatGPT with 12 stored answers whose analyses all failed prints "based on 12 answers across 1 engine" above "No answers stored yet for ChatGPT in this window".
Fix: word the message off the tile: tile.sampleCount > 0 -> "no analysed answer yet for ChatGPT in this window"; reserve "no answers stored yet" for sampleCount === 0. Add a test.

**R4-U3 (medium) Null topic score rendered as 0 plus "needs attention", and the filtered list disagrees.**
`lib/visibility/dashboard-builder.ts:233` `const score = aggregate.score ?? 0;` with `needsAttention: score < 50`. A topic whose answers are all indeterminate has aggregate.score === null and renders as 0, "needs attention" and "Low visibility on this prompt" (TopicVisibilityCard.tsx:39,59-60): a fabricated zero, which breaks standing rule 6. Round 3 makes it inconsistent: under a platform filter the topic list is rebuilt from promptAnalysis (DashboardPageInner.tsx:673-680), verdict rows only, so the same topic vanishes. The fake 0 also feeds `lib/opportunities/detectors.ts:290` (filter needsAttention), so a pending analysis can generate a recommendation.
Fix: keep score nullable through BuiltTopicRow, render "not measured yet", suppress the bar and needsAttention when null, and make the detector skip null-score topics. Add a test.

**R4-U4 (low) hasPrevious true when the previous row's score was NULL, producing a full-magnitude fake delta.**
`lib/scan-store.ts:530-531,538,554`. previousByPlatform maps `Number(row.visibility_score ?? 0)`, so a previous row with a NULL score becomes 0 and .has(platform) is true; delta = score - 0 = score, rendered as a positive jump. Fix: drop rows with a null visibility_score before building previousByPlatform.

**R4-U5 (low) `n=` is a prompt count next to an answer-denominated score.**
`OverviewPanel.tsx:695-696` prints n={e.promptCount}, which is distinct prompts, not samples. Fix: label it "12 prompts" so the unit is explicit (the v3 tile is unreachable on that legacy-only card).

**R4-U6 (low) --neg-on-soft landed on 2 of 8 sites; adjacent chips render different reds.**
`app/dashboard.css:5438-5439` .mn-chip-negative still --neg on --neg-bg (4.50:1 dark, fails AA) beside .mn-chip-absent at --neg-on-soft, both in the same row (MentionsPanel.tsx:546-559). Same unmigrated pair at css 2617, 3594, 3673, 5616, 5869, 6739, and inline at AlertsPanel.tsx:43 (`critical: { background: "var(--neg-bg)", color: "var(--neg)" }`). Fix: point all of them at --neg-on-soft.

**R4-U7 (low) The unchanged siblings of the rule round 3 fixed are the least readable numbers on the card.**
`app/dashboard.css:3085-3087`. .is-flat moved to --ink-700; .is-pos (--dv-pos) computes 2.18:1 and .is-neg (--dv-neg) 3.61:1 on --white in light theme at 11.5px. Fix: add --dv-pos-on-surface / --dv-neg-on-surface tokens defined in both themes and use them for text (leave the chart fills on --dv-pos / --dv-neg).

## Verified clean by round 4, do not change
noSurface drawer copy; engineFilter staleness and the zero-sample case; entitledTiles dropping reasoned tiles (collector_opt_out is the only reason that can reach a missing tile, and matrix columns map by label not index); hasPrevious legacy default (`s.hasPrevious !== false` keeps old payloads identical); every class the round 3 diff touched clears AA in both themes.

## Cosmetic, noted by the reviewer but not filed: consider only if cheap
The main prompt table's engine cell still shows 0 plus a bar plus "Neutral" for a no_surface row, so the drawer's honesty is not carried up to the row.
