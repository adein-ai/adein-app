# Prompt Intelligence — Discovery + Competitor Mining

Finds prompts worth tracking via a multi-source composite and the prompts
competitors already win. Built per `PromptDiscovery_DeepDive.docx` +
`Prompt_Intelligence_PRD_Update.docx`.

**Core product decision (locked):** V1 is NOT volume-anchored. The metric is
the **Discovery Signal Score** (renormalized over available sources) until
Google Ads volume connects; final ranking is **Tracking Priority = Discovery
Signal × Brand Relevance × Intent Value × Competitive Gap** — never source
popularity alone. Manual approval only; approved candidates flow into
`kb_prompts` through the existing quota/entitlement path (`source: 'discovery'`).

## Files

- `migration/20260727120000_prompt_discovery.sql` — `prompt_discovery_runs`
  (run keys, states incl. `partial`, locks), `prompt_candidates` (two scores +
  components, lifecycle, idempotent decisions), `discovery_cache`; extends
  `kb_prompts.source` with `'discovery'`. **10th migration in the apply-at-the-end pile.**
- `lib/volume.ts` — the Google-volume SEAM (returns "pending" V1 — see switch-on below).
- `lib/scoring.ts` — renormalized signal score + explanation, Tracking Priority
  (capped 3.5/5 while volume pending), confidence ladder, quality gate,
  canonical forms, modifier-aware dedup, subreddit ranking (70/20/10 + 5-pt capped bonus).
- `lib/classify.ts` — ONE batched Haiku call → relevance/intent/funnel/category/
  entity/modifiers for all candidates (~$0.005); heuristic fallback keeps runs alive.
- `lib/sources.ts` — Autocomplete (30-day cache) · Trends (7-day, skip-on-fail) ·
  Reddit (OAuth app-only, 7-day cache, privacy-limited fields) · Haiku brainstorm;
  `cachedFetch` with stale-fallback + never-overwrite-valid-with-error + source health.
- `lib/mining.ts` — citation reverse-lookup (≥3 samples, competitor in ≥2; gap
  score + mention-rate context) + SSRF-hardened competitor scrape (private-IP/DNS
  block, redirect caps, discover ≤100 / fetch ≤10, page selection rules).
- `lib/runner.ts` — run pipeline, run keys (`manual:date` / `weekly:YYYY-W##` /
  `onboarding:v1`), transactional claim, queued onboarding runs, Monday 03:00 UTC
  ±90 min deterministic jitter, surface top 20 (Standard) / 40 (Pro).
- `api/discovery.route.ts` — `/api/workspace/discovery` GET (all derived fields —
  UI recreates no rules) · POST run / approve ("Approve and Track", idempotent,
  quota preview) / reject (60-day suppression) / scrape (1/domain/day).
  Error taxonomy: 400/401/403/404/409/422/429/503 — quota exhaustion is never 402.
- `ui/PromptResearchPanel.tsx` — summary, source availability, filters/sorts,
  explainable score cards, approve preview, competitor scan buttons.
- Also edited: cron route (`runScheduledDiscovery`), onboarding complete
  (queued run row — no serverless fire-and-forget), DashboardPageInner (nav
  unstub), dashboard.css, `lib/workspace-prompts.ts` (source param).

## Setup (optional env — everything degrades gracefully without)

- **Reddit (free, ~2 min):** create a "script" app at reddit.com/prefs/apps →
  set `REDDIT_CLIENT_ID` + `REDDIT_CLIENT_SECRET` in `.env.local`. Without
  them the Reddit source shows "unavailable" and the score renormalizes.
- **Google search volume (deferred by founder decision):** create the ClerAEO
  Google Ads Manager (MCC) account (~30 min, free) → apply for an API
  developer token (Google approval takes days–weeks) → implement the Keyword
  Planner lookup in `lib/discovery/volume.ts` + env keys. Then the metric
  renames to "Demand-Weighted Opportunity Score", tier points anchor 50% of
  the composite, and the 3.5/5 priority cap lifts. Nothing else changes.

## Status / failures log (2026-07-19)

| Item | Status |
|---|---|
| Fixture suite (renormalization worked example 38.8/50→78→4.1; source-failure ≠ zero; tier table; priority cap 3.5; confidence ladder; quality gate; modifier-preserving dedup; subreddit ranking; reverse-lookup evidence rules; SSRF localhost/private-IP/off-domain; run keys + jitter gate; heuristic intents) | ✅ 68/68 passed |
| TypeScript | ✅ Clean (`npx tsc --noEmit`) |
| Live smoke | ✅ Autocomplete (10 real suggestions) · ✅ Trends · ✅ Haiku brainstorm (20 realistic candidates) + batched classification (sensible relevance/intent/modifiers) · Reddit correctly reports "not configured" until OAuth env set |
| Bug found by fixtures | `vs.` canonicalization regex couldn't consume the dot (no word boundary after "."); fixed with lookahead |
| Screenshot evidence | ✅ `docs/Feature Plans/screenshots/prompt-discovery.png` |
| **Real-data E2E** (weekly cron → candidates → Approve and Track → Your Prompts) | ⏸ Joins the end-of-chunks migration pass (10 migrations pending) |
| Go API parity | ⚠️ Next.js only; Go port tracked separately |

## V1.5 parked

Keywords Everywhere exact volumes · GSC cost-optimizer · multi-locale · Quora +
full Reddit rec type w/ attribution (Cluster 10 Forum Monitor) · guided
brainstorm hints · CSV export · discovery history UI · auto-add · custom
cadence · dedicated source-health/scrape-run tables.
