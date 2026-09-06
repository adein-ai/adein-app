# Content Agent

The founder-operated social content system. Turns **one insight into a full week** of
ClerAEO content — tweets, LinkedIn posts, a rendered Instagram carousel, stories, a Reddit
post, a teaser video and a video script. Built 2026-07-27 → 2026-08-15.

> **Not a product feature.** This is internal GTM tooling that runs on the founder's Mac.
> It is unrelated to Cler Agent (the in-product feature marked *Soon* in the dashboard nav).

## Where it lives

> **Rebuilt 2026-08-23.** This is now an **eight-skill stack** under a master brain, not a
> single skill. `cleraeo-content-os` holds strategy, story, scoring and the approval gate;
> `cleraeo-content` was demoted to production tooling (renderer, auditor, memory). The old
> `references/` tree was deleted in the rebuild — the weekly deliverable contract it held now
> lives in **`cleraeo-content-os` §34**.

| | |
|---|---|
| Brain | `~/.claude/skills/cleraeo-content-os/` — the master, authority over all the rest |
| Execution | `cleraeo-carousel` · `cleraeo-linkedin` · `cleraeo-x` · `cleraeo-reddit` · `cleraeo-video` |
| Reference | `cleraeo-brand` |
| Production tooling | `~/.claude/skills/cleraeo-content/` — renderer, auditor, memory only |
| Workspace | `/Users/tejsuniverse/Claude Code/ClerAEO/content/` |
| Launcher | `/Applications/ClerAEO Content.app` |
| Orbi reference reels | `<workspace>/reference/orbi/` (3 mp4s, frame-analysed) |

**Launch:** click the app → dialog asks for the insight (or press *Ideas*) → opens Terminal
in the workspace with the skill running. Also `/cleraeo-content <insight>` from any Claude
Code session, or `assets/launch.sh`.

**Runs locally only.** The renderers drive the installed Chrome and ffmpeg, and the font was
extracted from this repo's `.next` build cache. No server, no cron, nothing runs when the
founder is away. Cloud was considered and rejected — a sandbox has none of those deps.

## The weekly contract

**`cleraeo-content-os` §34 is authoritative** (the old `references/weekly.md` was deleted in the 2026-08-23 rebuild and the contract was restored there). One run = one week, from **1–2 insights**:

| # | Asset | Count |
|---|---|---|
| 1 | Tweets | 3 — the claim · the specific · the question/contrarian |
| 2 | Reddit post | 1 (+ 2–3 comment *angles*; founder writes the comments) |
| 3 | LinkedIn short | 1 — 60–90 words, built from Tweet A |
| 4 | LinkedIn medium + carousel | 1 — 120–180 words |
| 5 | Instagram carousel | 1 — 8–10 slides, `vivid` |
| 6 | Instagram stories | 2–3 — at least one a question |
| 7 | Teaser | 1 — 3-card spec, **no MP4** (video paused 2026-08-22) |
| 8 | Video script | 1 - Saturday full video, 30-90s (default 45-60s), script only. [[Video Series]] |
| 9 | Blog draft | 0–1, only if reference-worthy |

Posting: LinkedIn Tue/Thu (≥24h apart), Facebook auto-mirrors Instagram, YouTube Shorts gets
both videos reposted verbatim.

## Renderers

Both are dependency-free — no npm install.

**Two QA gates, both exit 2.** Added/hardened 2026-08-23.

*Schema gate* (`build-carousel.mjs`, runs before Chrome starts) — validates every slide against
a closed schema: missing or blank required field, unknown field name, unknown slide type.
Nothing renders on failure. **This closed a real hole:** a misspelled field used to render as an
empty string, pass every measured check and exit 0 — a blank slide shipping on a clean run.
Found by rendering a cover with `title`/`sub` instead of `headline`/`kicker`.

*Measured gate* (`assets/audit.mjs`) — measures the **rendered** slide: clipped text, a 22px
font floor, WCAG contrast against the true background (gradients and gradient-filled text
included), copy overlapping Cler, and an **empty content element** — the backstop for a blank
slide arriving by any route the schema gate cannot see. The auditor can only measure text that
exists, which is exactly why the schema gate has to run first.

