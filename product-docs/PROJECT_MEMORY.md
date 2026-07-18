# ClerAEO — Project Memory

*Concise context for resuming work in a fresh session. Paste this as the first message in a new Claude chat.*

---

## What ClerAEO Is

An AEO (Answer Engine Optimization) tool that tracks brand visibility across 5 LLMs (ChatGPT, Perplexity, Gemini, Claude, Copilot) and recommends actions to improve it.

Existing dashboard already tracks visibility, mentions, citations, LLM matrix, topic visibility, industry ranking. Building a **Recommendation Engine** on top of it — this is what the current work is about.

## ICP + Positioning

- **Target**: D2C agencies managing 5–15 brands + individual D2C brands
- **Wedge**: *"Profound features. Otterly Starter pricing."*
- **Moats**: Attribution Tracker (rec → measurable lift), real Reddit monitoring, per-LLM platform-specific recs, published methodology

## Pricing (LOCKED)

| Tier | Price/mo | Brands | Prompts/brand | Recommender |
|---|---|---|---|---|
| Standard | $29 | 1 | 15 | No |
| Pro | $59 | 1 | 30 | Yes |
| Studio | $149 | 5 | 30 | Yes |
| Agency | $299 | 10 | 30 | Yes |
| Enterprise | Custom | 20+ | Custom | Yes + SLA |

All tiers: daily refresh. 5 LLMs bundled, no add-ons. Refresh + engines are non-negotiable competitive advantages.

## Tech Stack (LOCKED)

- Frontend: Next.js + React + TypeScript + Tailwind (existing)
- API: Node.js + TypeScript (existing)
- Recommender service: Python + FastAPI (new microservice)
- DB: PostgreSQL + pgvector (existing + extension)
- Job orchestration: BullMQ (Redis-backed)
- Crawler: Playwright (existing — reuse)
- LLM routing: Claude Haiku 4.5 (simple) / Sonnet 4.6 (default) / Opus 4.8 (YMYL only)
- Embeddings: OpenAI text-embedding-3-small

## Sampling Strategy (LOCKED)

- **2 samples per (prompt × LLM × day)**, spread 6am + 6pm UTC
- **7-day rolling window** default, 30-day toggle
- Rolling window = samples reused across overlapping windows for free
- Warm-up for new prompts: 3 samples days 1–2, then 2/day
- Cost impact: ~$6.50/brand Standard, ~$13/brand Pro

## Visibility Score (LOCKED)

```
visibility = (mention_rate × 0.50) 
           + (position_quality × 0.30) 
           + (llm_coverage × 0.20)
```

- Weights: **50 / 30 / 20** (Option A — Balanced)
- Position decay: **Harmonic** — `position_score(p) = 100 / p`
- Confidence display: Low (<3 days data), Medium (3–6 days), High (≥7 days)
- W/W change: show number only if |change| ≥ 5%
- Brand detection: exact + alias list (JSON on accounts table)
- "I don't know" responses excluded from denominator, tracked separately

**Deep-dive doc**: `~/Claude Code/ClerAEO/docs/Visibility_DeepDive.docx`

## Feature Clusters (6 pairs)

1. ✅ **Visibility** (dashboard scoring) — DONE
2. **Recommendation Core** — Gap Detector + Opportunity Store
3. **Audit System** — GEO Audit Engine + Cannibalization Detector
4. **Prompt Intelligence** — Prompt Discovery + Competitor Prompt Mining
5. **Brief Generation** — Brief Generator + Brand Kit/Vertical Templates
6. **Attribution Loop** — Attribution Tracker + Tasks Workflow
7. **Forum Signals** — Reddit Monitor + Quora Monitor

Sequential order recommended. ~3 hours per cluster (deep-dive chat + doc).

## Feature Details Consolidated

### Recommendation Types (12 in V1)
Content gap, On-page rewrite, Schema fix, Freshness/decay, Per-LLM platform-specific, Prompt recommendation, Negative prompt rec, Reddit/Quora engage, Cannibalization fix, Competitor prompt mining, Win-adjacent expansion, Intent/funnel balance.

### Engine Components (12 in V1)
Gap Detector, GEO Audit Engine, Brief Generator, Freshness Validator, Attribution Tracker, Forum Monitor, Prompt Discovery Engine, Competitor Prompt Mining, Semantic Clustering, Intent/Funnel Classifier, Cannibalization Detector, Content Hash Validator.

### Vertical Templates
Blank at V1. Customize live for first 5 clients. D2C beauty/apparel/food are likely first 3 verticals.

### Brief Format
Paragraph-length (~300-500 tokens), 7 per brand per week. **Lazy generation** — only when user opens opportunity card. Not full articles.

## Cost Economics (per brand, after optimization)

