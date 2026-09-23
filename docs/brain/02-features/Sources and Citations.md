# Sources and Citations

Which domains the AI engines cite when answering about your category — and whether your brand
is actually present on those pages. **$0 LLM cost**: classification and insight are rule-based;
page checks are capped, cached HTTP fetches.

## What it shows

- **Citation Summary** — total citations · unique domains · brand-found % · largest missing
  category · freshness timestamp · a deterministic executive insight (template, no LLM),
  **suppressed under 20 citation occurrences** as a cold-start guard.
- **Source Mix** — occurrences ÷ total occurrences, stacked bar + legend.
- **Source Health Score** per type = brand occurrences ÷ (brand + competitor occurrences) × 100.
- **All Sources table** — domain (+OWNED flag), type chip with a "Why?" tooltip explaining the
  classification rule, platforms, citations, unique prompts, brand-on-page Yes/No/N-A.
- **Domains to Win** — most-cited sources where `brand_on_page = No`, each with a QuickTask
  button ("Get listed on <domain>").
- **Citation Gaps** — competitor cited, brand absent, owned excluded; ranked by unique prompt
  count → competitor citations → competitor count → platform count. Every candidate **retains**
  its full values even when not displayed (V1.5-ready).
- Per-gap action label: Editorial → "Pitch journalists", Marketplace → "Optimize listings", …
- Per-source drill: which prompts cited this domain (keyboard-accessible).

## Page checks

Max 8 fetches per request, concurrency 4, 7-day cache in `citation_page_checks` with a
persisted reason (`mentioned` / `not_mentioned` / `blocked` / `timeout` / `fetch_error` /
`unsupported` / `not_checked`) and the matched alias. Short aliases (<4 chars) use word
boundaries; long aliases use normalized contains. Own-site is auto-Yes.
**Graceful degrade:** if the table is missing, everything renders N/A — never a 500.

## Honesty rules

- Brand-found % **excludes owned domains** — otherwise it flatters.
- The top-20 scope is stated on screen rather than implied.
- Competitor-owned tags are platform-host-guarded with an exact-host bypass, so a marketplace
  isn't mislabelled as a rival's property.

## Verification

Classifier 12/12 spot-checks (including `amazon.in`, `youtu.be`, subdomains, keyword rules) ·
alias matching (word-boundary yes/no, "Be Minimalist" ↔ "be-minimalist") · mix sums to 100 ·
gap retention · owned exclusion · PRD ranking · health scores · cold-start suppression.
Then 8 adversarial findings fixed plus round-2 residuals. `tsc` clean.

**Known deviation:** `lib/onboarding-suggestions.ts` kept its own homepage fetcher (different
output shape) rather than being refactored onto page-check — lower risk, no behaviour change.

## Code paths

`lib/source-types.ts` · `lib/citation-analysis.ts` · `lib/page-check.ts` ·
`/api/workspace/sources` · `SourcesPanel.tsx` · `CitationsCard.tsx`

## Screenshot

![[chunk_sources.png]]

---
*Sources: `sources-citations/README.md`, "Citation and SOurces.docx", `docs/UI_Fixes.md`. Curated 2026-08-05.*

## Dashboard redesign, coded locally (2026-09-21)
Sources is rebuilt (`SourcesPanel.tsx`, `sr-*` CSS): four KPI cards, one ranked module (By domain, By type), "Where rivals are cited and you are not" with Create task, all cited pages. The verdict, insight banner, source health scores and dead Brand-on-page column are removed; "Other" shows as "Not classified" in the panel.
- One read-only API change: `/api/workspace/sources` gains an optional `previous` field (prior-window totals and per-domain counts) for "vs previous N days" deltas. No schema change, no writes.
- Open data issues unchanged: Gemini redirect domain, rival alias gaps, weak classification coverage. `SOURCE_TYPE_LABELS.other` in `lib/source-types.ts` still says "Other" for Overview's citations card.
