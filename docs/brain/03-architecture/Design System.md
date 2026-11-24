# Design System

**The authoritative spec is `docs/Adein_Design_System_v2.md`** ("Turn 8b"). Read that file
before doing visual work — this note is the orientation layer, not a replacement.

## Prime directive

> Eye-soothing, calm. The client should want to stay and look in peace.
> Charts, tables and graphical representation are the product's main language.

## The rules that get broken most often

1. **No hardcoded palette colors in component CSS.** Everything themed flows through a CSS
   token in `app/dashboard.css`. A 2026-07-26 sweep tokenized ~110 legacy literals; new hex
   values keep creeping back in and keep getting caught by the UI agent.
2. **Dark is the default.** "Quiet Depth" dark; "Calm Paper" light one click away, persisted in
   `localStorage["cleraeo:theme"]`. **Every change must be verified in both themes** —
   this is part of the [[Verification Standard]].
3. **A sparkline requires a real time series.** Value + delta is the fallback. **Never invent
   a curve.** (Rank has no sparkline for exactly this reason.)
4. **Color never replaces a number.** Numbers in tinted cells are always printed.
5. **Cold start shows "Day N/3" / collecting-data states**, never zeros presented as fact.
6. **Never pure white or pure black** — `#F2F0ED` headlines on dark, `#F5F3F0` putty canvas on light.

## Identity constants

- **Accent teal `#138A7E`** — locked, identical in both themes. Teal is **never** used for
  negatives, and semantic green/red never restyle the brand accent.
- **Per-metric data-viz accents are theme-constant** — the one deliberate exception to the
  token rule, because they are data identity, not chrome: Visibility `#14E3D3` · Rank `#A855F7` ·
  Citations `#F59E0B` · SoV `#14D8FF`.
- **Sofia Sans** everywhere, self-hosted via `next/font`. `tabular-nums` on every number in a
  data context.

## The 8b widget vocabulary

Verdict strips (`cb-` / `mn-` / `tf-verdict`) · glow bars · score rings · icon-tile engine chips
(`pp-echip-*`) · drawers · pull-quotes · the 3D tilted SoV donut · `ov8-*` Overview classes.
New sections should reuse these rather than invent, so the app reads as one product.

## Two CSP traps (both cost real debugging time)

- **Icons:** the Tabler CDN link was CSP-blocked and *silently killed every icon*. Icons are
  now vendored at `public/tabler/`.
- **Fonts:** CSP blocks font CDNs — never load fonts by `<link>`; use `next/font` only.

## Layout constraints

- **Ultrawide cap:** `.dash-main` children capped at 1560px and centred (a 34" monitor fix).
  Review happens on a 34" ultrawide, so every fix must be checked at ~1440px **and** ultrawide.
- Open item: the density pass (card padding 22 → 18px, tighter section gaps, 3-column tiers on
  wide screens). See [[Current Status]].

## Accessibility precedents

Contrast failures are treated as bugs, not polish. Tokens added specifically to fix AA
failures: `--accent-on-soft` (accent-on-accent-soft failed AA in both themes) and
`--warn-on-soft` (warning copy was the least readable text on screen). Also standard: 24px chip
targets, focus-visible on all controls, aria-labels on placeholder-only inputs,
`role="status"` on save/verify messages.

## Related

`docs/Adein_Design_System_v2.md` (the full spec) · [[Marketing Site]] (same language, public
side) · [[Verification Standard]] · [[Change History]]

---
*Curated from `docs/Adein_Design_System_v2.md` and `docs/UI_Fixes.md`, 2026-08-05.*

## Dashboard redesign tokens and components (2026-09-21)
The redesign tokens live on a `.rd` wrapper (`--rd-*`, dark and light) at the end of `app/dashboard.css`, so the untouched shell keeps its own tokens. Shared classes: `rd-cd` (flat card), `rd-s`, `rd-sh`, `rd-link`, `rd-btn`, `rd-sk` (skeleton), `rd-empty`, `rd-err`, `rd-dot`, `rd-bar`. Each section has its own prefix (`vz-`, `pr-`, `mn-`, `cp-`, `tv-`, `sr-`, `rc-`, `tk-`, `sh-`). New sections must avoid legacy class names (a legacy `.mn-tone` collided with a new one on Mentions). The dry-run plan gate is `PLAN_GATE_ENABLED` in `lib/dashboard-flags.ts`.

2026-11-25 verification: the active dashboard shell uses `app/ds.css`. At widths up to 720px its sidebar starts as a compact header, expands on request, and closes after a section is selected. The 375px layout was checked in both themes. Mentions chart filters support keyboard activation, and Mentions/Sources detail dialogs contain and restore focus.
