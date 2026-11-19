---
name: adein-design-system
description: Adein's UI system (dark calm glass, teal data, tangerine alerts). Use for any Adein page, component, chart, table or restyle so every screen matches the Overview.
---

# Adein design system

Adein is an AI-visibility analytics product. Its UI is **calm, clean, aligned and wordless**: dark neutral surfaces, frosted raised cards over a soft wallpaper, one teal for "you", one tangerine for "look here". The Overview page is the reference implementation; every other page is built from the same parts.

Files that come with this skill (keep them in the repo, e.g. `design-system/`):

- `tokens.css` — every colour, type size, spacing, radius, shadow and motion value. **Source of truth.**
- `components.css` — reference CSS for every component below, built only on tokens.
- `tailwind.preset.js` — the same tokens for Tailwind projects.
- `wallpaper.svg` — the main-area background layer.
- `reference/overview.dc.html` — the approved Overview design (a visual prototype: read it for layout and behaviour, rebuild it in the app's stack; never paste its markup in).
- Motion rules: the `ui-motion-library` skill.

## Non-negotiables

1. **Tokens only.** Never hard-code a colour, size, radius, shadow, duration or curve that a token covers. If a value is missing, add a token first.
2. **Colour has meaning — never decoration.**
   - **Teal (`--teal`)** = the user's own brand in data (their line, bar, slice, row), the selected state of any control (chips, segments, selected tile, active nav), the primary button, focus rings, links.
   - **Tangerine (`--alert`)** = highlights only: anything going **down** (▼ deltas, "Dropping" chip, "Why is X down?" link), **gaps/opportunities** (citation gap bars), **High impact** tags. Never on buttons, badges, nav or notifications.
   - **Green (`--up`)** = going up.
   - **Competitors** use `--series-1…5` (muted slate, lavender, rose, sand, sage). Grey/neutral for "other".
   - Lower-is-better metrics (position, cost, churn): colour by meaning, not direction ("▲ 0.4 better" is green).
3. **Wordless.** Labels, numbers, units, a one- or two-word baseline ("vs 30.1%"), button verbs, short chips. No explanatory sentences under numbers or in cards — explanations go in a tooltip/`title`. Card subtitles are ≤ 5 words.
4. **Every change has an arrow** (▲ / ▼) plus colour — never colour alone.
5. **One look per role.** Every card uses the card anatomy below; every selected control uses the same teal tint + ring; every table uses the table spec.
6. **Accessible as built.** Real `<button>`/`<a>`; `aria-pressed` on toggles; `aria-label` on icon-only buttons; text ≥ 4.5:1 (use `--text-3` as the dimmest text on cards); visible teal focus ring; targets ≥ 36px (40px+ where possible).
7. **Motion follows `ui-motion-library`.** Durations/curves from tokens; hover motion only inside `@media (hover:hover) and (pointer:fine)`; only `transform`/`opacity` move things; no entrance animations on first paint; reduced motion turns everything off.
8. **No sample data in production.** Prototype numbers are illustrative; wire real data, show `—` for missing values, never fake zeros.

## Page shell

- Sidebar (232px, `--bg-sidebar`, right hairline): logo row → workspace switcher → nav groups **Monitor** (Overview, Visibility, Prompts, Competitors, Mentions, Sources), **Improve** (Recommendations, Tasks, Site health), **Measure** (AI traffic) → bottom: Settings, Upgrade plan. Group titles are overlines. Active item: teal tint + faint teal ring, teal icon. Count badge: `--teal-soft` bg, teal text.
- Main area: wallpaper layer (`wallpaper.svg`, absolute, behind content, `pointer-events:none`), content `max-width: 1160px`, padding `20px 40px 64px`, vertical rhythm **32px** between groups, **16px** inside a group.
- Responsive: shell is a wrapping flex row (sidebar `flex:1 1 232px`, main `flex:999 1 560px`) so the sidebar stacks on phones; rows wrap; wide tables scroll inside `.table-wrap`.

## Page header (every page)

Two rows, nothing else above the content:

1. **Title row** — page title (28/36, 600) on the left; on the right: `● Updated 2h ago` (fresh-dot + caption), notifications icon button (teal dot when unread), and the page's **one** primary action as a teal `.cta` (optional; omit if the page has no primary action).
2. **Controls row** — the filters people actually use, always visible: left = date segmented control (7 / 28 / 90 days) + divider + engine chips (All engines, ChatGPT, Gemini, Perplexity, Claude); right = page-specific dropdowns (e.g. Topic), "vs previous" switch, and a `⋯` menu for rare actions (Run a fresh check, Export, Custom date range).

No breadcrumbs, no search bar, no summary sentence, no greeting, no banners. Goals/onboarding live in their own pages or empty states.

## Sections

Group content under quiet overline labels with a hairline (`.group-label`): e.g. **Performance**, **Competition**, **Next steps**. Rows use a 2/3 + 1/3 split (`.col-main` + `.col-side`, same flex basis on every row so column edges align). Cards in one row hold similar amounts of content; restructure instead of stretching a half-empty card.

## Components (see components.css for exact values)

- **Card** — raised glass: `--surface-card` + sheen + `--shadow-card`, 1px `--border`, radius 14, padding 24, gap 20. Head: title (15/22, 600) + ≤5-word subtitle (13/18 `--text-3`) on the left, one link on the right ("All competitors", "Details"). Hover (pointer only): lift 3px + deeper shadow.
- **KPI card** — 4 across (`.kpi-grid`, gap 16). Top: label (15/22, 500, `--text-label`) + soft round icon chip (30px, monochrome, 15px icon, stroke 1.5). Body: value (30/36, 600, −0.03em, tabular) left; right-aligned stack of delta badge + "vs X" baseline. Explanation in `title`. Hover lifts 5px + scale 1.015. A KPI that drives a chart is a toggle: selected = teal tint fill + teal border.
- **Delta badge** — `▲ 4.1 pts` / `▼ 1.0`, 12px medium, tinted pill (`.delta--up` / `.delta--down`). Inline in tables/lists as coloured text.
- **Segmented control / chips / metric toggle** — selected = `--teal-tint` fill + inset 1px `--teal-ring` + `--text-1`; unselected = transparent / `--text-2`. Press scales to .96.
- **Primary CTA** — teal fill, dark ink text, count bubble, label that **rolls** on hover to its payoff (e.g. "2 Recommendations" → "Fix 2 pages"), arrow slides 3px, soft teal glow. Label generated from data (count, then outcome; "All caught up" quiet grey state at 0). Keep labels ≤ 20 chars; `aria-label` holds the full sentence.
- **Dropdown menu** — always mounted, `.open` toggles; grows from its trigger (scale .95 → 1, 4px drop, 160ms), fades out faster (120ms); outside click closes; Esc closes. Selected item: teal tint + teal check.
- **Table** — 48px rows, hairline dividers, 12px muted headers, numbers right-aligned + tabular, 24px side padding. Sorted column shows "Name ↓" with `aria-sort`. The user's row: teal tint + "You" tag, **never a left-edge bar**. Inline bars 6px; user's bar teal, others `--series-neutral-bar`.
- **Ranked list** — name + value, 3px share bar along the row bottom (tangerine for gaps, series colour for neutral shares), chevron when the row links somewhere.
- **Line chart** — user line teal 2.5px with a 16%→0 area fill; competitors `--series-*` 1.75px; 4 round y-ticks with 0 baseline, 4–5 x-dates. Legend under the chart, hoverable. **Hover**: pointer picks the nearest date (x) and nearest line (y); that line goes full opacity, others .22; a soft rule + coloured dot + glass pill "● Brand 30% 3rd 25 Oct" glide to it via transform. User's pill teal-tinted; competitors neutral glass. No white boxes, no static callouts.
- **Share / part-to-whole** — donut (r 70, stroke 16; user slice 22, teal, starts 12 o'clock, drawn last) with "18.6% / is yours" in the centre, beside a ranked share list (dot · name · share · change), user row tinted. Over time → stacked area on detail pages.
- **Engine breakdown** — engine monogram (24px), name, value, delta; 6px teal track. A dropping engine gets a "Dropping" tangerine chip and a "Why is X down?" link.
- **Recommendations list** — title (14, 500) + muted path/category line; impact tag (High = tangerine, Medium/Setup = neutral); "Review" secondary button. No estimated gains unless real.
- **Empty / loading / error** — empty states say what will appear and give the setup action (no "No data" walls); loading = skeletons the size of the content after 1s; one page-level error note, not one per card.

## Icons

Outline icons, 16px (15px in chips), stroke **1.5**, `currentColor`, rounded caps/joins (Lucide-style). Monochrome everywhere except selected nav (teal). No emoji, no coloured icon tiles.

## Building other pages

1. Start from the shell + header above.
2. Choose components from this list; don't invent a new look for a known role.
3. If a page needs a genuinely new pattern, design it from tokens, keep the rules above, and add it to `components.css` so it's reusable.
4. Check every page against: tokens only · teal/tangerine meaning · wordless · arrows on changes · motion rules · reduced motion · keyboard focus · phone width (no horizontal page scroll).