**`assets/build-carousel.mjs`** — `slides.json` → PNGs + PDF. Drives headless Chrome over the
**DevTools Protocol**, not the CLI. ~4–9s for a 10-slide deck at 2160×2700 (retina 2× of
1080×1350). Flags: `--only N`, `--style vivid|editorial`, `--theme light`, `--format story`,
`--scale 1`.

**`assets/build-teaser.mjs`** — **removed from disk.** Video generation is paused
(2026-08-22) and the teaser renderer went with the rebuild. Teasers ship as card specs, not
MP4s. Restore it from git history if video resumes.

**`assets/make-icon.mjs`** — regenerates the launcher icon.
**`assets/extract-font.mjs`** — re-pulls Sofia Sans from the `.next` font cache if it moves.

### Gotchas paid for in debugging — do not rediscover

1. **Chrome 132+ never exits after `--screenshot`.** It writes the file and hangs forever.
   This is why the renderer uses CDP. Do not "simplify" it back to the CLI.
2. **Each Chrome launch needs its own `--user-data-dir`.** Sharing one makes the second
   instance attach to the first and hang.
3. **Undrained stdio pipes keep Node alive ~45s after the work is done.** `stdio: 'ignore'`
   plus an explicit `process.exit(0)`. This took a render from 47s to 2.3s.
4. **Never add a grain/noise layer to `slides.css`.** A full-bleed tiled layer at 2160×2700
   stalls Chrome's rasterizer and `Page.captureScreenshot` never returns. Both an
   `feTurbulence` SVG and a pre-baked raster tile hit it. There is a comment in the CSS.
5. **`zoompan` must use `d=1`** when the input comes from `-loop 1`, or it multiplies frames.
   And pin `-framerate` before `-loop`, or stills default to 25fps and every xfade offset
   lands wrong.

## Design system

Two styles from the **same** `slides.json`. Tokens copied verbatim from
`app/dashboard.css` — see [[Design System]].

| Style | For | Look |
|---|---|---|
| `editorial` *(default)* | **LinkedIn** document posts | Restrained. Flat dark ground, one accent, generous space. |
| `vivid` | **Instagram** + Facebook mirror | Saturated two-colour gradients rotating per slide, pill eyebrows, gradient numerals, much larger type. |

**`"punch": true`** renders a slide as a full saturated gradient with dark text. Cover and CTA
get it automatically; set it on ~1 in 3 body slides so the swipe alternates colour and dark.
A deck with no punch slides reads flat — that was the founder's main design rejection.

Fonts: **Sofia Sans** variable woff2, latin subset, extracted from `.next/dev/static/media/`.

## The video series format

> **SUPERSEDED 2026-08-25.** The founder replaced this with a full video plan: a **30-90s story
> world** (default 45-60s) with speaking characters, shot lists and camera direction, plus a
> 7-15s Wednesday teaser. Cast, workflow, scoring and quality gate are all specified.
> **Read [[Video Series]]**; the full plan is `~/.claude/skills/cleraeo-video/SKILL.md`.
> The chat-thread description below is kept for history only and must not be built to.

<details><summary>Retired: the animated chat-thread format (2026-08-22 to 2026-08-25)</summary>

**Reverse-engineered frame-by-frame from three @orbi_the_alien reels.** The format is an
**animated fake group chat** (Slack/Teams style) — not live action, not 3D scenes, no voice
acting. Full spec in `references/formats/video-series.md`.

Anatomy: persistent bold title card across the top for the whole video · named cast with role
labels (`Sandra – Scrum Master`, `Brian – BCG`) · **2–6 word message bubbles** with one thought
split across several · system messages as comedy beats (`added HR Henry to the chat`,
`added 102 people to the chat`) · ALL CAPS for shouting · 2–3 rich-media inserts · merch end
card. Length **90–180s**.

Engine: **the mascot is the only sane person, and it loses.** It states the obvious flaw
plainly and correctly; everyone answers with process; it escalates to someone senior; the
mascot becomes the problem; nothing changes. The fix proposed is always the original situation
renamed with new jargon.

