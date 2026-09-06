# Orbital Abstraction Visual System

The visual system behind every ClerAEO carousel, story and social image. Built 2026-08-23,
finalised 2026-08-24. It sits **under** [[Instagram Creative Director]], which is the founder
brief and still wins on creative direction; this note owns format, construction and the render
path.

Operational copy the agent reads every run: `~/.claude/skills/cleraeo-carousel/`.
Invoked with `/cleraeo-carousel`. Live canvas:
https://claude.ai/code/artifact/a460ca34-1126-4df5-a639-ea5b7da66e27

## What it replaces

The earlier `cleraeo-carousel` skill (a thin router) and a third-party `instagram-carousel`
skill were both **deleted** on 2026-08-23 at founder instruction. The generic one imposed
420x525px slides and Poppins, which silently overrode the ClerAEO system.

## The problem it solves

Direction 3a as originally written produced visually identical posts. Its section 6 mapped nine
meanings onto **one** construction (a concentric ring series), so the only thing varying between
frames was where the bullseye sat. At thumbnail size those frames read as one image.

The fix was not more reference designs. Feeding more examples makes output converge, not
diverge. The fix was a **library of construction grammars**, selected by what each frame means.

## The 16 families

Each is pinned to a meaning the others cannot express. A family that cannot name its own meaning
does not belong (this is why Eclipse was cut).

| | Family | Says |
|---|---|---|
| A | Concentric series | Time, repetition, successive runs |
| C | Ring chain | Sequence, one step after another |
| D | Coverage matrix | Which engines cite you, on which prompts |
| F | Horizon curves | Scale beyond the frame |
| G | Radial spokes | A field read from one origin |
| H | Rank ladder | Ordered position |
| J | Fan | Branching. One question, many answers |
| L | Aperture | Narrowing: many in, few out |
| M | Overlap lens | Intersection: what two sources agree on |
| N | Drift trace | Before and after, a measured change |
| O | Interference | Disagreement: two readings of one thing |
| P | Stat panel | One measured fact, given a surface |
| Q | Ledger rows | A breakdown, named line by line |
| R | Quote card | A voice from outside, verbatim and attributed |
| S | Comparison card | Two states, measured the same way |
| T | Timeline card | Ordered stops on a path |

A to O are **figure families**: the figure fills the frame, type sits in one corner.
P to T are **container families**: content sits on a lifted panel with the orbit geometry
running behind and cropped by the panel edge. That cropping is what keeps a card ClerAEO rather
than generic.

**Cut, so they are not reinvented:** Eclipse (no meaning of its own), Arc sweeps (covered by L
and D), Scatter band and Proportion dial (rejected on look by the founder).

Variety maths: 16 families times 5 anchors times 4 structure layers is roughly 320 visibly
distinct compositions. The combination count is a bad proxy; only axes that change the
**silhouette** count, which means families and structure layers, not parameter ranges.

## Themes

Both ship. Light uses the real `.site-light` tokens from the design system, not invented values.

| | Dark (default) | Light |
|---|---|---|
| Ground | `#06080A` | `#E9ECEC` |
| Panel | `#0E1216` | `#EEF1F1` |
| Ink | `#F2F0ED` | `#0F1115` |
| Body | `#C9C5BF` | `#4A5056` |
| Muted | `#8F8B85` | `#5B6167` |
| Accent | mint `#A9DED6` | teal `#138A7E` |
| Line work | mint tinted | ink tinted |

Mint on `#E9ECEC` measures far below AA, so on light every accent collapses to teal and the line
work goes ink tinted. Teal, signal and the button fill are brand constants and never re-theme.
The founder names the theme when handing over an insight; the agent never picks silently.

## Rules that came from measurement

Each of these was found by rendering and looking, not by reasoning.

**The mass rule.** Every frame carries a filled disc of 88px or more, a stroke of 8px or more,
20 or more repeated elements, or a filled panel. Found by rendering a contact sheet at 160px,
roughly feed size: the original hairline figures at .10 to .26 opacity on near black were
**invisible**, meaning the device that defined the whole direction did not exist at the size
where the scroll decision is made. Enforced in `build.py`, which fails and names the family.

**Reserved bands.** No filled disc or node may touch the type block, the footer, or the cover
lockup. Enforced in `deck9.py`. It caught **five real collisions** on the first real deck,
including a teal disc sitting on the footer and signal nodes landing on two headlines.