| Tier | Revenue | Cost | Margin |
|---|---|---|---|
| Standard (1 brand) | $29 | $5.50 | $23.50 (81%) |
| Pro (1 brand) | $59 | $15 | $44 (75%) |
| Studio (5 brands) | $149 | $75 | $74 (50%) |
| Agency (10 brands) | $299 | $150 | $149 (50%) |

Cost savers applied: Claude prompt caching (40% off cached input), Batch API (50% off async), Haiku for simple tasks, shared competitor crawls, lazy brief generation, rolling window.

## Competitive Landscape

Key comparisons (as of research):
- **Profound** — enterprise-priced ($2,500+), hourly refresh, real prompt volume data (licensed panels)
- **Otterly** — $29 starter (weekly refresh!), $99 Pro, add-on pricing trap
- **Semrush AI Toolkit** — $99 + $130 base = $229, 289M+ prompt database
- **Goodie AI** — $99–$299, has attribution loop (probabilistic, not per-rec deterministic — this is the key differentiator ClerAEO can beat)
- **Listable Labs** — $15–$400
- **Peec AI** — $89+

## Timeline

- Semi-full-time work, ~5 hrs/day
- Target: mid-July for Lean V1
- 3-week build window
- 1 backend engineer + user (founder, product-side)

## Workflow (LOCKED)

- **Per-cluster deep-dives** — one chat per cluster, paste this memory file first
- **Templated per-cluster doc structure** — 10 sections (What/Problem/Inputs/Outputs/Logic/Dependencies/Open Qs/Test Plan/Cost/Scope)
- **Master spec is source of truth** — update it if decisions change
- **Feature dependency map** — sketch before each deep-dive

## Artifacts Locations

All artifacts in `~/Claude Code/ClerAEO/`:

```
~/Claude Code/ClerAEO/
├── PROJECT_MEMORY.md                    (this file)
├── docs/
│   ├── ClerAEO_V1_EngineeringSpec.pdf   (master spec)
│   ├── ClerAEO_V1_workflow.docx         (workflow doc, user-edited)
│   ├── Cleraeo Final stack.docx         (user-edited stack doc)
│   ├── ClerAEO_Feature_Tracker.xlsx     (76-feature tracker, 3 cols)
│   └── Visibility_DeepDive.docx         (Cluster 1 done)
├── scripts/
│   ├── generate_doc.py                  (PDF gen)
│   ├── generate_docx.js                 (DOCX gen)
│   ├── generate_diagram.py              (main workflow diagram)
│   ├── generate_tracker.py              (Excel tracker gen)
│   ├── generate_visibility_diagrams.py  (visibility diagrams)
│   └── generate_visibility_doc.js       (visibility DOCX gen)
└── assets/
    ├── workflow_diagram.png
    └── visibility_*.png                 (6 visibility diagrams)
```

## Communication Preferences (LOCKED)

- Direct, concise, no fluff or filler
- Tables and lists preferred over prose walls
- Honest disagreement over agreement — call out when I'm wrong
- Push back with reasoning, not just validation
- Skip repeat context — get to the answer
- End-of-turn summary: 1–2 sentences max
- No emojis unless requested
- Only use bold sparingly; avoid heavy formatting

## Common Missteps to Avoid

- Don't confuse "prompt volume" (query search volume) with "attribution" (rec lift) — user called this out
- Don't over-index on my initial claims — verify with search when questions arise (e.g., "does anyone else have this feature?")
- Don't inflate cost estimates by assuming daily refresh + 3 samples + high brief volume when small tier is 15 prompts + 2 samples + 7 briefs/week
- Don't add features that aren't customer-validated — mark inferred vs validated
- Don't recommend building custom PM tools — Excel/Linear/Notion first
- Don't underbudget diagram legibility — user cares about visual polish

## Open Items (not yet decided)

- Cluster 2 onwards deep-dives (Recommendation Core next)
- First 5 pilot customer selection (D2C agencies)
- Founder discount for first 5 (Pro at $29 grandfathered?)
- Free GEO Audit tool (V1.5 lead-gen)
- DataForSEO integration (V1.5, ~$0.50/brand for verified volume)

## Current Status

- **Master spec**: DONE (locked)
- **Feature tracker**: DONE (76 features, ready for engineering)
- **Cluster 1 (Visibility)**: DONE (formula locked, deep-dive doc built)
- **Clusters 2–6**: NOT STARTED — do them one at a time in fresh chats
- **Engineering build**: NOT STARTED — waiting for cluster deep-dives to finish

---

## How to Resume

1. Open new Claude Code chat
2. Paste this file as the first message
3. Say: *"We're doing Cluster N — [Cluster Name]. Same template as Visibility deep-dive."*
4. Provide any new information (customer interviews, pricing decisions, etc.)
5. I'll produce: stress-tested doc + diagrams saved to `~/Claude Code/ClerAEO/docs/`

*Last updated: end of Cluster 1 (Visibility) work.*
