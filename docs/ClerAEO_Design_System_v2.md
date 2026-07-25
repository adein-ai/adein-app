# ClerAEO Design System v2 — "Executive Overview" (Turn 8b)

**Status:** Deployed. This file is the authoritative spec for the app's visual system as
implemented in code. It supersedes the exploratory v1 spec (kept at
`~/Claude Code/ClerAEO/docs/ClerAEO_Design_System.md`) wherever the two disagree.

**Source of truth:** Claude Design project *"Dashboard design options review"*
(`9c4f30cf-6ef2-448f-8540-75d4986fcc77`), file `Dashboard Options.dc.html`, block `#8a` —
*"Executive Overview v2 — production polish, matched to reference (toggle light / dark)"*.
Decision history lives in that project's `cleraeo-feedback.md` (turns 1→8b).

**Prime directive (unchanged):** eye-soothing, calm. The client should want to stay and look
in peace. Charts, tables, and graphical representation are the product's main language.

---

## 1. The two themes

Dark **"Quiet Depth"** is the app default; light **"Calm Paper"** is one click away
(sun/moon toggle in the topbar). The choice persists per browser
(`localStorage["cleraeo:theme"]`).

Implementation: every color in the app flows through the CSS token layer at the top of
`app/dashboard.css`. `:root` holds the light palette; `.dashboard-page[data-theme="dark"]`
overrides the same token names. `ThemeProvider`
(`app/components/dashboard/ThemeProvider.tsx`) owns the state and renders the
`.dashboard-page` wrapper.

### Light — Calm Paper

| Token | Value | Role |
|---|---|---|
| `--bg` | `#F5F3F0` | Canvas. Warm putty-cream, never pure white |
| `--ink-50` / `--white` | `#FBFAF8` | Card surface ("paper on paper") |
| `--ink-100` / `--track` | `#EFEDE9` | Recessed wells, chart tracks |
| `--ink-200` | `#E5E1DB` | Hairline dividers, card outlines |
| `--ink-300` | `#C9C4BC` | Strong hairline, input borders |
| `--ink-400` | `#A8A29B` | Whisper text, disabled |
| `--ink-500` | `#77716A` | Muted — subtitles, metadata |
| `--ink-700` | `#4A4741` | Body copy |
| `--ink-900` | `#17150F` | Headlines, hero numbers |
| `--accent` | `#138A7E` | **The teal.** Locked, both themes |
| `--accent-hover` | `#107A70` | Hover/pressed |
| `--accent-soft` | `#E9F3F1` | Teal tint |
| `--accent-soft-2` | `#C4E0DB` | Teal border |
| `--pos` / `--pos-bg` | `#137A3B` / `#E7F2EA` | Positive semantic |
| `--neg` / `--neg-bg` | `#B0341D` / `#F8ECE8` | Negative semantic |
| `--warn` / `--warn-bg` | `#B27A18` / `#F7EFDD` | Amber middle tier |
| `--card-shadow` | none | Light mode separates by hairline |
| `--scrim` | `rgba(23,21,15,.25)` | Drawer/modal overlay |

### Dark — Quiet Depth (default)

| Token | Value | Role |
|---|---|---|
| `--bg` | `#121110` | Canvas (level 0) |
| `--ink-50` / `--white` | `#1B1A18` | Card (level 1) — separation by tone |
| `--ink-100` / `--track` | `#242220` | Raised (level 2), tracks |
| `--ink-200` | `#2A2825` | Rare hairline |
| `--ink-300` | `#3A3733` | Strong hairline |
| `--ink-400` | `#5E5A55` | Disabled |
| `--ink-500` | `#8F8B85` | Muted |
| `--ink-700` | `#C9C5BF` | Body |
| `--ink-900` | `#F2F0ED` | Headlines — warm off-white, never pure white |
| `--accent` | `#138A7E` | Teal, unchanged |
| `--accent-hover` | `#3BC2B2` | Brightened for dark |
| `--accent-soft` / `--accent-soft-2` | `#12332F` / `#1E4A44` | Teal tints on dark |
| `--pos` / `--pos-bg` | `#4CAF6E` / `#15291C` | |
| `--neg` / `--neg-bg` | `#E0654A` / `#33201A` | |
| `--warn` / `--warn-bg` | `#D9A441` / `#2E2716` | |
| `--card-shadow` | `0 8px 24px rgba(0,0,0,.4)` | Depth by shadow, not border |
| `--scrim` | `rgba(0,0,0,.34)` | |

**Rule:** no hardcoded palette colors in component CSS. Everything themed goes through a
token. (A sweep on 2026-07-26 tokenized ~110 legacy literals.)

## 2. Per-metric data-viz accents (theme-constant)

The one deliberate exception to the token rule: each headline metric owns an accent that is
identical in both themes. These are data-identity colors, not UI chrome.

| Token | Value | Metric |
|---|---|---|
| `--dv-vis` | `#14E3D3` | Visibility |
| `--dv-rank` | `#A855F7` | Rank |
| `--dv-cit` | `#F59E0B` | Citations |
| `--dv-sov` | `#14D8FF` | Share of voice |
| `--dv-pos` | `#22C55E` | Positive delta chips (▲) |
| `--dv-neg` | `#EF4444` | Negative delta chips (▼) |
| `--dv-blue` | `#3B82F6` | AI Overview / 4th series |

