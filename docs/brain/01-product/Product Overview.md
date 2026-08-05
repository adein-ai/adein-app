# Product Overview

**ClerAEO** is an Answer Engine Optimization (AEO) product. It tracks how visible a brand is
inside AI assistant answers, explains why, tells the brand what to fix, and then measures what
moved after they shipped the fix.

Public name: **ClerAEO AI** · domain **cleraeoai.com** · see [[Marketing Site]].

## The loop (this is the product)

```
see  →  recommend  →  ship  →  measure
```

1. **See** — daily sampling of tracked prompts across AI engines produces the
   [[Visibility Score]], plus [[Mentions]], [[Competitor Analysis]] and [[Sources and Citations]].
2. **Recommend** — deterministic detectors turn those observations into ranked, explainable
   scorecards ([[Recommendation Engine]]), optionally with a written [[Brief Generator|brief]].
3. **Ship** — a scorecard becomes a task the operator actually does.
4. **Measure** — [[Tasks and Attribution]] compares the 7-day window before shipping with the
   window 60 days after, and reports *observed movement, never proven causation*.

Competitors stop at step 1 or 2. The full loop is the retention moat — see [[Competitive Landscape]].

## Who it's for

D2C brands and the small agencies that manage them. Persona: a founder-operator with four
minutes, skeptical, action-hungry. Detail in [[ICP and Positioning]].

## What the user sees

A dashboard with these sections (each has its own note):

Overview · Prompts ([[Prompt Portfolio]] + [[Prompt Intelligence]]) · [[Mentions]] ·
[[Competitor Analysis]] · [[Sources and Citations]] · Site Health ([[GEO Audit]]) ·
Recommendations ([[Recommendation Engine]]) · Tasks ([[Tasks and Attribution]]) ·
Traffic ([[AI Insights and Traffic]]) · Workspace ([[Workspace Hub]])

Plus [[Onboarding]] before any of it, and [[Billing and Entitlements]] gating all of it.

## Engines tracked

**V1 = 4 engines with real APIs**: ChatGPT, Perplexity, Gemini, Claude.
Copilot was **dropped from V1** (no API, requires scraping — the biggest reliability and
cost risk) and returns in V1.5, alongside Grok, DeepSeek, Google AI Overviews and AI Mode.

> ⚠️ The UI and marketing copy still say "5 engines" in places, and a Copilot tile was added
> to the Integrations page. This is an open conflict — see [[Contradictions]].

## Design principles

- **Verdict first, number second, evidence on demand.** Every screen opens with a sentence
  that says what's true, not a wall of metrics.
- **Weakness surfaces itself.** The product volunteers the bad news.
- **Every number explains itself.** Publishing our own formulas is a trust differentiator —
  no competitor does it. See the "reason everything" pass in [[Change History]].
- **Calm density, eye-soothing.** Dark by default. See [[Design System]].

## Non-goals at V1

Content auto-generation and publishing, agentic auto-execution, multi-language, mobile-first,
public API. All logged in [[Deferred - V1.5 and V2]].

---
*Sources: `product-docs/PROJECT_MEMORY.md`, `product-docs/docs/DECISION_LOG.md` (FR-2, FR-11),
`docs/UI_Fixes.md`, feature READMEs. Curated 2026-08-05.*
