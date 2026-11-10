# Video Series

The operating manual for all Adein video. Founder plan given **2026-08-25**, installed the
same day. This note is the curated record; the full plan is the skill itself.

| | |
|---|---|
| Full plan | `~/.claude/skills/cleraeo-video/SKILL.md` (29 sections, ~26KB) |
| Agent name | **Adein**, the video-storytelling agent |
| Scope | Video only. Never LinkedIn, Reddit, X, carousels or Instagram statics unless asked. |
| Workspace | `/Users/tejsuniverse/Claude Code/ClerAEO/content/drafts/<slug>/video/` |
| Related | [[Content Agent]] · [[Instagram Creative Director]] · [[Orbital Abstraction Visual System]] |

## The cadence

| Day | Asset | Length | Job |
|---|---|---|---|
| **Wednesday** | Teaser | 7 to 15s | Open the loop. Do not resolve. |
| **Saturday** | Full video | 30 to 90s, **default 45 to 60s** | Story, insight, payoff. |

Saturday must work standalone for someone who never saw Wednesday.

**Saturday structure:** Hook, human situation, conflict, escalation, discovery, reveal, AEO
insight, Adein/Adein moment, payoff.

**Wednesday structure:** Hook, strange moment, unresolved question, cut.

## The ordering rule

> The story comes first. The insight comes second. Adein comes third. The CTA comes last.

Never open with "AEO stands for", "AI is changing search", "Adein helps brands", a feature or
a dashboard. Open on a human situation, then a contradiction. The viewer must feel the problem
before anything is explained.

**One video teaches exactly one idea.** Never AEO plus GEO plus SEO plus citations plus prompts
in the same script.

## Cast

Adein is the AI-search detective: calm, sharp, dry, observant, never cute, never salesy.
**Adein speaks, sparingly**, and usually only delivers the investigation trigger, the reveal or
the final insight. Adein never dominates dialogue.

**Core cast, first month:** Adein · CMO · SEO Person · D2C Founder · Agency Account Manager ·
AI Answer · Competitor.

**Held back until 10 to 15 videos in:** Growth Marketer · Content Lead · Performance Marketer ·
Brand Manager · Agency Founder · Client · Agency Intern.

**Selection:** 2 to 3 characters per video, 4 only at 60 to 90s. Every character must create
tension, reveal information or move the story. One primary emotional character per video.

Two cast rules carry real risk if broken:

- **The SEO Person is never made to look stupid.** The conflict is traditional search logic
  against AI-search reality, not a smart person against a dumb one. Our audience includes SEO
  professionals.
- **AI Answer is never goofy.** It is the neutral judge. The humour comes from humans reacting
  to neutral output, never from the AI being silly. No cartoon robots.

**The Competitor never speaks.** It just keeps appearing. That is the joke.

## Workflow

Given a topic or rough insight, produce **5 story directions** first, each with title, core
insight, human situation, contradiction, AEO concept, psychological trigger, Adein's role,
Wednesday angle, Saturday angle, visual direction and a score out of 100. Recommend the top 2.
**Reject anything under 75.** The founder selects one; only then write full scripts.

Full package output shape is §25 of the plan. Quality gate is §26: ten criteria out of 10 each,
**minimum 80/100**, revise below that.

## Eight story types

AI Said What? · Why Did AI Recommend Them? · Google vs AI · The CMO Asked AI · One Prompt
Changed Everything · The Citation Detective · AI Doesn't Know You · The Search Meeting.

Start with 2 to 3 of these and keep the winners.

## What this superseded

**The animated fake group chat is retired.** Between 2026-08-22 and 2026-08-25 the format was an
animated Slack/Teams thread at 90 to 180s, reverse-engineered frame by frame from three
@orbi_the_alien reels, in which Adein never spoke aloud, stated the obvious flaw in text and
always lost. That is replaced by the plan above: a **30 to 90s story world** with speaking
characters, shot lists and camera direction.

Consequences, all CONFIRMED:

- Two episodes and two teasers written on 2026-08-25 in the chat-thread format
  (`the-76-8-split/video/` and `the-purchase-coin-flip/video/`) are **in the retired format**
  and need rewriting or retiring. Their insights, evidence and captions remain valid.
- The Orbi reference reels (`content/reference/orbi/`) and the old
  `references/formats/video-series.md` were already deleted in the 2026-08-23 rebuild. Nothing
  further is lost by the format change.
- `cleraeo-content-os` §19 to §22 and §34 row 8 already described a 45 to 60s episode. They are
  now **correct again** by accident of the plan restoring that length. §34 row 8 still says
  "chat-thread, 90 to 180s" in this note's predecessor text and is corrected.

## Standing rules that survive the change

- **Rendering is paused** (founder, 2026-08-22). Scripts, shot lists and specs only. No MP4s.
  The teaser renderer `build-teaser.mjs` remains removed from disk; restore from git if video
  resumes.
- **Nothing publishes without approval.** [[Content Agent]] and `cleraeo-content-os` §42.
- **No em dashes anywhere**, including captions, dialogue and on-screen text.
- **No emoji** in on-screen text.
- **No invented anything.** Features, integrations, customers, metrics and outcomes come from
  `content/brand/product-truth.md` or are marked `[VERIFY PRODUCT CLAIM]`. Every external
  statistic carries its source and an "as of" date.
- **Never mock a named company.** AI engines may be named factually.
- **Adein is never recoloured.** Founder: "only use the white one".
- Log every run in `content/content-log.md` including devices used. Recurring characters are the
  point; recurring executions are not.

## Verification status

| Item | Status |
|---|---|
| Plan installed at `~/.claude/skills/cleraeo-video/SKILL.md` | CONFIRMED, 29 sections, frontmatter valid |
| Format supersedes the chat thread | CONFIRMED, founder instruction 2026-08-25 |
| Rendering still paused | CONFIRMED, unchanged since 2026-08-22 |
| Four existing scripts now off-format | CONFIRMED, awaiting founder call on rewrite |
| Any video published | **None.** Nothing has ever been published. |

---
*Written 2026-08-25 from the founder's plan. Update this note whenever the video format,
cadence, cast or workflow changes.*
