# System Architecture

## Stack (as built)

| Layer | Choice |
|---|---|
| App | **Next.js (App Router) + React + TypeScript**, deployed on Vercel |
| Data | **Supabase** — Postgres 17, RLS on every table, Supabase Auth |
| LLM | Anthropic (Haiku for classification, Sonnet for briefs) + OpenAI (embeddings) |
| Engines sampled | ChatGPT, Perplexity, Gemini, Claude ([[Product Overview]]) |
| Scheduling | Vercel cron → `/api/cron/collect-samples` |
| Payments | **Stripe via raw fetch — no SDK** ([[Billing and Entitlements]]) |
| Analytics-in | GA4 Data API via a service-account JWT, zero new deps |

> **Planning-vs-reality note.** The original spec called for a Python/FastAPI recommender
> microservice, BullMQ/Redis job orchestration, pgvector and Playwright. **None of that shipped.**
> The recommender is deterministic TypeScript in-process, jobs run on Vercel cron, embeddings
> are computed via API, and crawling is plain `fetch` behind a seam. A Go API exists under
> `services/api` but is **disabled** — see [[Contradictions]].

## Request/data flow

```
Onboarding ──► workspace + brand_profile + competitors + kb_prompts
                     │
                     ▼
        cron ──► collect-samples ──► per-engine scan
                     │                    │
                     │                    ├─► scan_prompt_results (per answer: mention,
                     │                    │     position, sentiment, competitor_details)
                     │                    ├─► scan_citations
                     │                    ├─► visibility_samples  (the metric substrate)
                     │                    └─► scan_live_events    (transient, onboarding feed)
                     │
                     ├─► measureDueTasks()   → attribution_snapshots
                     ├─► sweepLifecycle()    → task lifecycle
                     ├─► opportunity detection (best-effort after sampling)
                     └─► daily_kpi_snapshots
                                          │
   aggregator (lib/visibility/*) ─────────┘
        │
        ├─► Visibility Score, LLM matrix, topics      → dashboard
        ├─► SoV + leaderboard                         → Competitors
        ├─► citation analysis                         → Sources
        └─► detectors → opportunities                 → Recommendations → Tasks
```

Two rules hold this together:

1. **The aggregator is the single source of every number.** Panels never recompute — this is
   why `sovPct` is exported and reused rather than duplicated.
2. **A shared workspace loader** (`lib/workspace-data.ts`) feeds opportunities, competitors and
   sources, so payload parity is by construction, not by discipline.

## Key seams (deliberate single points of change)

| Seam | Today | Becomes |
|---|---|---|
| `crawlPage()` in `lib/geo-audit/crawl.ts` | plain fetch | Playwright (V1.5) |
| `lib/discovery/volume.ts` | returns "pending" | Google Ads Keyword Planner |
| `safeFetch` | IP-pinned node http(s) | — (security boundary, see [[Security Posture]]) |
| `lib/plan.ts` | plan quotas | reads entitlements first |

## Cross-cutting rules

- **Multi-tenancy:** workspace scoping on every table, enforced by RLS (all 33 tables).
- **Graceful degrade everywhere:** a missing table produces a warning and a degraded panel,
  never a 500. This was designed for the period when migrations lagged the code.
- **Fail-closed on security, fail-open on metering** — a deliberate asymmetry: we would rather
  give away a brief than expose data.
- **Serverless discipline:** no fire-and-forget for work that must happen (discovery runs are
  queued rows, not background promises); `maxDuration 300` on audit runs.

## Environments

Local dev via `.env.local` (never committed). Preview dev server config in `.claude/launch.json`
as `theaeo-dev`. Production on Vercel; `x-real-ip` is trusted as platform-set.

## Related

[[Database Schema]] · [[Security Posture]] · [[Design System]] · [[Maintenance Runbook]]

![[workflow_diagram.png]]

---
*Verified against the repo and Supabase on 2026-08-05.*