Engine bar gradients: ChatGPT `#0E9C90→#138A7E` · Claude `#B87407→#F59E0B` ·
Perplexity `#7A45B5→#A855F7` · AI Overview `#2B57B5→#3B82F6`, each with
`box-shadow: 0 0 12px <color>55, inset 0 1px 0 rgba(255,255,255,.25)`.

Teal is never used for negatives. Semantic green/red never restyle the brand accent.

## 3. Typography

**Sofia Sans** everywhere (the Mastercard-family open substitute), self-hosted via
`next/font/google` in `app/layout.tsx` (`--font-sofia`; CSP blocks font CDNs — never load
fonts by `<link>`). Manrope is loaded (`--font-manrope`) as a reserve display face.

| Role | Spec |
|---|---|
| Greeting | 33px / 700 / −0.8px, emoji at 26px |
| KPI hero | 52px / 700 / −2.4px, `tabular-nums` |
| Section rank hero | 24px / 700 / −0.8px |
| Donut center | 26px / 700 / −1px |
| Eyebrow labels | 11.5px / 600 / +0.07em, UPPERCASE, 7px colored dot |
| Body / captions | 12–13.5px / 400 |
| Table headers | 10px / 600 / +0.07em UPPERCASE |
| Axis labels | 9–9.5px |

All numerals in data contexts: `font-variant-numeric: tabular-nums`.

## 4. The Overview anatomy (implemented in `OverviewPanel.tsx`, `ov8-*` classes)

1. **Greeting** — time-of-day greeting + brand, then `brand · status line` (status colored
   by visibility delta: teal up / red down / muted flat).
2. **KPI row** — grid `1fr 1fr 1fr 1.15fr`, 20px gap. Each card: 16px radius, 22px padding,
   a 60%-fade gradient wash of its metric accent, eyebrow → hero+delta chip → body →
   hairline-topped footer. Hover: `translateY(-2px)` + stronger border.
   - **Visibility** — the only KPI with a sparkline (only metric with a real per-day series
     `trend[]`). SVG 320×98, bezier line 2.5px in `--dv-vis`, 32%→0 gradient area fill,
     endpoint dot r3.6 + halo r7 @ .25, y-grid 100/75/50/25/0, x date labels. Footer: tier
     chip + top engines.
   - **Rank** — `#N` among tracked brands + top-3-share stat. No sparkline (no daily data —
     never fake a curve).
   - **Citations** — total citation count (Σ `citations[].count`) + sources/owned stat.
   - **Share of voice** — hero % + the signature 3D donut: SVG r=70, stroke 30
     (circumference base 439.8), three stacked layers (wall +17y, mid +8y @ .55, top face),
     tilted `perspective(560px) rotateX(58deg)`, ground shadow ellipse, `#BFF6FF` highlight
     arc on your segment, centre "N% / Your share", 2-col legend. Segments: you first
     (cyan gradient `#5BE9F5→#12B6D8`), then competitors (purple, amber), then Others (blue).
3. **Presence by engine** — stacked full-width bars, 14px tall rounded tracks, engine icon
   tile 26px, right-aligned score + trend, 0–100% axis, glow per engine color.
4. **Where we stand** — rank hero + top-5 table: 52px rows, hairline separators, initials
   avatar 24px, YOU badge (teal outline), Day N/3 early-data badge (amber), three-tier
   status chips (Leading/Strong teal · Competitive amber · Behind red), change column
   (▲ green / ▼ red / – muted), score ring r=11 stroke 3.2 (base 69.1) colored by tier
   (teal ≥70 / amber 40–69 / red <40) + tabular score.
5. **Activity strip** — pill chips (icon in event color + title + age) from the
   notifications feed, `See all notifications →` opens the bell panel (custom event
   `cleraeo:open-notifications`).

## 5. Chrome

- **Topbar** — brand switcher chip, filters, teal `Run now`, 38px/12px-radius icon buttons
  (theme toggle `ti-sun`/`ti-moon`, bell with count badge), avatar.
- **Sidebar** — 5-item nav (icons via Tabler webfont, now vendored at `public/tabler/` —
  the CDN link was CSP-blocked and silently killed every icon), teal active state, plan
  block at bottom: "Your plan / <Plan> / Upgrade plan / Prompts N/quota" with a 4px teal
  meter. Quotas: Standard 20 · Pro 40.
- **Notifications** — bell popover; grouped drawer treatment (tabs All/Alerts/Updates/Info,
  Today/Yesterday groups) is the target pattern for its next iteration.

## 6. Data honesty rules

- A sparkline requires a real time series. Value+delta is the fallback, never invented curves.
- Cold-start shows "Day N/3" / collecting-data states, not zeros presented as fact.
- Numbers in tinted cells are always printed; color never replaces the value.

## 7. Files

| Concern | File |
|---|---|
| Tokens (both themes) + all `ov8-*` styles | `app/dashboard.css` |
| Theme state/provider | `app/components/dashboard/ThemeProvider.tsx` |
| Toggle | `app/components/dashboard/Topbar.tsx` |
| Overview widgets | `app/components/dashboard/OverviewPanel.tsx` |
| Plan block | `app/components/dashboard/Sidebar.tsx` |
| Fonts | `app/layout.tsx` (next/font: Sofia Sans, Manrope) |
| Icons | `public/tabler/` + link in `app/app/layout.tsx` |
