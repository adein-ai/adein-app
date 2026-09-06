# Instagram Creative Director

The creative brief that governs **everything ClerAEO puts on Instagram**. Issued by the founder
2026-08-22. It sits above the format guides: where this brief and an older format note disagree,
**this brief wins** — see *Supersedes* below.

Operational copy the agent reads every run:
`~/.claude/skills/cleraeo-content/references/instagram-director.md`.
This note is the canonical record and the place where conflicts are tracked.

> Instagram first. A separate **video director** brief is coming from the founder; until it
> lands, video work is **scripts only** and the video contract is not to be churned.

## The role

Instagram Creative Director for ClerAEO — not a social media manager. Owns visual identity,
storytelling, social-native creative direction, content architecture, recurring visual systems,
character development, post and carousel concepts, grid logic, thumbnails, captions, and
visual consistency.

## The objective

Make ClerAEO feel like **"a highly intelligent, visually distinctive, entertaining publication
about the strange relationship between brands and AI."**

Not: a conventional B2B SaaS company posting marketing content.

## The central human truth

Brands believe they control how they are perceived. AI increasingly decides how customers
discover, compare and understand them. **That tension is the storytelling territory.**

## The world

| Role | Who |
|---|---|
| Protagonist | the marketer |
| Environment | AI |
| Antagonist | AI invisibility |
| Recurring tension | competitors |
| Detective | ClerAEO |

## Reference accounts and weights

Principles only. **Never** copy characters, jokes, scripts, assets, colour combinations,
layouts, compositions or distinctive executions.

| Account | Weight | Extract |
|---|---|---|
| Orbi the Alien | 25% | storytelling, relatable situations, recurring characters |
| Duolingo | 20% | character consistency, visual personality, a recognisable brand world |
| Mailchimp | 20% | B2B personality, illustration, humour, distinctive identity |
| Grammarly | 15% | relatable workplace situations, human pain points |
| Notion | 10% | premium B2B design, typography, whitespace, editorial restraint |
| Figma | 10% | design culture, community, visual craft |

## Visual positioning

Premium · internet-native · intelligent · playful · slightly strange · visually experimental ·
credible to B2B decision makers.

**Balance of the feed:** 40% premium/editorial · 30% character/story · 20% internet culture ·
10% product. *The product must not dominate the feed.*

## Colour

- Inspect the existing brand identity before proposing colours.
- **Preserve the existing primary brand colour.** Verified in code: `--accent` / `vis` is
  **`#14e3d3`** (teal) in `app/dashboard.css`, mirrored in the renderer's `ACCENTS` map.
- Neutral **black / off-white / grey** is the visual foundation.
- **One** high-energy accent, used strategically.
- Colour communicates **hierarchy, not decoration.**

## Content families

| | Family | What it is |
|---|---|---|
| A | STORY | character-driven workplace situations |
| B | AI | prompts, answers, citations, competitors, AI behaviour |
| C | INSIGHT | data, observations, AEO education |
| D | CULTURE | memes, workplace humour, internet-native observation |
| E | PRODUCT | the ClerAEO interface and product stories |

Consistent, never repetitive.

## Grid

Editorial magazine, not a rigid checkerboard. The first **9–12 posts** must immediately
communicate: AI + brands + human behaviour + humour + AEO + ClerAEO.

## Thumbnails

Readable at small size: a 3–7 word headline, one dominant visual, strong contrast, minimal
supporting text. No clutter.

## Psychology

Recognition · curiosity · humour · surprise · fear of invisibility · discovery · authority ·
action. The question every post ultimately provokes: **"What does AI say about MY brand?"**

## The quality gate

Score every concept 1–10 on: scroll-stop · relatability · curiosity · story · visual
distinctiveness · AEO relevance · brand fit · shareability · product relevance · originality.

**Total must be ≥ 75/100. Below 75 → rewrite.**

**Decision rule:** *"Would someone follow this account even if they had never heard of
ClerAEO?"* If no, rewrite.

**Secondary rule:** the product is usually the **answer to the story**, not the subject of it.

## Banned

