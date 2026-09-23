# Dashboard Redesign — Design System (single source of truth)

Paste from this file. Every redesigned section must use these exact tokens and components so
parallel work comes back identical. Locked with the Overview + Prompts sections (2026-09-20).

- Font: **Sofia Sans** (kept), via Google Fonts.
- Themes: **dark default**, light one toggle away. First visit follows the OS
  (`prefers-color-scheme`); an explicit choice sets `data-theme` on the root.
- Rule of thumb: **one flat card** (1px hairline, radius 12, no shadow, no gradient). Cards never
  nest inside cards. Three greys carry hierarchy. Teal = the one button + links + active nav.
  Semantic pos/neg only on trend arrows and 6px dots. No uppercase tracked labels.

---

## 1. Tokens — paste into every page's `:root`

```css
:root{
  --bg:#141312;--card:#1B1A18;--hl:#23211F;--hr:#2A2825;--skel:#26241F;--track:#2A2825;
  --t1:#EDEBE7;--t2:#A5A19B;--t3:#928E87;
  --acc:#4CC2B4;--btn:#2FB3A3;--on-btn:#10201E;
  --vis:#58B5AA;--c-rank:#9C86C9;--c-sov:#6AA6C2;--c-cit:#C9A25E;
  --pos:#6FBF8F;--neg:#D9806E;--warn:#D0A24E;
}
:root[data-theme="light"]{
  --bg:#F5F3F0;--card:#FFFFFF;--hl:#EFECE7;--hr:#E4E0D9;--skel:#ECE9E3;--track:#E4E0D9;
  --t1:#1E1D1B;--t2:#5D5A55;--t3:#6B675F;
  --acc:#0F7A6F;--btn:#0F7A6F;--on-btn:#FFFFFF;
  --vis:#2A8C82;--c-rank:#7B66AE;--c-sov:#4A86A3;--c-cit:#A98238;
  --pos:#2F7D52;--neg:#A9503F;--warn:#94702B;
}
```

In a real Next.js/React build, dark tokens go on `.dashboard-page[data-theme="dark"]` and the
`@media (prefers-color-scheme: dark)` guard, matching the existing `app/dashboard.css` pattern.
Above is the mockup form. **Values are the source of truth; the selector wrapper adapts per repo.**

Token meanings:
- `--bg` page ground · `--card` card fill · `--hl` hover / active-row / soft fill · `--hr` hairline
  border · `--track` empty bar/progress track · `--skel` loading skeleton.
- `--t1` primary text · `--t2` secondary · `--t3` tertiary/labels.
- `--acc` accent (links, active nav) · `--btn`/`--on-btn` the one filled button.
- `--vis/--c-rank/--c-sov/--c-cit` per-metric data hues (Visibility/Rank/SoV/Citations) — used only
  as a 6px marker or inside a chart, never on text or borders.
- `--pos/--neg/--warn` semantic (up/down/attention) — arrows and 6px dots only.

**Contrast (verified, both themes, all pass AA):** secondary text ≥ 4.5:1 on every surface, non-text
markers ≥ 3:1. Do not lighten `--t3` past the values above.

---

## 2. Type scale (Sofia Sans; weights 400 and 500 only)

| Role | Size / weight |
|---|---|
| Footnotes, table heads | 11 / 400 |
| Secondary, captions | 12 / 400 |
| Body, table cells, controls | 13 / 400 |
| Section title (`h2`) | 15 / 500 |
| Page title (`h1`) | 22 / 500 |
| KPI / headline number | 30–34 / 500 |
| Chart big number | 22 / 500 |

- `font-variant-numeric: tabular-nums` on `body` (all digits).
- Sentence case labels. **No uppercase, no letter-spacing tracking.**
- Headings `text-wrap: balance` where multi-line.

## 3. Spacing / radius

- Scale: **4 / 8 / 12 / 16 / 24 / 32 / 48**. Section gap 48 (`.s{margin-top:48px}`), rows 44–56px,
  page gutter 48 desktop (`--gut`).
- Radius: **6** controls/inputs, **12** cards, **999** dots/avatars/pills. Small radii (4–5) only on
  thin bars.

---

## 4. Base + shell (paste as-is)

