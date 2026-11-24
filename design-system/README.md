# Adein design system — handoff pack

Everything Claude Code needs to restyle the whole Adein app to match the approved Overview.

| File | What it is |
| --- | --- |
| `CLAUDE_CODE_PROMPT.md` | The message to paste into Claude Code. Start here. |
| `skills/adein-design-system/SKILL.md` | Design rules: colour meaning, page shell, header, every component, how to build new pages. |
| `skills/ui-motion-library/SKILL.md` | Motion rules: timing, easing, hover/press, menus, charts, reduced motion. |
| `tokens.css` | All tokens as CSS variables: colours, type, spacing, radius, shadows, motion. Source of truth. |
| `components.css` | Reference CSS for every component, built only on tokens. |
| `tailwind.preset.js` | Same tokens for Tailwind v3 (`presets: [require('./tailwind.preset.js')]`). On Tailwind v4, mirror them in `@theme`. |
| `wallpaper.svg` | Main-area background (teal glow, sand fade, grain). |
| `reference/overview.dc.html` | The approved Overview design (visual prototype; rebuild, don't copy). |

## How to use

1. Copy this folder into the root of the Adein repo.
2. Open Claude Code in the repo and paste the contents of `CLAUDE_CODE_PROMPT.md`.
3. Review after each step it reports back.

## The system in one breath

Dark calm glass. Raised frosted cards over a soft wallpaper. Inter, tabular numbers. **Teal = you, selection, primary action.** **Tangerine = going down, gaps, high impact — highlights only.** Green = up. Competitors in muted slate / lavender / rose / sand. Every change has an arrow. No sentences under numbers. Header = title row + one controls row. Motion is quick, quiet, transform-only, and off for reduced motion.
