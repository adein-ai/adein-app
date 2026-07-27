# Build Brief — Scheduled Run 06:10 AM IST, 2026-07-27

Authorized by Tejanshu (full design + build authority granted in chat, 2026-07-27).
Work in `/Users/tejsuniverse/Claude Code/ClerAEO/Codes/theAEO`, branch `feature/design-8b`.
Push to `origin` (Rusty29-Pipelined/cleraeo-final) ONLY — never to the `shubham` remote.
Dev server: preview `theaeo-dev`; test login cleraeo.e2e.0719@gmail.com / E2eTest!20260719.

## Standing rules (memory: cleraeo-verification-rule + this chat)
1. Persona: SME founder-operator, 4 minutes, skeptical, action-hungry. Verdict first,
   number second, evidence on demand. Weakness surfaces itself. Numbers survive
   cross-examination. Calm density. Eye-soothing.
2. EVERY section: adversarial logic agent + adversarial UI agent (both themes, edge cases,
   empty states) → fix ALL confirmed findings → round-2 re-verify → only then done.
   FINAL CONDITION: zero bugs/errors. tsc + unit tests + `next build` must pass.
3. Free features: add without asking, list them in the final report.
   Costly features: do NOT build; list with cost reasoning in the final report.
4. No dummy data in the live app ever. Dummy mocks → PNG in docs/ + shown in report.
5. QuickTask buttons only where improvement is needed (never on green data).
   Reuse `QuickTaskButton` + `createQuickTask` (origin chip, dedupe on signature).
6. Design language: tokens in dashboard.css (both themes, dark default), 8b widgets
   (verdict strips like cb-/mn-/tf-verdict, glow bars, score rings, icon-tile engine
   chips pp-echip-*, drawers, pull-quotes). Match existing sections.

## Task 0 — finish the pending round (was interrupted by session limit)
Round-2 re-verification of the QuickTask/Mentions/Traffic fixes just made (commits
fb77a9a..HEAD uncommitted work — commit first). Verify:
- QuickTaskButton fixed-position popup (note known accepted issue: fixed coords go
  stale if user scrolls with popup open — assess severity, fix if confirmed bad)
- weakest-engine from platformsAll; single-engine guard
- createQuickTask dedupe scoped pending/in_progress (migration 20260727190000 applied
  live already); capSignature; error logging
- Mentions grouped memo (presence selects groups, pairs never amputated; check the
  TONE filter doesn't amputate pairs either — flagged as possible residual)
Fix anything found, verify live both themes, commit, push origin.

## Task 1 — Sources section (full treatment)
Research first (WebSearch): how Otterly / Peec / Profound / Searchable / HubSpot AEO
present citation/source analytics. Then build (agreed scope from chat):
- Verdict strip: "AI cites N domains about you · your site is only X% of citations"
- "Domains to win" ranking: most-cited sources where brand_on_page = No → QuickTask
  button per row ("Get listed on <domain>")
- Own-site vs marketplace vs competitor-owned vs other share (reuse competitor domains
  from competitors table websiteUrl, same logic as buildCitationShare)
- Per-source drill: which prompts cited this domain (scan_citations + samples data)
- 8b table polish. Citation gaps keep but restyle.

## Task 2 — Actions hub: Recommendations, Tasks, Prompts, Site Health
Research each (quick pass, one search per section: "AEO tool recommendations/actions
UI", "task tracking attribution AEO", "prompt management AI visibility tool",
"site audit AEO llms.txt UI"). Then redesign each to the section standard:
- Recommendations (OpportunitiesPanel + scorecards): verdict strip (open opportunities ·
  est. total impact), 8b opportunity cards, impact chips, one-click create-task (already
  exists — polish), weekly-opens quota surfaced honestly.
- Tasks (TasksPanel): verdict strip (open · shipped · measured, avg lift when data
  exists), origin chips (done), lifecycle pills polish, trend stat pair (done) —
  focus on look & feel; attribution story prominent ("proof" framing).
- Prompts (YourPromptsPanel + PromptResearchPanel): tracked list gets per-engine result
  dots + score bars (reuse pp-* patterns); Discover tab: candidate cards polish,
  signal/priority chips 8b style. Quota meter honest (20/20 used).
- Site Health (SiteHealthPanel + IssuesPanel): verdict strip (score ring + top issue),
  5-dimension bars (already 8b), issues list with severity chips + QuickTask per issue
  (sources section rules), llms.txt / robots status tiles.

## Task 3 — Workspace hub: Brand, Team, Billing, Integrations
Lighter pass (settings pages, not analytics): consistent headers, 8b form styling,
verdict-ish summaries where sensible (Brand: kit completeness ring; Billing: plan card
with quota meters; Integrations: connection status tiles GA4/Stripe/engines with honest
states; Team: member list polish). No new backend. Research optional (one search:
"SaaS settings page design patterns 2026" if useful).

## Task 4 — Final report (single message at the end)
- Per section: what changed, free features added (bulleted), costly features listed
  with cost reasoning, verification scorecard (findings found/fixed per round)
- Screenshots: both themes per section (live), dummy mocks where data absent
- Update docs/UI_Fixes.md + docs/EXPENDITURES.md (costing rule) + memory
- Remaining known items: spacing/ultrawide pass, ⭐ reason-everything pass, V1.5
  parking lot, topic-tagging data fix, per-scan stored score formula note

## Do NOT
- Push to shubham remote · commit .env.local · run destructive DB ops
- Add paid/API-key-requiring features · exceed scope into V1.5/V2 items