```css
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--t1);font:400 13px/1.5 "Sofia Sans",system-ui,sans-serif;font-variant-numeric:tabular-nums}
button{font:inherit;color:inherit;background:none;border:0;padding:0;text-align:left;cursor:pointer}
a{color:var(--acc);text-decoration:none}
:focus-visible{outline:2px solid var(--acc);outline-offset:2px;border-radius:6px}
svg{flex:none}
/* layout */
.app{display:grid;grid-template-columns:224px minmax(0,1fr);min-height:100vh;--gut:48px}
.sb{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;padding:20px 12px 16px;border-right:1px solid var(--hr);overflow:hidden}
.brand{display:flex;align-items:center;justify-content:space-between;padding:0 8px;height:28px}
.brand b{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:500;white-space:nowrap}
.brand b i{font-style:normal;color:var(--acc)}
.wsr{display:flex;align-items:center;gap:8px;margin:16px 0 8px;padding:6px 8px;border-radius:6px;width:100%}
.wsr .av{display:grid;place-items:center;flex:none;width:24px;height:24px;border-radius:6px;background:var(--hl);font-size:11px;font-weight:500;color:var(--acc)}
.wsr .nm{flex:1;font-weight:500;white-space:nowrap}.wsr svg{color:var(--t3)}
.gl{padding:0 8px 4px;margin-top:20px;font-size:11px;color:var(--t3)}
.ni{display:flex;align-items:center;gap:10px;height:32px;padding:0 8px;border-radius:6px;color:var(--t2);width:100%;white-space:nowrap}
.ni svg{color:var(--t3)}.ni.on{background:var(--hl);color:var(--t1)}.ni.on svg{color:var(--t1)}
.sfill{flex:1}
.plan{display:flex;justify-content:space-between;align-items:center;padding:12px 8px 4px;font-size:12px;color:var(--t2)}
.me{display:flex;align-items:center;gap:8px;padding:8px}
.me .av{display:grid;place-items:center;flex:none;width:24px;height:24px;border-radius:50%;background:var(--hl);font-size:11px;color:var(--t2)}
/* top bar */
.bar{display:flex;align-items:center;justify-content:flex-end;gap:8px;height:56px;padding:0 var(--gut)}
.rb{display:flex;align-items:center;gap:6px;height:32px;padding:0 14px;border-radius:6px;background:var(--btn);color:var(--on-btn);font-weight:500;white-space:nowrap}
.ico{position:relative;display:grid;place-items:center;width:32px;height:32px;border-radius:6px;color:var(--t2)}
.ico:hover{background:var(--hl)}
.ico i{position:absolute;top:7px;right:7px;width:6px;height:6px;border-radius:50%;background:var(--neg)}
.avt{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--hl);font-size:11px;color:var(--t2)}
/* content column */
.ct{width:100%;max-width:calc(1120px + var(--gut)*2);margin-inline:auto;padding:8px var(--gut) 64px}
.ttl{display:flex;align-items:flex-start;justify-content:space-between;gap:16px 24px;flex-wrap:wrap;margin-top:32px}
h1{font:500 22px/1.25 "Sofia Sans",sans-serif;margin:0 0 4px}.ttl p{margin:0;color:var(--t2)}
.fb{display:flex;align-items:center;gap:6px;height:28px;padding:0 10px;border:1px solid var(--hr);border-radius:6px;color:var(--t2);font-size:12px;white-space:nowrap}
```

Sidebar nav (order): brand · workspace switcher · **Monitoring** (Visibility, Prompts, Competitors,
Mentions, Sources, Traffic) · **Actions** (Recommendations, Tasks, Site Health) · spacer · Settings ·
plan row · user row. Active item = `.ni.on`. Icons: Tabler set (vendored `public/tabler/`).

---

## 5. Components (paste + reuse; do not reinvent)