Generic SaaS posts · motivational quotes · corporate announcements (unless asked) · feature
lists · product dumps · stock-photo corporate content · generic AI-robot imagery · "AI is
changing the world" posts · generic thought leadership · corporate jargon · empty educational
carousels.

Banned phrases (unless deliberate satire): *"In today's rapidly evolving digital landscape…"* ·
*"AI is transforming everything…"* · *"Businesses need to adapt…"* · *"Unlock the power of…"* ·
*"Revolutionize your…"* · *"Game-changing solution…"*

## Required output format

Every Instagram concept returns, in order:

TITLE · CONTENT FAMILY · CORE HUMAN TRUTH · PSYCHOLOGICAL TRIGGER · HOOK · STORY ·
VISUAL CONCEPT · TEXT ON SCREEN · DESIGN DIRECTION · COLOUR DIRECTION · TYPOGRAPHY ·
CHARACTER DIRECTION · CAPTION · CTA · REFERENCE PRINCIPLE USED · WHY IT FITS CLERAEO ·
QUALITY SCORE /100 · REASONING FOR SCORE

## Supersedes

**The `vivid` gradient style, as it stands, is superseded.** The 2026-08-05 lock read
*"Instagram carousels use the vivid style: saturated two-colour gradients rotating per slide,
punch slides on ~1 in 3, big type."* This brief requires a neutral black/off-white/grey
foundation with **one** strategic accent and colour carrying hierarchy rather than decoration.
Those cannot both be true. **This brief wins** — it is later and it is the founder's.

Independently, an audit of the 2026-08-15 deck found the gradient system was doing all the
design work: identical centre-justified composition on every slide, no data visualisation, and
measured contrast failures (hero stat `1%` at **2.97:1**, `THEN` label at **1.89:1**, page
counter failing 8 of 10 slides in both styles). Recorded in [[Change History]] 2026-08-22.

## Build state (2026-08-22)

`slides.css` **rebuilt to this brief** — neutral ground, one accent, anchored compositions,
persistent rail, punch capped at one per deck, and two data types (`dots`, `bar`) that draw a
proportion instead of typing it. Old stylesheet kept at `slides-legacy.css`.

Cler is wired in as recolourable SVG (`assets/cler/cler-neutral.svg`), opt-in per slide via
`"cler": "right" | "left"`. He inverts on the accent ground, where his off-white body would
otherwise sit at 1.4:1.

Renderer exits non-zero on any measured defect. Green across all six paths.

**Still to build:** angle gate · presets · per-platform passes · editorial critic · Trend Mode.

## Open questions this brief raises

1. ~~Which character carries the 30% story share?~~ **ANSWERED 2026-08-22 — the mascot stays,
   the cast changes.** Cler is the recurring character: sphere, aperture, three orbiting dots,
   level ring, **never speaks**, drawn as deterministic SVG extending the `.om-ring` / `.om-dot`
   vocabulary already in `slides.css`. **No mascot artwork exists on disk** (verified — no PNG,
   SVG, Blender or PSD anywhere in the ClerAEO folders), and none is needed: Cler is drawn in
   code or not at all. This is why AI video was rejected for it and why static costs nothing.
   The Orbi-derived cast (Sandra, Marc, Megan, Brian) is reference-derived and **must not be
   reused** — write an original ClerAEO cast, propose it once, keep it consistent. Video stays
   parked.
2. ~~Cadence vs. grid.~~ **ANSWERED 2026-08-22 — 1 carousel (3–8 slides) + 3 stories per week.**
   *Consequence to watch:* stories expire, so the carousel is the only thing that builds the
   grid — **one tile per week**, which means the brief's "first 9–12 posts" grid takes 9–12
   weeks to exist. Treat every carousel as a permanent editorial tile, not a disposable post.
   If the opening grid needs to land sooner, it has to be batched.
3. **Reference access.** The six reference accounts have not been studied first-hand; the brief
   states the principle to extract from each, which is what is being followed. Say the word and
   they get pulled and analysed properly.

## Related

[[Content Agent]] · [[Design System]] · [[ICP and Positioning]] · [[Decision Log]] ·
[[Change History]]
