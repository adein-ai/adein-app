# Paste this into Claude Code (from the root of the Adein repo)

> First copy this whole `adein-design-system` folder into the repo root.

---

I'm redesigning the whole Adein app UI/UX. Everything you need is in `./adein-design-system/`:

- `skills/adein-design-system/SKILL.md` — the design rules. Follow them on every screen.
- `skills/ui-motion-library/SKILL.md` — the motion rules. Follow them for every hover, press, menu, chart and transition.
- `tokens.css` — all design tokens (source of truth).
- `components.css` — reference CSS for every component.
- `tailwind.preset.js` — the tokens for Tailwind, if we use Tailwind.
- `wallpaper.svg` — the main-area background.
- `reference/overview.dc.html` — the approved Overview design. It's a visual prototype in a design-tool format: read it for layout, content, states and behaviour, then rebuild it properly in our stack. Do not copy its markup or its runtime.

Do this in order, and stop for my review after each numbered step:

1. **Set up.** Move both skills into `.claude/skills/` so you load them automatically. Read both skills and the reference design fully. Look at how the app is built (framework, styling, chart library, component folders) and tell me your plan in a short list before changing code.
2. **Foundation.** Add `tokens.css` globally (or the Tailwind preset + an equivalent `@theme`/CSS-variable layer), load Inter, add the wallpaper behind the main area only, and set the base styles and reduced-motion rule.
3. **Shared components.** Build our real, reusable components from `components.css` and the skill: AppShell (sidebar + main), PageHeader (title row + controls row), GroupLabel, Card, KpiCard, DeltaBadge, Tag, Button, IconButton, PrimaryCta (rolling label, generated from data), SegmentedControl, Chip, Switch, DropdownMenu, Table, RankedList, LineChart (multi-series with the nearest-line hover pill), Donut, EngineRow, EmptyState, Skeleton. Use our existing chart library if we have one and match the spec; otherwise SVG.
4. **Overview.** Rebuild the Overview page with those components so it matches the reference: header (no breadcrumb/search/summary/goal card), Performance (4 KPI cards; Visibility and Share of voice cards switch the chart), Visibility-over-time chart ⇄ Share-of-voice donut, By engine, Competition (Where you stand table + Citation gaps), Next steps (Recommended + Activity). Wire it to real data; remove all sample numbers.
5. **Every other page.** One at a time — Visibility, Prompts, Competitors, Mentions, Sources, Recommendations, Tasks, Site health, AI traffic, Settings, and the first-run / empty states — rebuild the UI with the same shell, header and components. Keep all existing data logic, routes and behaviour; change only UI/UX. If a page needs a pattern the system doesn't have, design it from the tokens following the rules, add it to the shared components, and tell me.
6. **Check.** For each page: tokens only (no stray hex values), teal = you/selection/primary, tangerine only for drops/gaps/high impact, arrows on every change, no sentences under numbers, keyboard focus visible, reduced motion works, no horizontal scroll at 375px, hover effects only with a mouse. Give me a short report and screenshots per page.

Don't add new dependencies without asking. Don't change backend logic.
