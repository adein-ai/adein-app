# Session History

Reconstructed from **32 Claude Code session transcripts** (~228MB) spanning 2026-05-16 →
2026-08-05. This is the *why* behind decisions that no document records. Transcripts live in
`~/.claude/projects/*/` — see [[Source Register]].

⚠️ Transcripts contain pasted credentials — see [[Risks]] before sharing or backing them up.

---

## Phase 1 — Before ClerAEO (May–June 2026)

Agent experiments that shaped how the founder works: a Reddit monitoring agent (RSS fallback
after Reddit API access failed), a LinkedIn/Google AEO-job crawler, a JARVIS-style voice
finance agent, and lead-generation sweeps for another product (onlinesurvey.ai).

**Why it matters:** the working pattern established here — spin up agents, demand real output,
push back hard on fluff — is the pattern the whole ClerAEO build ran on.

## Phase 2 — Product definition (2026-06-24 → 07-08)

Started from an existing AEO dashboard: *"we want to build a recommendation engine on top."*

Key moments:

- **Competitor research first, not features.** Profound, Otterly, Semrush, Goodie were studied
  including Reddit complaints about their recommendation engines.
- **"Is this coming from the customer's mouth, or is it your recommendation?"** — the founder
  repeatedly forced the distinction between validated and inferred. It became a documented rule.
- **Cost reality check:** *"the LLM cost is going too much… max I can charge $49"* → forced the
  redesign of sampling economics. → [[Cost Economics]]
- **Prompt intelligence was the founder's insight**, not the assistant's: clients don't know
  what prompts their customers use, so recommending prompts is the product.
- **Scope discipline:** briefs are a short paragraph, 7 per week — not full content.
- **2026-07-08:** the 3-agent adversarial final review produced the FR-1…FR-13 corrections.
  → [[Decision Log]]

## Phase 3 — Competitive deep-dives (2026-07-13 → 07-25)

Hands-on analysis of Peec, Otterly, Menttion and Searchable using browser takeover, screenshot
sweeps and multi-agent lens analysis (cost / UX / packaging / data). Founder framing: *"I don't
want to copy — I want to take reference."*

The Menttion discovery — a former teammate shipping a copy of the concept — landed here.
Founder's response, recorded because it set strategy: *"backstabbing is common in the startup
world; I'd rather focus on my product, because at the end everything falls on execution."*
→ [[Competitive Landscape]]

## Phase 4 — The build (2026-07-16 → 07-23)

Ten chunks in eight days, one per session, each following the same shape: deep-dive doc →
build → fixtures → adversarial review → README → costing entry → screenshot.

Founder-set process rules that still apply:

- A costing file must be updated for **every** feature → [[Cost Economics]]
- Every plan gets saved as a PDF in `docs/Feature Plans/`
- *"The best means we should not be adding more features, but making it more simple."*
- Migrations were deliberately batched to an "apply-at-the-end" pass — which is why every
  README says migrations are pending. They were all applied on 2026-07-19.
  → [[Contradictions]]

## Phase 5 — Design system and section rebuild (2026-07-26 → 08-03)

Design authority delegated wholesale (*"act like an expert designer"*), with scheduled overnight
runs driven by build briefs. Every section rebuilt to the 8b language with two adversarial
agents and a round-2 re-verify — the practice now written down as the
[[Verification Standard]].

The **"reason everything"** principle emerged here from competitive research: our formula is
top-of-market but the *explanation layer* was the gap. Publishing our own weights openly became
a deliberate trust differentiator. → [[Visibility Score]]

## Phase 6 — Website and go-to-market (2026-07-27 → 08-05)

cleraeoai.com content and SEO, positioned to rank for AEO-tool queries *and* be citable by the
LLMs themselves. In parallel: the ClerAEO content agent skill (LinkedIn/tweets/carousels/video),
a mascot concept ("Cler", inspired by orbi_the_alien) for B2B engagement, and outreach work.
→ [[Marketing Site]]

## Phase 7 — Knowledge system (2026-08-04 → 08-05)

Assessment of a maintenance-machine plan, then this vault. Decisions taken: knowledge lives
**in the repo** (single source of truth, versioned with code), Obsidian is an optional reader,
the command centre is a **dashboard, not a control panel**, and audits run alternate-day once
proven manually.

---

## Recurring founder patterns (useful to know when working with him)

- Wants the **decision**, not the option list — but will overturn it with a reason.
- Pushes for speed, then insists on stress-testing before shipping.
- Repeatedly asks *"are you sure?"* — and it usually surfaces something real.
- Hates fabricated or fancy output; wants plain, correct, simple.
- Cares about cost per feature and about visual polish in equal measure.

---
*Reconstructed 2026-08-05 from 32 transcripts. Message-level detail stays in the transcripts;
this is the curated layer.*

## Phase 6 — Content Agent (2026-07-27 → 08-15)

Built the founder's social content system. Full spec in [[Content Agent]].

**Why it happened:** content was ad-hoc, and a 3-month calendar built earlier
(`~/Cleraeo AI/content-dashboard.html`) had gone unused. The ask: one input — an insight —
and get every platform's assets back.

Key moments:

- **Skill, not subagent.** Chosen so the founder stays in the conversation and can say "slide 4
  is weak" mid-flight. A subagent fires once and returns something unsteerable.
- **Frontier model over a local one.** The founder asked whether a local model could be trained
  on insights. Answer: running a model locally is easy, but inference never updates weights, and
  fine-tuning needs hundreds of examples that don't exist yet. Learning was made explicit and
  file-based instead — `content-log.md`, `preferences.md`, `results.md`.
- **"This carousel looks more for LinkedIn not for Instagram."** The first design was austere
  and monochrome. Led to the two-style split — `editorial` for LinkedIn, `vivid` for Instagram —
  and the `punch` slide mechanic.
- **The Orbi teardown.** The founder supplied three @orbi_the_alien reels after Instagram's
  login wall blocked analysis. Frame-by-frame extraction revealed the format was an **animated
  fake group chat**, not the live-action office sketch that had been assumed and written up.
  The format guide was rewritten from evidence.
- **Cler mascot decoupled and parked.** Production research concluded Blender over AI video
  (a rigid sphere with three orbiting dots is exactly what AI video cannot hold), then the
  chat-thread discovery removed the dependency entirely.
- **A ChatGPT-authored rebuild spec was rejected** — SQLite, a web UI, provider interfaces and
  four visual systems, written as if starting from zero. Four ideas from it were kept; see
  [[Content Agent]].

**Still open:** angle-approval step before generation, presets, Trend Mode. And the site still
has no blog — the only surface on the plan that AI engines can actually cite.