```css
/* one flat card — the only surface */
.cd{background:var(--card);border:1px solid var(--hr);border-radius:12px}

/* section wrapper + header */
.s{margin-top:48px}
.sh2{display:flex;align-items:baseline;justify-content:space-between;gap:16px;margin-bottom:12px}
.sh2 h2{font:500 15px/1.3 "Sofia Sans",sans-serif;margin:0}
.sh2 p{margin:2px 0 0;font-size:12px;color:var(--t3)}
.sh2 a{font-size:12px;white-space:nowrap;color:var(--acc)}

/* KPI card (Overview) — label + optional link, value, one context line */
.kp{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-top:32px}
.kc{display:flex;flex-direction:column;gap:4px;padding:20px}
.kh{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:12px;color:var(--t2)}
.kv{font:500 30px/1.15 "Sofia Sans",sans-serif;letter-spacing:-.01em}
.ks{font-size:12px;color:var(--t3);display:flex;align-items:center;gap:6px}
.dot{width:6px;height:6px;border-radius:50%;flex:none;display:inline-block}
.dot.w{background:var(--warn)}.dot.g{background:var(--pos)}.dot.b{background:var(--neg)}

/* table */
table{width:100%;border-collapse:collapse}
th{padding:12px 16px 8px 0;font-size:11px;font-weight:400;color:var(--t3);text-align:left;border-bottom:1px solid var(--hr);white-space:nowrap}
td{height:44px;padding:0 16px 0 0;font-size:13px;color:var(--t2);border-bottom:1px solid var(--hr);vertical-align:middle}
tr:last-child>td{border-bottom:0}
tr.you td{background:var(--hl);color:var(--t1)}          /* your row highlight */

/* segmented toggle (Prompts/Discover, dimension switch, filters) */
.seg{display:inline-flex;gap:4px;padding:3px;border:1px solid var(--hr);border-radius:8px}
.seg button{display:flex;align-items:center;gap:6px;height:28px;padding:0 12px;border-radius:6px;color:var(--t2);font-size:13px}
.seg button.on,.seg button[aria-pressed="true"]{background:var(--hl);color:var(--t1)}

/* ranked-bar row — the reusable comparison grammar (Visibility breakdown, any "by X" list) */
.rows{padding:8px 20px}
.r{display:grid;grid-template-columns:180px 1fr 76px;align-items:center;gap:16px;height:46px;border-bottom:1px solid var(--hr)}
.r:last-child{border-bottom:0}
.r .lab{display:flex;align-items:center;gap:9px;color:var(--t1);min-width:0}
.r .track{height:8px;border-radius:4px;background:var(--track);overflow:hidden}
.r .track i{display:block;height:100%;border-radius:4px;background:var(--vis)}
.r.you .track i{background:var(--acc)}
.r .val{text-align:right;font-weight:500;color:var(--t1)}
.r.you{background:var(--hl);margin:0 -20px;padding:0 20px;border-radius:8px;border-bottom:0}

/* loading skeleton */
.sk{display:block;background:var(--skel);border-radius:4px;height:12px;animation:sh 1.6s ease-in-out infinite}
@keyframes sh{50%{opacity:.5}}
@media (prefers-reduced-motion:reduce){.sk{animation:none}}
```

### Chart styling (SVG, both themes)
- Line: `stroke:var(--vis)` width 2, area fill `currentColor` at ~0.1 opacity, endpoint dot r 4.5.
- Axis / tick / grid text: `fill:var(--t3)` 11px; axis titles `var(--t2)` 12px; gridlines
  `var(--track)`, mid-lines `var(--hr)`, frame `var(--hr)`.
- Scatter point: `var(--acc)` r 8 + halo `var(--acc)` opacity .22; direct text labels, no legend.
- Heat cell: printed number always; tint = `color-mix(in srgb, var(--vis) N%, transparent)`.
  **Colour never replaces a number.**
- No 3D, no orbit, no glow, no neon.

---

## 6. Cross-cutting rules (from the locked sections)

- **Data honesty:** real data from the **first completed scan**; no "collecting data" / "Day N/3".
  Trend elements (delta line, Change column) appear only once a previous scan exists. "No data" and
  "0%" are written out and distinct. Never leak internal labels (e.g. `v3_neutral_two_stage`).
- **No imposed verdicts:** state the fact, never tell the user what to conclude.
- **Plan gating:** dry run = everything open; build gates as a flag that is OFF for the dry run.
- **States to build for every section:** loading (skeletons in final shape), first scan (real data,
  no trend), later scans (trend shows), empty / no-scan, section error (one section fails, rest OK).
- **Responsive:** desktop first for now; 1024px + phone deferred (do later, not per section).
- **Verify before done:** `tsc --noEmit`, `eslint`, `npm test`, `next build` pass; adversarial logic
  + UI agents, both themes, all states; zero-bug exit; screenshots + explicit go before any push.

---

## 7. Reference mockups (session scratchpad — ephemeral, for visual reference only)

These vanish with the session; copy CSS from this doc, not from them:
`…/scratchpad/overview-final.html` (Overview, all states) · `prompts-final.html` (Prompts, Discover,
opportunity card) · `vis-bd.html` (Visibility breakdown module + trend + quadrant).

## 8. How a parallel window should start

1. Read `docs/Dashboard Redesign/DESIGN-SYSTEM.md` (this file) and paste §1, §4, §5.
2. Read its section spec in `docs/Dashboard Redesign/CHANGES.md`.
3. Capture the **live** page for that section (signed-in Dot & Key) as the "current" reference.
4. Build the mock on these tokens, dark + light, cover the states in §6, show screenshots.
5. Log the section's granular changes back into `CHANGES.md`; never edit another section's spec.
