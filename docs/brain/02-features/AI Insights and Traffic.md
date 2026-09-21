# AI Insights and Traffic

The free executive layer plus GA4's "AI search drove X visits". Renamed from "AI Insights" to
**Traffic** during the section pass. **$0 running cost** — aggregator-only, GA4 free tier.

## The third KPI

```
AI Presence Score = 0.5 × visibility + 0.3 × SoV + 0.2 × platform coverage
```

Completes a three-KPI story: **Health** = site quality ([[GEO Audit]]) · **Opportunity** =
upside ([[Recommendation Engine]]) · **Presence** = performance today. Shown with a monthly trend.

## Three insight rollups

| Insight | Rule |
|---|---|
| **Weakness radar** | gap ≥ 15 points; trust copy used verbatim |
| **Prompt ranking** | needs ≥5 prompts with ≥14 days; warm-up excluded; top/bottom 3 + fastest improving/declining |
| **LLM ranking** | balanced "IF this LLM matters to you" framing |

All computed via the visibility aggregator — **never row-averaged**. (Row-averaging was an
actual bug in an earlier spec: the free-features queries averaged a visibility column that
doesn't exist, and were rewritten to compute from components.)

Plus an executive summary, a **What Changed** strip, and an Opportunity Highlight whose
"Take Action" goes straight to Recommendations.

## GA4 integration

**Service account, not OAuth** — the user adds our service-account email as a Viewer on their
property and pastes the numeric property ID. A genuine 2-minute setup versus an OAuth app.

- JWT RS256 signed with Node crypto — **zero new dependencies**.
- Sessions/users by `sessionSource`, matched against a 10-source AI registry, plus capture of
  unknown AI-like sources so the registry can be maintained.
- MoM %, AI traffic share, "Connected ✓" + Last Synced, 30-minute cache in
  `brand_profiles.metadata`, stale-served on transient failure.
- Landing-pages query with a **server-side** AI-source filter → "Where AI visitors land".
- Env: `GA4_SERVICE_ACCOUNT_JSON`.

**Honesty:** an undercounting card explains that AI referrals are systematically under-reported,
and the UI distinguishes five distinct states — not-connected / no-access / bad-property /
api-error / load-failure. Dead disabled controls were removed rather than left greyed out.

## Progressive disclosure

Locked cards show current progress ("3/5 prompts") instead of being blank or hidden. Date
filter 7/30/90 (30d active, others future-proof stubs). Calculation tooltips throughout.

## Verification

Fixtures: LLM ranking order, weakness ≥15 + trust copy, warm-up exclusion, 3/5 progress lock,
presence math exact (60 = .5×71 + .3×55 + .2×40). GA4 source matching verified —
`chatgpt.com` ✓, subdomains ✓, `google.com` correctly **excluded**. Stale-cache crash guarded.

**Live GA4 E2E is still pending** — needs a Google Cloud service account with the Analytics
Data API enabled and a real property. See [[Current Status]].

## Code paths

`lib/insights.ts` · `lib/ga4.ts` · `/api/workspace/insights` · `/api/workspace/ga4` ·
`InsightsPanel.tsx`

## Screenshots

![[chunk_insights_ga4.png]]
![[mocks-traffic-connected.png]]
![[free_insights_tab.png]]

---
*Sources: `insights-ga4/README.md`, `FreeFeatures_DeepDive.docx`, `AI_Insights_PRD_Update.docx`, `docs/UI_Fixes.md`. Curated 2026-08-05.*

## Dashboard redesign, coded locally (2026-09-21)
Traffic is rebuilt (`InsightsPanel.tsx`, `tv-*` CSS) around one question: is AI sending visits. Four KPI cards, a three-count "Answers, citations and visits" card (no conversion rate), visits by assistant, landing pages with a "Cited in AI answers" column joined in the UI from the Sources payload, and the connect-GA4 card first when not connected.
- Retired from this page: executive summary, LLM ranking, competitor weakness radar, prompt performance ranking (the last still has no home). The insights fetch was dropped with them.
- Open: hide the top-bar scan and topic filters on Traffic (shell), GA4 visits by day (fetch change), confirm `GA4_SERVICE_ACCOUNT_JSON` in Vercel.