**Write the meaning first.** One sentence naming what the figure asserts, before it is drawn.
Honest limit: naming a meaning is not the same as a viewer reading it. Nobody seeing concentric
rings thinks "successive runs of a prompt set." Where the figure must genuinely carry
information rather than atmosphere, use a container family or a countable construction.

**Check at 160px, always.** A contact sheet is emitted on every build.

**The angle convention.** `arc()` takes CONIC degrees (0 = 12 o'clock, clockwise), `node_on()`
takes MATH degrees (0 = right). `conic = math + 90`. Mixing them draws the figure 90 degrees
away, usually off canvas, with **no error**. This has already caused one bug, in three families
at once.

## Channel scope

| Channel | Output | Built |
|---|---|---|
| Instagram carousel | 7 to 9 slides, 1080x1350 | yes |
| Instagram stories | 2 to 3, 1080x1920, one a question | yes |
| LinkedIn document | 1080x1350, type ramp raised | yes |
| X | text only, 3 posts. No canvas | founder decision |
| Reddit | text only | founder decision |
| Video | paused, founder-owned | no |

LinkedIn renders documents smaller in feed than Instagram, so its type ramp goes **up**, not
down. Stories enforce Instagram's top and bottom 250px safe zones plus a block-height estimate,
because checking only where a text block starts misses overflow into the footer.

## The ledger

Novelty is guaranteed by state, not by chance. Every shipped frame is logged in
`ClerAEO/content/content-log.md` under `## Carousel combinations`:
`date | slug | frame | family | anchor | theme | verdict`.

Never repeat a (family + anchor) pair in consecutive posts, never repeat an exact triple. On
rejection, log the reason in one or two words. Those reasons are the training signal: after a
dozen they encode taste better than any brief could.

## Founder rulings settled here

- **No em dashes.** Anywhere, in any channel, including agent replies. This **reverses** the
  original Direction 3a spec, which said "em dashes, not spaced hyphens." Em dashes are among
  the strongest visible AI tells.
- **Type stays cornered.** Settles the conflict with [[Content Agent]] section 12, which says
  content sits in the vertical centre. Section 12 is read as forbidding a dead middle, which the
  figure or card already fills, not as requiring centred type.
- **Quote cards use Inter 600**, not Instrument Serif italic.
- **X and Reddit are text only.** No visual canvas for either.
- **A family must name a meaning nothing else can express**, or it is cut. This test came from
  the founder rejecting Eclipse on exactly that ground.

## Open conflict, not resolved: how many engines we may name

The content system and the product disagree, and carousels are currently on the wrong side.

- [[Product Overview]] and decision **FR-2**: **V1 monitors 4 engines** with real APIs, ChatGPT,
  Perplexity, Gemini, Claude. **Copilot was dropped from V1** (no API, needs scraping).
- [[Marketing Site]] and the free readiness scan: **seven engines**, adding Google AI Overviews,
  Google AI Mode and Copilot.
- [[Content Agent]] and the carousel spec: **"seven named engines"**, always.

The dry-run deck at `content/drafts/ai-answers-are-not-rankings/` uses the seven twice in a way
that reads as **measured monitoring**, not static readiness: slide 5 is a seven-row ledger with
cited and not-cited markers, and slide 8 says "seven named engines, on your prompt set, run
again and again." In V1 that is a capability we do not have, which trips [[Content Agent]]
section 37, never invent capabilities.

**Needs a founder ruling.** The likely resolution is that "seven" is correct for the free scan
and for category education, while anything describing repeated measurement must say four until
V1.5. Until it is ruled, treat a seven-engine measurement claim in a carousel as a blocker.
This is the same class of error as the Copilot tile flagged in [[Workspace Hub]].

## Where things live

- Skill: `~/.claude/skills/cleraeo-carousel/` (SKILL.md, references, assets)
- Working spec: `references/direction-3a.md`. The original is kept beside it for provenance;
  where they disagree the working spec wins, because five of the original's statements had
  already drifted from the frames it described.
- Generators: `assets/build.py` (all families, both themes), `assets/deck9.py` (the 9-slide
  carousel, copy this for a real run), `assets/stories.py` (1080x1920)
- Output: `assets/build/`, disposable, never edited by hand
- First deck: `ClerAEO/content/drafts/ai-answers-are-not-rankings/`, dark and light plus stories

Status of that deck: **DRY RUN, nothing published**, per [[Content Agent]] section 42.
