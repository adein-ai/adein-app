# Adein Brain

The single place where Adein's knowledge lives. Plain Markdown, versioned with the code,
browsable in Obsidian. Every claim here links back to a source — see [[Source Register]].

> **Reading this as Claude?** Start at [[START-HERE]], not here.

**Status at a glance:** pre-launch; dry run 1 done (2026-09-04) and it exposed a scan methodology defect; scan v3 BUILT on `feature/scan-v3` (2026-09-07), review fixes pending, 20-brand run on hold. See [[Visibility v3 Pipeline]] and [[Scan v3 Review Round 1]].
Full picture in [[Current Status]].

**Founder working list:** new founder-controlled ideas and follow-ups go in [[Founder Working List]].
It starts fresh on 2026-10-18 and imports nothing unless the founder explicitly asks. The older
cross-stream pending-work artifact remains historical at
https://claude.ai/code/artifact/d6f18de9-5be2-4696-ad9d-ab226d8d49a6, with its offline copy at
`../../../PENDING-WORK.html`.

---

## Product

| Note | What it answers |
|---|---|
| [[Product Overview]] | What Adein is and what it does |
| [[Current Status]] | Where we are today, what's left before launch |
| [[ICP and Positioning]] | Who we sell to and the wedge |
| [[Pricing and Plans]] | Tiers, quotas, what each plan unlocks |
| [[Pricing Discussion]] | 2026-09-06 measured COGS per engine, plan shapes, margins, Claude and Gemini options, open pricing items |
| [[Competitor Pricing 2026-09]] | Verified competitor plan pricing and like-for-like comparison |
| [[Cost Economics]] | Per-brand running cost and margin rules |
| [[Future Evolution Strategy]] | Proposed path from evidence-backed visibility to category intelligence and services |
| [[Competitive Landscape]] | Profound, Otterly, Peec, Menttion, Searchable, Semrush |
| [[Launch Plan]] | Narrow design-partner launch strategy |

## Features

The product is 14 shipped subsystems. Each note carries purpose, mechanics, locked rules,
verification status, code paths and screenshots.

| Note | One line |
|---|---|
| [[Onboarding]] | 3-step AI wizard → first scan → dashboard |
| [[Visibility Score]] | The core metric: mention rate (composite removed 2026-09-14), confidence |
| [[Reporting Scope]] | The one answer set every visibility number uses: latest completed scan (dry-run) or published period |
| [[Visibility v3 Pipeline]] | The neutral two-stage scan rebuild (2026-09-07): engines, collector, fallback, read model; built, review fixes pending |
| [[Prompt Portfolio]] | 20 tracked slots, A–D grading, Swap Advisor |
| [[Prompt Intelligence]] | Discovery of new prompts + competitor mining |
| [[Competitor Analysis]] | Share of Voice, leaderboard, head-to-head |
| [[Mentions]] | Where and how the brand appears in answers |
| [[Sources and Citations]] | Which domains AI cites, and whether you're on them |
| [[GEO Audit]] | Site Health — 5 dimensions, robots matrix, llms.txt |
| [[Cannibalization]] | Two of your pages fighting for the same answer |
| [[Recommendation Engine]] | 10 detectors → scorecards → the keystone loop |
| [[Recommendation Quality V2]] | work cards from buyer intent, cited pages read from content, held reasons (branch) |
| [[Brief Generator]] | Lazy Sonnet briefs in the brand's voice |
| [[Tasks and Attribution]] | Ship it, then honestly measure what moved ⭐ |
| [[AI Insights and Traffic]] | Presence score + GA4 "AI drove X visits" |
| [[Billing and Entitlements]] | Stripe, access states, capability gating |
| [[Workspace Hub]] | Brand, Team, Billing, Integrations |
| [[Marketing Site]] | cleraeoai.com — public site + /ai-readiness magnet |
| [[Marketing LP React Site]] | LIVE at cleraeo-lp-react.vercel.app — React/Vite LP, dark+light, 4 pages |

## Architecture

- [[System Architecture]] — stack, data flow, the scan pipeline
- [[Database Schema]] — 27 migrations, all applied
- [[Design System]] — 8b tokens, dark-default, verdict-strip language
- [[Security Posture]] — SSRF hardening, domain verification, what's been fixed

## Decisions & history

- [[Dry Run 1 and Scan Redesign]] — what the first real run found; two-stage scan, cadence, pricing decisions
- [[Scan v3 Review Round 1]] — the unfixed findings from the 2026-09-07 adversarial reviews, with the fix-pass file ownership
- [[Decision Log]] — every locked decision with its rationale
- [[Deferred - V1.5 and V2]] — what we consciously did not build
- [[Change History]] — the running build log, newest first
- [[Dashboard UI Decisions and Change Record]] — canonical dashboard decisions, local UI changes, and deployment checklist

## Operations

- [[Founder Working List]] — the fresh rolling list; only founder-requested items are added
- [[Maintenance Runbook]] — routine checks, how to run them
- [[Incident Runbook]] — when something is broken in production
- [[Verification Standard]] — the adversarial-agent rule, zero-bug exit
- [[Dry Run Cadence Decision]] — the direct six-brand, alternate-day dry-run schedule and spend guardrails
- [[Scan v3 Scoring and Noise]] — why visibility swings between identical runs, the 7 formula defects, the measured fix
- [[Environment and Secrets]] — which env vars exist (never their values)
- [[Content Agent]] — founder's social content system: one insight → a week of assets, rendered locally
- [[Video Series]] - the video operating manual: Wednesday teaser + Saturday 30-90s story, the cast, the workflow
- [[Instagram Creative Director]] — the creative brief governing everything Adein posts on Instagram
- [[Orbital Abstraction Visual System]] - the 16-family visual system behind every carousel, story and social image; light and dark, gates enforced in code

## Knowledge hygiene

- [[Source Register]] — every source document and where it lives
- [[Session History]] — what happened across build sessions
- [[Contradictions]] — conflicts found between documents, unresolved
- [[Open Questions]] — decisions not yet made
- [[Risks]] — active risks and technical debt

---

*Vault created 2026-08-05 from the repo, product-docs, the external Adein folders and
32 Claude Code session transcripts. Maintenance rules in [[START-HERE]].*

- [[Measurement Records 2026-09]] — raw numbers from every measured run: dry runs, vendor benchmarks, concurrency sweep, rate-limit headers

- [[Final LLM Audit 2026-09-09]] — local security/code corrections, verification evidence and outstanding production gates.