Orbi names and mocks KPMG and BCG directly. **We deliberately do not copy that** — AI engines
may be named factually, but never mock a named company.

Scripts only. The founder animates.

</details>

## Memory — how it learns

Three files in the workspace, read before every run:

| File | Written by | Purpose |
|---|---|---|
| `content-log.md` | agent | Angles + hook patterns used. Refuses to reuse from the last ~10. |
| `preferences.md` | agent, on rejection | Learned rules. **Binding — overrides the format guides.** |
| `results.md` | **founder** | Real engagement numbers. The only honest measure. |

Plus `references/open-decisions.md` — live forks the agent must ask about rather than guess.

Hook patterns, rotated to avoid fatigue: `reversal` · `hard-number` · `named-cost` ·
`decision` · `quiet-observation` · `category-critique` · `two-things`.

## Locked decisions

- **Voice: ClerAEO brand account.** Founder-led conversion planned but not triggered;
  `references/persona/founder.md` is a stub with two `[NEEDS INPUT]` sections.
- **Carousels ship as rendered PNGs**, never loose slide copy.
- ~~**Instagram gets `vivid`, LinkedIn gets `editorial`.**~~ **SUPERSEDED 2026-08-22** by
  [[Instagram Creative Director]] — neutral foundation, one strategic accent, colour as
  hierarchy. LinkedIn keeps `editorial`. `slides.css` not yet rebuilt.
- **Weekly video = 1 teaser spec + 1 chat-thread script (90–180s). Nothing renders** —
  video generation paused 2026-08-22 pending a founder video-director brief.
- **Reddit weekly deliverable is a post**, not comments.
- **Facebook is auto-mirrored from Instagram.** Never written for separately.
- **Cler mascot production is PARKED** (2026-08-04) and fully decoupled — the chat-thread
  format needs no character asset. See [[Cler Mascot]] if that note is later created.
- **Nothing is ever auto-published.** Output is files; the founder posts.

## Guardrails

Hard rules in `references/brand.md`, enforced by a self-check gate before output is shown:
no claimed customers/results/logos (pre-launch, none exist) · no invented metric numbers ·
no ranking promises · no named-competitor attacks · no unbuilt features promoted as shipped ·
wordmark is **ClerAEO**.

Market stats are allowed **with attribution**, never restated as ClerAEO findings.

## Status

**Verified by running:** carousels both styles, stories at 1080×1920, teaser MP4, and one full
weekly bundle (`drafts/1000-searches-360-clicks/`, 2026-08-15).

**Never run:** `/cleraeo-content ideas`, a complete blog draft, the launcher's GUI dialog path
(the shell underneath it is tested), and the chat-thread script has been written once but never
produced through a full run.

## Rejected: the "Content Copilot" rebuild spec

A ChatGPT-authored spec (2026-08-15) proposed rebuilding this as a personal web app with
SQLite, an orchestrator, provider interfaces, four visual systems and local ComfyUI.
**Rejected** — it was written as if starting from zero and would replace working, verified
tooling.

Four ideas from it are **worth adopting**. All four are in build as of 2026-08-22:
1. **Generate 5 angles, score them, founder approves one before any asset is written.**
   Biggest quality lever — currently a wrong angle wastes all nine assets.
2. **Separate generation pass per platform** instead of one bundle pass.
3. **Presets** — founder thought leadership / educational / contrarian / trend response.
4. **Manual Trend Mode** — paste a trending post, find an original brand-relevant angle.

Explicitly rejected: SQLite (markdown is human-editable and git-diffable; volume is dozens of
records, not thousands) · a web UI (the launcher exists) · provider interfaces (premature
abstraction with one implementation) · ComfyUI (GPU dependency, inconsistent output) ·
**four visual systems** (rotating unrelated aesthetics destroys grid identity — Orbi has
exactly one look, and variation belongs *within* one system via punch and accent rotation).

## Related

[[Instagram Creative Director]] · [[Design System]] · [[ICP and Positioning]] ·
[[Marketing LP React Site]] · [[Decision Log]]
