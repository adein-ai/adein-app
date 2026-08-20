# ClerAEO Brain

The single place where ClerAEO's knowledge lives. Plain Markdown, versioned with the code,
browsable in Obsidian. Every claim here links back to a source — see [[Source Register]].

> **Reading this as Claude?** Start at [[START-HERE]], not here.

**Status at a glance:** pre-launch, product feature-complete, final polish + 5-brand dry run pending.
Full picture in [[Current Status]].

---

## Product

| Note | What it answers |
|---|---|
| [[Product Overview]] | What ClerAEO is and what it does |
| [[Current Status]] | Where we are today, what's left before launch |
| [[ICP and Positioning]] | Who we sell to and the wedge |
| [[Pricing and Plans]] | Tiers, quotas, what each plan unlocks |
| [[Cost Economics]] | Per-brand running cost and margin rules |
| [[Competitive Landscape]] | Profound, Otterly, Peec, Menttion, Searchable, Semrush |
| [[Launch Plan]] | Narrow design-partner launch strategy |

## Features

The product is 14 shipped subsystems. Each note carries purpose, mechanics, locked rules,
verification status, code paths and screenshots.

| Note | One line |
|---|---|
| [[Onboarding]] | 3-step AI wizard → first scan → dashboard |
| [[Visibility Score]] | The core metric — composite, harmonic decay, confidence |
| [[Prompt Portfolio]] | 20 tracked slots, A–D grading, Swap Advisor |
| [[Prompt Intelligence]] | Discovery of new prompts + competitor mining |
| [[Competitor Analysis]] | Share of Voice, leaderboard, head-to-head |
| [[Mentions]] | Where and how the brand appears in answers |
| [[Sources and Citations]] | Which domains AI cites, and whether you're on them |
| [[GEO Audit]] | Site Health — 5 dimensions, robots matrix, llms.txt |
| [[Cannibalization]] | Two of your pages fighting for the same answer |
| [[Recommendation Engine]] | 10 detectors → scorecards → the keystone loop |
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

- [[Decision Log]] — every locked decision with its rationale
- [[Deferred - V1.5 and V2]] — what we consciously did not build
- [[Change History]] — the running build log, newest first

## Operations

- [[Maintenance Runbook]] — routine checks, how to run them
- [[Incident Runbook]] — when something is broken in production
- [[Verification Standard]] — the adversarial-agent rule, zero-bug exit
- [[Environment and Secrets]] — which env vars exist (never their values)

## Knowledge hygiene

- [[Source Register]] — every source document and where it lives
- [[Session History]] — what happened across build sessions
- [[Contradictions]] — conflicts found between documents, unresolved
- [[Open Questions]] — decisions not yet made
- [[Risks]] — active risks and technical debt

---

*Vault created 2026-08-05 from the repo, product-docs, the external ClerAEO folders and
32 Claude Code session transcripts. Maintenance rules in [[START-HERE]].*
