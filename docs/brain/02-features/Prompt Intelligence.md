# Prompt Intelligence

Discovery of prompts worth tracking, plus mining of the prompts competitors already win.
The Discover tab of the Prompts section. Feeds [[Prompt Portfolio]]'s Swap Advisor.

## The core product decision (locked)

**V1 is NOT volume-anchored.** The metric is a **Discovery Signal Score**, renormalized over
whichever sources are actually available, until Google Ads volume connects.

Final ranking is:

```
Tracking Priority = Discovery Signal × Brand Relevance × Intent Value × Competitive Gap
```

— never source popularity alone. Priority is **capped at 3.5/5 while volume is pending**, and
the cap lifts when the seam is filled.

**Manual approval only.** Approved candidates flow into `kb_prompts` through the existing
quota/entitlement path with `source: 'discovery'`. Nothing is ever auto-added.

## Sources (each degrades gracefully)

| Source | Cache | Notes |
|---|---|---|
| Google Autocomplete | 30-day | free |
| Google Trends | 7-day | skip-on-fail |
| Reddit | 7-day | OAuth app-only, privacy-limited fields; shows "unavailable" without env keys |
| Haiku brainstorm | — | ~$0.005 per batched classification call |

`cachedFetch` has stale-fallback, never overwrites a valid entry with an error, and tracks
per-source health. A failing source is **renormalized out** — it never scores as zero.

## Competitor mining

Citation reverse-lookup: a prompt qualifies with ≥3 samples and the competitor present in ≥2,
producing a gap score with mention-rate context. Plus an on-demand competitor scrape,
SSRF-hardened (private-IP/DNS blocking, redirect caps, discover ≤100 / fetch ≤10), limited to
1 per domain per day. See [[Security Posture]].

## Runner

Run keys `manual:date` / `weekly:YYYY-W##` / `onboarding:v1`, transactional claim, queued
onboarding runs (no serverless fire-and-forget), **Monday 03:00 UTC ± 90 min deterministic
jitter**. Surfaces top 20 (Standard) / 40 (Pro).

API error taxonomy: 400/401/403/404/409/422/429/503 — **quota exhaustion is never 402**.

## The volume seam (deferred by founder decision)

`lib/discovery/volume.ts` returns "pending". To switch on: create a Google Ads MCC account
(~30 min, free) → apply for an API developer token (approval takes days–weeks) → implement the
Keyword Planner lookup. Then the metric renames to "Demand-Weighted Opportunity Score", tier
points anchor 50% of the composite, and the 3.5 cap lifts. **Nothing else changes.**

⚠️ This is a critical-path external dependency with **no owner** — see [[Open Questions]].

## Cost

~$0.01 per run (brainstorm + classification) + ~$0.001 embeddings; $0.02–0.05 per on-demand
scrape. ≈$0.05–0.08/brand/month.

## Verification

**68/68 fixtures passed** — renormalization worked example (38.8/50 → 78 → 4.1), source-failure
≠ zero, tier table, priority cap, confidence ladder, quality gate, modifier-preserving dedup,
subreddit ranking, reverse-lookup evidence rules, SSRF localhost/private-IP/off-domain, run keys
+ jitter gate. `tsc` clean. Live smoke: autocomplete (10 real suggestions), Trends, Haiku
brainstorm (20 realistic candidates) with sensible classification.

Bug the fixtures caught: `vs.` canonicalization couldn't consume the dot (no word boundary
after "."), fixed with a lookahead.

## Code paths

`lib/discovery/{volume,scoring,classify,sources,mining,runner}.ts` ·
`/api/workspace/discovery` · `app/components/dashboard/PromptResearchPanel.tsx`

## Screenshots

![[prompt-discovery.png]]
![[promptdiscovery_pipeline.png]]
![[promptdiscovery_weights.png]]

---
*Sources: `prompt-discovery/README.md`, `PromptDiscovery_DeepDive.docx`. Curated 2026-08-05.*
