# Prompt 2 — ClayHog UI/UX & design teardown

Run this **after** the functional teardown. Different job: that pass captured data, API and
commercial mechanics. This one captures **how the product looks, reads and feels**.

Paste everything below the line into the Claude browser session with ClayHog open.

---

This is a **design and UX teardown** of ClayHog (`app.clayhog.com`), a competitor to my product
ClerAEO. A previous pass already captured the data model, API surface, credit mechanics and
feature list — **do not repeat any of that.** Your only job here is the interface.

Start at `https://app.clayhog.com/brand/1/dashboard` (brand: Pilgrim, an Indian D2C beauty
brand). Read-only. Do not create, delete, publish, invite, or change billing.

## Screenshots are failing on my setup — work around it

Do capture screenshots where you can, but **assume they may not survive.** Every visual finding
must ALSO be written as text, precise enough that I could rebuild the screen from your
description alone. Lean on these instead of eyes:

- `read_page` for structure, hierarchy and every string of visible copy.
- **JavaScript for the design tokens.** This is the highest-value move in the whole task. Run
  things like:
  - `getComputedStyle(document.documentElement)` and dump all custom properties (`--*`) — this
    usually hands you their entire palette and spacing scale in one shot.
  - Computed `background-color`, `color`, `font-family`, `font-size`, `line-height`,
    `font-weight`, `border-radius`, `box-shadow`, `padding`, `gap` on: page background, sidebar,
    a metric card, a table row, a primary button, a heading, body text, a muted/secondary label.
  - `document.documentElement.className` and any `data-theme` attribute.
  - Viewport width, sidebar width, main content max-width, card grid column count.
- Report **actual values** — `#0B0F14`, `14px/1.5`, `8px`, `1px solid rgba(...)`. Not "dark
  grey", not "rounded". Numbers or it didn't happen.

## What I'm testing them against

ClerAEO's design principles. Judge ClayHog on each one — they are the reason this pass exists:

1. **"Verdict first, number second, evidence on demand."** Does each screen open with a
   *sentence that says what's true*, or with a wall of metrics? This is the single most
   important question in this document. Quote the first thing the eye lands on, per screen.
2. **"Weakness surfaces itself."** Does the product volunteer bad news, or does it hide poor
   performance behind neutral charts and make you dig?
3. **"Every number explains itself."** Which numbers carry a methodology tooltip and which are
   bare? Give the ratio — how many headline metrics on the dashboard have an explanation vs not.
4. **"Calm density, eye-soothing."** Is it packed or breathable? Count elements above the fold.
   How much vertical space does the first meaningful insight occupy?
5. **Dark-first.** What is the DEFAULT theme on a fresh load? Where is the toggle? **Do both
   themes actually work**, or is one clearly the afterthought (unstyled patches, poor contrast,
   hardcoded colors that don't flip)? Test both and report contrast failures.

## Cover these screens, in this order

Dashboard → Prompts (list + drawer + a response detail) → Citations (+ URL drilldown) →
Competitive Analysis → Content Opportunities → Content Creator (through the outline) → Scouts →
Competitors → Brandbook → Integrations → a paywalled screen (Agent or Keyword Research).

For **each** screen, give me:

- **Layout** — grid/columns, sidebar width, content max-width, where the primary action sits.
- **The opening move** — literal first heading and first sentence. Verdict or metric?
- **Density** — element count above the fold; comfortable or cramped.
- **Component anatomy** — for the main repeated component (metric card, table row, chart panel):
  padding, radius, border, shadow, type sizes, how many data points it shows.
- **Copy** — verbatim headings, empty-state text, button labels, tooltips, error strings.
  Their microcopy voice matters as much as their layout.
- **Anything visually broken or unfinished** — misalignment, orphaned labels, inconsistent
  spacing, placeholder-looking values, charts with no data.

## Also specifically capture

- **Chart styling** — library if identifiable, colors per series, axis/gridline treatment,
  legend placement, tooltip design, how empty/null is drawn (this matters to us: our rule is
  null ≠ zero — do they draw a zero where they mean "no data"?).
- **The 0% / thin-data screens.** Pilgrim scores 0% on several prompts. The previous pass says
  ClayHog handles this honestly. **Verify visually and describe the full treatment** — exact
  copy, color, iconography, what the next-action button says and where it sits. This is a
  pattern we may adopt, so I need it in reproducible detail.
- **Paywall/upsell treatment** — how is a locked feature drawn? Blurred real data, fake data,
  empty state, crown icon? Where does the upgrade CTA sit and how aggressive is it?
- **Loading states** — skeletons or spinners? The outline generation has a multi-step animated
  loader ("Analyzing competitor content" → "Researching your topic") — describe it fully; a
  narrated loader on a slow AI task is a pattern worth stealing.
- **Navigation** — sidebar structure, grouping, icons, active state, collapse behaviour, how
  brand/workspace switching is presented.
- **Responsive** — resize to ~1280px and ~1920px. What reflows, what breaks, is there a max
  content width or does it stretch edge to edge on ultrawide?

## Output

A single markdown doc, structured:

```
# ClayHog — UI/UX & Design Teardown
## 0. Method & caveats            (what you could see; screenshot status; how tokens were read)
## 1. Design tokens               (palette w/ hex, type scale, spacing, radii, shadows — tables)
## 2. Layout system               (grid, sidebar, max-widths, breakpoints)
## 3. Component inventory         (each component: anatomy, measurements, where used)
## 4. Screen-by-screen walkthrough (one section per screen, per the checklist above)
## 5. Copy & microcopy inventory  (verbatim, grouped: headings / empty states / CTAs / errors)
## 6. Motion & loading states
## 7. Theme handling              (default, toggle, both-theme quality, contrast failures)
## 8. Scorecard vs ClerAEO's 5 principles   (one row each: their approach, ours, who wins, why)
## 9. Steal list                  (ranked, with effort estimate and which screen it came from)
## 10. Anti-patterns to avoid     (what they got wrong that we should not copy)
```

## Tone

Specific and measured, not impressionistic. "Cramped" is useless; "9 metric cards above the
fold at 1440px, 12px gaps, 16px card padding" is useful. If you could not measure something,
say UNVERIFIED rather than estimating. If ClayHog's design is better than what I've described
of ours, say so plainly — I want the honest read, not reassurance.
