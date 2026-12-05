# Adein — Feature Expenditures / Costing

One section per feature. Every build session adds rows to its feature's section and updates that
feature's subtotal AND the grand total at the bottom.

---

## Feature 1: Onboarding (signup → wizard → first scan → dashboard)

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-07-16 | 3-step AI wizard rebuild (Peec+Otterly best-of): quota system, 3 suggestion endpoints, persistence, wizard UI | 18–25 h | $0 (in-house) | ~$0.03–0.05 per onboarding (Haiku: profile + competitors; Sonnet: prompts) + first-scan cost (existing pipeline) |
| 2026-07-16 | Full-flow integration: kickoff-scan fix, dashboard polling, ?mode=signup | 3–4 h | $0 | none |
| 2026-07-16 | UX improvements: goal question, milestones, success summary, confidence badges, intent-grouped prompts, live scan progress, hero example, theme colors | 4–5 h | $0 | unchanged (confidence fields add negligible tokens) |
| 2026-12-06 | Onboarding no longer auto-finishes on a degraded brand analysis; shared `/api/workspace/me` read; `scan-live` poll gated and capped; no dashboard refetch on client-side filters | Not measured | $0 | A degraded analysis now goes on to the competitor and prompt suggestions it used to skip: at most ~$0.02–0.04 more for that onboarding, inside the existing ~$0.03–0.05 envelope. Fewer server requests per dashboard visit (DB reads only, no AI). |

**Feature subtotal: 25–34 h build · $0 one-time · ~$0.03–0.05 per onboarding running**

---

## Feature 2: Competitor Analysis (SoV + Leaderboard + Gap Signal)

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-07-17 | Computation lib (SoV, leaderboard, W/W, gap signal, detected brands, name matching) + fixture verification | 3 h | $0 (in-house) | $0 — pure computation, no LLM calls |
| 2026-07-17 | 2 API routes (analysis GET, add-competitor POST) | 1.5 h | $0 | $0 |
| 2026-07-17 | Competitors page + nav + dashboard SoV column + position fix + View-all | 3.5 h | $0 | $0 |
| 2026-07-17 | Packaging (folder, README, PDF, costing) | 1 h | $0 | $0 |
| 2026-07-19 | SoV PRD update (mention definition, alias-aware counting in parser, entity API contract + mentionTotals, tie sort, shared sovPct, tooltips, 9-case fixture matrix 26/26, evidence screenshot) | 2 h | $0 | $0 |

**Feature subtotal: ~11 h build · $0 one-time · $0 running** (browser E2E pending the onboarding migration paste)

---

## Feature 3: Sources & Citations (Classification + Page Checks + Citation Gaps)

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-07-18 | Source-type classifier (rule-based, "Why?" tooltips) + fixture tests | 1.5 h | $0 (in-house) | $0 — deterministic rules |
| 2026-07-18 | Citation analysis lib (mix, health scores, PRD gap w/ retained values + ranking, executive insight) | 2.5 h | $0 | $0 — no LLM |
| 2026-07-18 | Page-check module + cache migration (reasons, alias rules, graceful degrade) | 2 h | $0 | ~free — max 8 HTTP fetches/page-load, 7-day cache |
| 2026-07-18 | API route + SourcesPanel + CitationsCard tags + nav unstub + CSS | 4 h | $0 | $0 |
| 2026-07-18 | Verification (fixtures 12/12 classifier, PRD semantics) + packaging | 1.5 h | $0 | $0 |

**Feature subtotal: ~11.5 h build · $0 one-time · $0 LLM running** (browser E2E deferred to end-of-chunks migration pass)

---

## Feature 4: AI Search Health Audit (GEO Audit)

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-07-19 | Migration + types + crawl seam (Playwright-ready) + sitemap discovery | 3 h | $0 (in-house) | $0 |
| 2026-07-19 | Rule engine: 5 dimension scorers + rule registry (PRD copy) + 16-bot robots parser + llms.txt generator | 4 h | $0 | $0 — deterministic |
| 2026-07-19 | Embeddings helper + Entity Check (Haiku) + cannibalization detector | 2.5 h | $0 | ~$0.028/audit (10 entity checks + embeddings) |
| 2026-07-19 | Runner (exec summary, priority/confidence, graceful degrade) + 4 API routes + onboarding hook | 3 h | $0 | $0 |
| 2026-07-19 | Site Health + Issues panels + nav + CSS | 3 h | $0 | $0 |
| 2026-07-19 | Verification (fixtures + live run on beminimalist.co) + packaging | 1.5 h | $0 | $0 |

**Feature subtotal: ~17 h build · $0 one-time · ~$0.03 per audit running** (came in well under the 29–37 h estimate — chunks 1–2 utilities reused heavily)

---

## Feature 5: Recommendation Engine + Scorecards (the keystone)

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-07-20 | Shared workspace-data loader + refactor of 2 routes | 1.5 h | $0 (in-house) | $0 |
| 2026-07-20 | Opportunities migration + store (dedup/rank/status/weekly quota/critical override/blocked-by) | 3.5 h | $0 | $0 |
| 2026-07-20 | 5 detectors + 8-rec-type registry + spec-exact impact formulas + fixtures | 4 h | $0 | $0 — fully deterministic |
| 2026-07-20 | 3 API routes + refresh orchestrator + cron piggyback | 2 h | $0 | $0 |
| 2026-07-20 | OpportunitiesPanel (PRD: exec summary, opportunity score, quick wins, filters/search, scorecards, quota meter, brief slot) + CSS + nav | 4 h | $0 | $0 |
| 2026-07-20 | Verification (fixtures, smoke, screenshot) + packaging | 1.5 h | $0 | $0 |

**Feature subtotal: ~16.5 h build · $0 one-time · $0 running** (est. was 29–31 h; prior-chunk reuse again) — Brief Generator deferred to its own chunk (~$0.015/brief when built)

---

## Feature 6: Brief Generator + Brand Kit

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-07-21 | Migration + generate-text (prompt caching + stop_reason) | 2 h | $0 (in-house) | — |
| 2026-07-21 | Boilerplate (2K-token cache floor) + structured Brand Kit + validation + generator (caps, truncation retry, cost cap, refund) | 3.5 h | $0 | ~$0.009–0.02/brief (Sonnet, 90% input cached) |
| 2026-07-21 | Brief + Brand Kit API routes | 1 h | $0 | — |
| 2026-07-21 | Panel: brief UX (context summary, Brand Kit badge, Copy, Regenerate) + Brand Kit form card | 3 h | $0 | — |
| 2026-07-21 | Verification incl. LIVE Sonnet test (cache hit confirmed) + packaging | 1.5 h | ~$0.05 test spend | — |

**Feature subtotal: ~11 h build · ~$0.05 one-time · ~$0.35–0.50/brand/month running** (7 briefs/wk typical; hard cap $2/workspace/month)

---

---

## Feature 7: AI Insights Tab + GA4

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-07-22 | insights lib (presence score, 3 rollups, what-changed) + fixtures | 3 h | $0 (in-house) | $0 — pure computation |
| 2026-07-22 | GA4 module (JWT service-account auth, runReport, source registry) + migration | 2.5 h | $0 | $0 — GA4 Data API free tier |
| 2026-07-22 | 2 API routes (insights, ga4 connect w/ live validation + 30-min cache) | 1.5 h | $0 | $0 |
| 2026-07-22 | InsightsPanel (exec summary, GA4 card, 3 insight cards, unlock states) + nav + CSS | 3 h | $0 | $0 |
| 2026-07-22 | Verification (fixtures + smoke + screenshot) + packaging | 1.5 h | $0 | $0 |

**Feature subtotal: ~11.5 h build · $0 one-time · $0 running** (live GA4 E2E awaits service-account setup)

---

## Feature 8: Billing + Packaging (Stripe + Entitlements)

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-07-23 | Entitlements migration (raw-status/access-state, grace, webhook idempotency table) + access mapping lib | 3 h | $0 (in-house) | $0 |
| 2026-07-23 | Stripe lib (raw fetch, timing-safe signatures, checkout/portal, config validator) | 3 h | $0 | Stripe fees as COGS: 2.9%+30¢ intl / ~2% India per transaction |
| 2026-07-23 | 4 API routes + requireEntitlement wiring (5 compute routes + cron skip) + plan source switch | 3.5 h | $0 | $0 |
| 2026-07-23 | BillingPanel + PaywallGate + nav + CSS | 3 h | $0 | $0 |
| 2026-07-23 | Verification (20/20 fixtures) + Stripe setup guide + manual-trial SQL + packaging | 2 h | $0 | $0 |

| 2026-12-05 | Free trial (2 scans: onboarding + day-7 re-check), read-only dashboard with plan card, onboarding-AI guard | Not measured | $0 | **New COGS per trial signup: 2 scans.** ~$0.40 per scan on Standard engines (2026-11-19 research note) → **~$0.80 per trial user**; ~$1.75 per scan with grounded Claude or API fallbacks → worst case **~$3.50**. Onboarding suggestions unchanged (~$0.03–0.05). No other AI for unpaid workspaces. |
| 2026-12-05 | Razorpay provider (subscriptions, webhook, cancel), payment ledger, provider-aware sync; migration `20261205120000` (not applied) | Not measured | $0 | Razorpay fees as COGS: ~2% per domestic transaction + GST (approximate, check the Razorpay account's rate card). Ledger storage negligible. |

**Feature subtotal: ~14.5 h build plus unmeasured 2026-12-05 work · $0 one-time · Stripe + Razorpay transaction fees · ~$0.80 per trial signup (2 free scans)** (live test-mode E2E awaits Stripe and Razorpay account setup)

---

## Feature 9: Tasks Workflow + Visibility Trend (Attribution ⭐)

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-07-19 | Migration (tasks + attribution_snapshots + task_events) + dual-status store (ship-time freeze, event log, lifecycle sweep) | 5 h | $0 (in-house) | $0 |
| 2026-07-19 | Attribution lib (baseline capture, atomic cron claim, weighted pp trend w/ weight floor, confidence ladder, overlap detection, recheck) | 5 h | $0 | $0 — pure computation, no LLM |
| 2026-07-19 | API route (derived fields, validation) + cron wiring + scorecard Fixed hook | 2 h | $0 | $0 |
| 2026-07-19 | TasksPanel (summaries, lifecycle, trend cards w/ locked non-causal copy) + nav unstub + CSS | 3.5 h | $0 | $0 |
| 2026-07-19 | Verification (43/43 fixtures, screenshot) + packaging | 1.5 h | $0 | $0 |

**Feature subtotal: ~17 h build · $0 one-time · $0 running** (real-data E2E joins the end-of-chunks migration pass)

---

## Feature 10: Prompt Intelligence (Discovery + Competitor Mining)

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-07-19 | Migration (runs w/ run keys + candidates w/ two-score lifecycle + cache) + volume seam + scoring/dedup/quality libs | 5 h | $0 (in-house) | $0 |
| 2026-07-19 | Sources (Autocomplete/Trends/Reddit-OAuth/Haiku, cachedFetch w/ stale fallback + health) + batched Haiku classification w/ heuristic fallback | 4 h | $0 | ~$0.01/run (brainstorm + classification) |
| 2026-07-19 | Mining: citation reverse-lookup (evidence rules) + SSRF-hardened competitor scrape | 3.5 h | $0 | $0.02–0.05 per on-demand scrape |
| 2026-07-19 | Runner (run keys, transactional claim, queued onboarding, weekly jitter) + API (error taxonomy, idempotent approve) + cron/onboarding wiring | 3.5 h | $0 | ~$0.001 embeddings/run |
| 2026-07-19 | PromptResearchPanel + nav + CSS | 3 h | $0 | $0 |
| 2026-07-19 | Verification (68/68 fixtures, live smoke incl. Haiku, screenshot) + packaging | 1.5 h | ~$0.02 test spend | — |

**Feature subtotal: ~20.5 h build · ~$0.02 one-time · ≈$0.05–0.08/brand/month running** (weekly run ~$0.01 + embeddings + occasional scrapes; Google/Trends/Reddit sources $0; MCC volume anchor deferred — seam ready)

---

## Scan v3 reliability fixes — 2026-09-07 via Codex

| Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|
| Recovery, paid-operation journal, atomic budget admission, security fixes and local verification | Not measured | $0 real scan spend; Codex usage not measured | Journal storage and recovery analysis overhead unmeasured; reconcile in Supabase branch test |

**Fix-phase subtotal:** $0 real scan spend; effort and Codex credits unmeasured. Conservative reservations control admission; they are not actual billed costs. No change to customer prices. The proposed ~$6.50 paid test budget has not been spent in this phase.

## Grand total (recalculate after every feature)

| | Build effort | One-time cost | Running cost |
|---|---|---|---|
| Onboarding | 25–34 h | $0 | ~$0.03–0.05 / onboarding |
| Competitor Analysis | ~11 h | $0 | $0 |
| Sources & Citations | ~11.5 h | $0 | $0 LLM (capped cached page fetches) |
| AI Search Health Audit | ~17 h | $0 | ~$0.03 / audit |
| Recommendation Engine + Scorecards | ~16.5 h | $0 | $0 |
| Brief Generator + Brand Kit | ~11 h | ~$0.05 | ~$0.35–0.50 / brand / month |
| AI Insights + GA4 | ~11.5 h | $0 | $0 |
| Billing + Packaging (+ free trial, Razorpay, ledger 2026-12-05) | ~14.5 h + unmeasured | $0 | Stripe fees (2.9%+30¢ / ~2% India) + Razorpay ~2% + ~$0.80 per trial signup (2 free scans; worst ~$3.50) |
| Tasks + Visibility Trend ⭐ | ~17 h | $0 | $0 |
| Prompt Intelligence (Discovery) | ~20.5 h | ~$0.02 | ≈$0.05–0.08 / brand / month |
| Scan v3 reliability fixes | Not measured | $0 real scans; Codex usage unmeasured | Incremental storage/recovery cost pending measurement |
| Dry-run command center | ~3.5 h | $0 | $0 (replacements are paid at on-demand rates, shown before confirm) |
| Dashboard cleanup | ~3 h | $0 | $0 |
| Collector test + onboarding cap (2026-09-26) | ~4.5 h | $0.92 | Gemini on Bright Data lowers variable cost |
| Gemini to Bright Data + app URL move (2026-09-27) | ~1.5 h | ~$0.003 | Gemini now ~$0.0015/answer on every scan kind vs ~$0.029 on the API |
| Dry-run schedule, status email, capture/report tools (2026-09-27) | ~3 h | $0 | Resend free tier; GitHub Actions capture ~150 min of the free 2,000/month |
| Recommendation Quality V2 support (2026-10-08) | Not measured | $0 | $0 recurring; manual public-page fixture fetches only |
| Recommendation Quality V2 engine + audit (2026-10-09) | Not measured | under ~$0.70 estimated | under ~$0.02/brand/month for cached Haiku classification; brief spend remains inside the existing $2 cap |
| **TOTAL (historical estimates; excludes unmeasured work and Features 18-25 not listed above)** | **~166–176 h plus unmeasured work** | **under ~$1.67** | **~$0.03–0.05/onboarding + ~$0.03/audit + ~$0.35–0.50/brand/mo briefs + V2 classification under ~$0.02/brand/mo + Stripe/Razorpay fees + ~$0.80/trial signup** |

## Reference — per-brand running economics (from master spec)

| Tier | Revenue/mo | Cost/mo | Margin |
|---|---|---|---|
| Standard (1 brand) | $29 | $5.50 | 81% |
| Pro (1 brand) | $59 | $15 | 75% |
| Studio (5 brands) | $149 | $75 | 50% |
| Agency (10 brands) | $299 | $150 | 50% |


## Design-system + section redesign pass (2026-07-26 → 27)
- Infra cost: ₹0 — all features built on existing scan data and GA4 integration.
- LLM cost delta: scan analysis max_tokens 400→900 (richer per-competitor extraction):
  ≈ +500 output tokens × 40 answers ≈ 20k tokens/scan ≈ $0.01-0.02/scan on current mix.
- Migrations: daily_kpi_snapshots, competitor_details, tasks quick-create (no storage
  cost at current scale).
- Deferred (costed) features logged in docs/V2_Parking_Lot.md: movement charts/alerts
  (V1.5, snapshot infra), competitor content crawling (V1.5, crawler infra), gap
  simulator (V1.5), predictive citation score (V2).

| 2026-07-28 | Prompts Portfolio + Swap Advisor | $0 (LLM tokens only, existing data reused; no new services) |
| 2026-07-28 | Site Health full treatment | $0 (reuses existing audit runner; no new services) |
| 2026-07-28 | Workspace hub (Brand/Team/Billing/Integrations) + security hardening | $0 (no new services; 1 migration) |
| 2026-07-28 | Onboarding redesign (8b system, progressive reveal, a11y) | $0 (no new services) |
| 2026-08-02 | Goal routing + skip-ahead + public /ai-readiness (static, rate-limited) | $0 running (bandwidth only; no LLM in public checks) |
| 2026-08-03 | Final fixes batch (live feed, honest onboarding, banners, ultrawide, breakdown strip) | $0 running (feed rows are transient; no new LLM calls) |
| 2026-08-09 | /ai-readiness lead gate + move into (marketing) + both themes | $0 running (still zero LLM; bandwidth only) |

---

## Feature 15: Free AI Readiness check — lead gate (2026-08-09)

The public `/ai-readiness` check was built 2026-08-02 but never linked from anywhere. This
session made it the site's top-of-funnel entry point and put an email gate on the findings.

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-08-09 | Email gate: score + verdict shown immediately, findings blurred behind name + email, unlock posts to `/api/demo-request` with new `ai_readiness` source carrying the score | 2 h | $0 | $0 |
| 2026-08-09 | Moved route into `(marketing)` group (URL unchanged), site chrome, re-tokenised 374-line stylesheet from dashboard tokens to site tokens so both themes work | 3 h | $0 | $0 |
| 2026-08-09 | Fixed duplicate-email metadata overwrite in `/api/demo-request` — repeat requests now append to a `requests[]` history instead of destroying the earlier one | 1.5 h | $0 | $0 |
| 2026-08-09 | Nav/footer/sitemap wiring, privacy disclosure for the new email capture, honesty fixes to "nothing is stored" copy | 1 h | $0 | $0 |
| 2026-08-09 | Verification: live scans, SSRF + rate-limit + validation probes, both themes, mobile/desktop/ultrawide, contrast audit (2 real bugs found and fixed) | 2 h | $0 | $0 |

**Feature subtotal: ~9.5 h build · $0 one-time · $0 running**

**Why $0 running:** the check makes plain HTTP fetches of up to 5 public pages and queries no
AI model. Cost is bandwidth plus serverless compute — pennies per thousand checks. This is the
deliberate split from the deep scan (`/first-scan`), which costs ~$0.30–0.50 per run and stays
manual and one-per-domain. See [[Cost Economics]].

| 2026-08-09 | Hardening: shared rate-limit migration applied + wired into both public endpoints, advisor-flagged grant fixed (service_role only), nav backdrop-filter root-caused (lightningcss webkit-only output; browserslist added), full stress pass (concurrency, restart-persistence, hostile payloads, 52-URL crawl) | 2.5 h | $0 | $0 (one tiny Postgres table, self-pruning; one RPC per public form/scan request — negligible) |

**Feature subtotal (updated): ~12 h build · $0 one-time · $0 running**

---

## Feature 16: ClayHog-teardown exploits + UI steals (2026-08-10)

Three structural exploits of confirmed ClayHog weaknesses plus two approved UI patterns,
all from the 2026-08-09 competitive teardown. Branch `feature/clayhog-exploits`.

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-08-10 | Market-aware onboarding: required "Where are your customers?" select, stored in `brand_profiles.metadata` (no migration), injected into competitor + prompt suggestion LLM context | 2 h | $0 | ~$0 (adds one line to two existing LLM calls) |
| 2026-08-10 | Brand-sanity net (`lib/brand-sanity.ts` + 3 test suites): generic-term lexicon + name↔domain coherence, applied in onboarding suggestions and detected-brand derivation | 1.5 h | $0 | $0 (pure deterministic code) |
| 2026-08-10 | Invisible-prompt callout with "See what to fix →" into Recommendations (`YourPromptsPanel` + tokens-only CSS) | 1 h | $0 | $0 |
| 2026-08-10 | Narrated loaders (`NarratedLoading.tsx`) on Run-now scan + brief generation | 1 h | $0 | $0 |
| 2026-08-10 | Topic filter shows real per-topic visibility % (null ≠ zero) | 0.5 h | $0 | $0 |
| 2026-08-10 | Brand-voice pass: em dashes stripped from all user-facing copy + banned in 5 LLM generation prompts; loading circles replaced with rotating Adein C mark | 1 h | $0 | $0 |

**Feature subtotal: ~6 h build · $0 one-time · ~$0 running**

**Why ~$0 running:** everything is deterministic client/server code except the market line,
which adds a few dozen tokens to two LLM calls that already run once per onboarding.

---

## Feature 17: Fix batch 2026-08-15/16 — adversarial-verify cleanup

29 confirmed findings from the 71-finding adversarial verification of the 12-item fix
batch (branch `fix/batch-2026-08-15`). All 10 HIGH + 6 batch-regression MEDIUMs fixed;
gates green (tsc, 13/13 tests, build).

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-08-16 | Quadrant rebuilt on sample-window composites (one metric per axis, null over fabricated 0, distinct-prompt caption, all-engine position strength) | 1.5 h | $0 | $0 |
| 2026-08-16 | First-scan-free race closed: claim via `running` scans row + optimistic lock; `persistScanResult` running→children→completed ordering | 1.5 h | $0 | $0 |
| 2026-08-16 | Discovery queue consumer restored: vercel.json daily cron + GET/CRON_SECRET support on collect-samples | 0.5 h | $0 | ~$0 (one cron/day; LLM spend only when runs are due) |
| 2026-08-16 | AA-safe `--btn-primary-*` tokens (auth + dashboard primary buttons, 6.2–7.7:1); OverviewPanel null-score honesty; kickoff evidence-gating | 1.5 h | $0 | $0 |
| 2026-08-16 | Scoring denominators unified (per-platform stored score, matrix competitor cells); discovery manual run entitlement-gated | 1 h | $0 | $0 |

**Feature subtotal: ~6 h build · $0 one-time · ~$0 running**


---

## Feature 18: Four-engine cost benchmark (2026-09-06)

Neutral harness, not product code. 360 answers + 360 Haiku analyses. Report and raw data in
`dry-run/cost-probe/2026-09-06-full/`. Prices verified 2026-09-06 in `dry-run/cost-probe/prices.json`.

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-09-06 | Key setup dialog `scripts/set-env-key.sh`, 4 engine keys installed, one-call key check | 0.5 h | ~$0.05 | $0 |
| 2026-09-06 | Cost probe harness (`run.mjs`, `report.mjs`, 30-prompt set), pilot + full run + analysis | 2 h | **$6.57** (calc.; ~$5.20 cash after Gemini free grounding) | $0 |

**Measured per-answer cost incl. analysis:** ChatGPT $0.0364 · Claude $0.0084 · Perplexity $0.0068 · Gemini $0.0214 · **four engines $0.073**.
**Per brand per month, LLM only:** Standard ~$9.52 (130 answers/engine) · Pro ~$43.80 (600 answers/engine).
Supersedes the cold-start assumptions in the scan-redesign handoff (~$4.50 Standard) and the
stale margin table above; Stripe fee for an India account on foreign cards is ~5.9%, not 2.9%.
| 2026-09-06 | Downgrade test: 4 variant runs (450 answers + analyses), 2 reviewer agents, `DOWNGRADE.md` | 1.5 h | **~$6.50** (incl. ~$0.50 wasted on a mislabelled duplicate Sonnet run) | $0 |
| 2026-09-06 | Bright Data collector: vendor verification, key dialog, 1-prompt check, 90-answer pilot (`bd-run.mjs`), Haiku analysis, 2 research agents | 2 h | **$0.27** (collector $0 on free tier; $0.135 at list) | $0.0015/record after 5k free/month |
| 2026-09-07 | Scan v3 step 0: Bright Data dataset ids (Perplexity, Gemini, Copilot, AI Mode) from the marketplace, 2-prompt schema pilots on 4 collector engines (country IN), grounded Claude `max_uses` 1 measurement (3 answers) | 1 h | **~$0.15** (collector $0 on free tier; Claude ~$0.14) | grounded Claude ~$0.045 direct / ~$0.027 batch per answer |
| 2026-09-07 | Scan v3 build (agent-driven): migration, `lib/visibility/v3/**` (request builder, 4 API adapters + Claude batches, collector + webhook, analysis, stores, worker, scheduler, tick, budgets, canary, shadow, alerts, read model), routes, dashboard UI, legacy scan path deleted, 171 tests, calibration harness | ~9 h wall (8 build agents) | $0 (in-house; no paid calls in tests) | unchanged until rollout |
| 2026-09-07 | Scan v3 round-1 adversarial reviews (logic, UI + honesty, security), findings recorded in the vault, fixes pending | ~1 h wall (3 review agents) | $0 | $0 |

**Scan v3 subtotal so far: ~11 h wall · ~$0.15 one-time · running cost per plan to be reconciled in the stress test (step 13) against the COGS model ($4.21 Standard, $32.94 Pro).**


## Scan v3 verification — 2026-09-07 (Codex)

Free local Supabase: all 29 migrations and 10 database/security/recovery scenarios passed; no hosted branch, upgrade or production migration. Infrastructure cost: $0. No agents. Real tests use two Standard-plus-Claude accounts (IN and US), seven prompts each and accelerated scheduled slices.

Estimated vendor spend as of 2026-09-07T18:16:25.953Z: **$2.4405** from the operation/token ledger, across 107 stored answer rows. This is not an invoice or confirmed cash charge. Existing vendor credits used. Four uncertain collector submissions retain a combined $0.006 reservation; the current Bright Data token cannot read billing (403). The 20% actual-billing reconciliation gate is still pending. See `dry-run/scan-v3-verification/REPORT.md` for final results.

| 2026-09-08 | Founder-requested Minimalist India quick test: seven prompts × four APIs, 28/28 completed, no errors | not separately timed | $0.7121 estimated vendor usage | $0 local infrastructure |


## Feature 19: Scoring and publication rebuild (2026-09-08)

The ten changes from the scan-rebuild ruling: brand-evidence detection, the mention-rate
visibility formula, the prominence index, prominence smoothing, scheduled publication with a
verification hold, cautious change reporting, two-decimal display, fresh-check isolation and a
traceable dashboard. Branch `feature/scoring-v3`, cut from `scan-rebuilt`.

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-09-08 | Brand-evidence gate (`analysis/evidence.ts`), competitor alias parity, position from gate-cleared spans only, `ANALYSIS_VERSION` bump so historical rows are preserved | ~1 h | $0 | $0 (no extra vendor calls; the gate runs on stored text) |
| 2026-09-08 | Visibility and prominence (`v3/metrics.ts`), publication state machine and change reporting (`v3/publication.ts`), fixed confidence margins removed | ~1 h | $0 | $0 |
| 2026-09-08 | Migration `20260908120000_visibility_published_headlines.sql`, headline store, fresh-check isolation column, fresh replay + upgrade path tested locally | ~1 h | $0 | negligible: 2 small tables, roughly one row per workspace per publication (~52 rows/workspace/year on Standard) |
| 2026-09-08 | Dashboard: metric toggle card, fresh-check panel, mention-evidence drill-down, two decimals, methodology tab rewrite | ~1.5 h | $0 | $0 |
| 2026-09-08 | Publication step in the tick, bounded to 72 h / 2000 rows | ~0.5 h | $0 | one extra bounded query per 5-minute tick; no vendor cost |
| 2026-09-08 | Adversarial review pass (2 agents, single round by founder instruction) | ~0.5 h wall | $0 | $0 |

**Feature 19 subtotal: ~5.5 h · $0 one-time · no change to per-answer vendor cost.**

Nothing in this feature changes how many answers are generated, so the per-plan LLM running cost
is unchanged: Standard ~$9.52 and Pro ~$43.80 per brand per month at the 2026-09-06 measured rates.

**Not included and not yet spent:** the focused validation test (Minimalist, 40 unbranded discovery
prompts, 4 engines, 3 rounds, 480 answers, 500 generation-attempt ceiling). At the measured
four-engine rate of $0.073 per answer including analysis, that is **~$35.04 for 480 answers and
~$36.50 at the 500-attempt ceiling**. This needs founder budget approval before it is run, and it
is a separate line from the full Pro-scale dry run that follows it.


## Feature 20: Dry-run command center (2026-09-12)

Operator-only `/admin` panel and two-page brand report for the 10-brand dry run. Temporary tooling,
light verification by founder instruction. Branch `feature/dry-run-command-center`.

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-09-12 | Migration 32 (`visibility_admin_controls`): settings, action log, per-brand pause/cap columns, spend aggregate, reserve RPC with cap | ~0.5 h | $0 | negligible: two tiny tables, one row per operator action |
| 2026-09-12 | Pipeline hooks (`admin-controls.ts`; scheduler, tick, on-demand, paid-work) | ~0.5 h | $0 | one extra `brand_profiles` read per reservation and per queued run per tick; no vendor cost |
| 2026-09-12 | Panel pages, action API, brand detail, replacement estimate, sweep | ~1.5 h | $0 | $0 (server-rendered on demand, operator traffic only) |
| 2026-09-12 | Two-page brand report (print to PDF, no library) | ~0.5 h | $0 | $0 |
| 2026-09-12 | Gates: tsc, tests, lint, build, local migration replay; isolation review agent | ~0.5 h | $0 | $0 |

**Feature 20 subtotal: ~3.5 h · $0 one-time · no change to per-answer vendor cost.**

Replacement answers requested from the panel are paid work at the measured on-demand rates
(ChatGPT $0.0364 via the OpenAI API, Gemini $0.0225, Perplexity $0.0053, Claude $0.052, plus
~$0.002 analysis per answer); the panel shows the estimate before each request.


## Feature 21: Dashboard cleanup (2026-09-12)

Founder-directed visual pass on the customer dashboard, reviewed on localhost, live on `main` at
`aa3fe9f`.

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-09-12 | Flat sidebar with the brand switcher and a spinning mark; tab strips, helper text, emoji and banners removed | ~1.5 h | $0 | $0 |
| 2026-09-12 | Type scale (headings -10%, large -10% again), readable subtitles, floating panel depth, website-matched light palette | ~1 h | $0 | $0 |
| 2026-09-12 | Launch orbit on 3 rings with all 5 nodes; sweep and pulse re-centred | ~0.5 h | $0 | $0 |

**Feature 21 subtotal: ~3 h · $0 one-time · no running cost.**


## Feature 22: One visibility formula everywhere (2026-09-14)

The old 50/30/20 composite removed from every surface; mention rate is the only visibility number.
Branch `fix/scan-based-visibility`, not pushed.

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-09-14 | Aggregator returns mention rate; composite, weights, presence blend, per-prompt blend and weights strip removed; legacy path reads stored mention rate; attribution version stamp | ~1.5 h | $0 | $0: pure computation, fewer operations than the composite |
| 2026-09-14 | Round-1 review fixes: notification bell, Go API service composite | ~0.5 h | $0 | $0 |
| 2026-09-14 | Scope hardening and dashboard clarification: invariant tests, exact publication cohort wiring (pending migration), citation/Brand Battle/Fresh Check cleanup, Go null handling; TypeScript, 411 tests, Go tests, lint and build | ~2 h | $0 | $0: stored-data reads only, no vendor calls |

| 2026-09-14 | Shared reporting scope: one answer set for Overview, Visibility page, leaderboards, Competitors and Insights; read-only Dot & Key verification | ~2 h | $0 | one or two extra stored-answer reads per Competitors / Insights load (published period and the one before it); no vendor calls |

**Feature 22 subtotal: ~6 h · $0 one-time · no material running cost, no vendor calls.**


## Feature 23: Dashboard redesign, all ten sections (2026-09-21)

Presentation rebuild of Overview, Prompts, Visibility, Mentions, Competitors, Traffic, Sources, Recommendations, Tasks and Site Health. Branch `feat/dashboard-redesign`, not pushed.

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-09-21 | Ten section rebuilds on the shared `.rd` tokens and components, per-section states, drawers; Sources prior-window read-only field | ~14 h | $0 | $0: no new vendor calls; the Sources route reads one wider window of stored answers per load, and Recommendations reads the existing prompt portfolio once |
| 2026-09-21 | Verification: type-check, lint, 411 tests, build, browser check in both themes | ~2 h | $0 | $0 |

**Feature 23 subtotal: ~16 h · $0 one-time · no new variable cost.**


## Feature 24: Shell restyle and My profile (2026-09-22)

Sidebar and top bar on the redesign system, profile menu, My profile page (change email and password via Supabase Auth). Branch `feat/dashboard-redesign`, not pushed.

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-09-22 | Shell restyle, sidebar simplification, profile menu, Workspace tab cleanup, engine status move, My profile page | ~5 h | $0 | $0: Supabase Auth is already in use; a confirmation email per email change is one auth email, no new service |

**Feature 24 subtotal: ~5 h · $0 one-time · no new variable cost.**

## Feature 25: Faster scans and live engine cards (2026-09-24)

Engines in one scan run side by side; Claude and Gemini send more prompts at once; Overview engine cards update as each engine finishes. **Live in production since 2026-09-26 (`main` = `1d83c24`, together with the onboarding prompt cap 20 -> 25).**

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-09-24 | Parallel engines, per-engine concurrency defaults, live engine cards, two review rounds | ~4 h | $0 | $0 per scan: same prompts, same engines, same calls. Two or three extra dashboard reads per Run Now (one per finished engine). Measured baseline fresh check on Dot & Key: $1.72 |

**Feature 25 subtotal: ~4 h · $0 one-time · no new variable cost.**

## Feature 26: Collector test, Gemini and Perplexity (2026-09-26)

Same 20 Dot & Key prompts through the API, Bright Data and Oxylabs; API 1 run, collectors up to 4 runs with a 5-minute cap. Results in `dry-run/cost-probe/2026-09-26-collector-vs-api/analysis.md`.

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-09-26 | Test scripts, runs, two script fixes, analysis | ~4 h | **$0.92** paid scans (APIs ~$0.72, Bright Data and Oxylabs ~$0.20); ~140 Oxylabs results used | Decision saves money: Gemini via Bright Data ~$0.0015 per answer vs ~$0.029 on the API, about $3.57 less per Standard brand per month (30 prompts, weekly) |
| 2026-09-26 | Onboarding prompt cap 20 -> 25 (all plans) | <0.5 h | $0 | First scan for a new brand can include up to 25% more prompts |

**Feature 26 subtotal: ~4.5 h · $0.92 one-time · lowers variable cost once Gemini moves to Bright Data.**



## Feature 27: Recommendation Grounding V1 (2026-10-07)

Recommendations are checked against the customer's own site, product pages and scan data before they ship (plan: `docs/Feature Plans/2026-10-07 Recommendation Grounding V1.pdf`, note: `docs/brain/02-features/Recommendation Grounding.md`). Branch `feature/rec-grounding-v1`, **not merged, not deployed, migration not applied**.

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-10-07 | Site inventory, matching, page checks, metric, validator, held status, product facts, brief claim check, admin view, preview script, 35 tests, two adversarial rounds | ~14 h | **~$0.20** test spend (Haiku fact extractions ~$0.01 each x ~8, three Sonnet briefs ~$0.02 each, embeddings < $0.01) | Inventory + page checks: $0 (plain fetch, 7-day cache; measured 8 to 17 s per brand on a cold build). Product facts: ~$0.01 per extraction, only when /features or /pricing changes, so ~$0.01 to $0.04 per brand per month. Briefs: about +$0.002 each (fact list in the prompt) and retries now counted against the existing $2/workspace/month cap. Overlap embeddings: < $0.001 per refresh |
| 2026-10-08 | Public-crawler release hardening: same-host/robots policy on every redirect and discovery request, 429 pause, all crawler callers migrated, regression tests | ~1 h | $0 | $0; policy checks are local and do not add requests |

**Feature 27 subtotal: ~15 h · ~$0.20 one-time · under $0.10 per brand per month.** No new vendors or keys.

## Feature 28: Recommendation Quality V2 support (2026-10-08)

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-10-08 | Retailer registry, sales-channel storage and UI, admin held-reason display, read-only fixture exporter, Dot & Key production investigation, tests and documentation | Not time-tracked | $0; read-only queries and public page fetches only | $0 for storage and validation. Fixture exports make up to 25 robots-compliant public page fetches per active brand when run manually; no paid LLM calls |

**Feature 28 subtotal: effort unmeasured · $0 one-time · $0 recurring.** Migration not applied and the exporter is manual only.

## Feature 29: Recommendation Quality V2 engine (2026-10-08 to 2026-10-09)

Work cards from buyer intent, content-based reading of cited pages, ownership rules, Early-signal reasons, observations, Start here, fresh-start script. Note: `docs/brain/02-features/Recommendation Quality V2.md`. Branch `feature/rec-quality-v1`, **uncommitted, not deployed, migrations not applied**.

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-10-09 | Rounds 8 to 10 of the 8-brand read-only audit, matching fixes, 28 regression tests, dashboard (Start here, observations, incomplete notice), work-card briefs, fresh-start preview, Codex branch brought in | Not time-tracked | **Under ~$0.70** test spend, estimated, not metered: preview runs never save the page cache, so each run re-asks Haiku for pages the rules cannot type (at most 25 per brand) | Cited-page reads: $0 (plain fetch, robots-compliant, shared 30-day cache). Haiku page classification (Haiku 4.5, ~600 input + ~15 output tokens, about $0.0007 per page) only when the rules cannot decide, cached 30 days across all brands: estimated under $0.02 per brand per month. Not yet logged to `llm_spend_events` |
| 2026-10-09 | CTO/security audit: concern-collection routing, no-hold defense and legacy conversion, brief locking and fail-closed cap, prompt-injection and parser bounds, cron and maintenance-script race safeguards, API/UI hardening, dependency advisory fixes, added regressions | Not time-tracked | $0; local deterministic tests and package advisory queries only | No new paid calls. One small lock row per concurrently generating workspace; each brief temporarily reserves up to $0.30 in the existing ledger, then replaces it with actual usage, and remains inside the existing $2/month cap |
| 2026-10-09 | Paste-ready brief copy separated from exact-quote evidence; audience, positioning, suitability, quality and broader-plan entailment added to the existing review | Not time-tracked | $0; local tests and build only | No additional model call. The existing semantic review receives a small bounded list of exact source quotes; the five-call ceiling, $0.30 reservation and $2/workspace/month cap are unchanged |
| 2026-10-09 | Buyer-question false-positive fix, writer/reviewer alignment, number-to-fact checks and grouped-tag/disclosure regressions | Not time-tracked | $0; local tests and build only | No model call added. The writer/reviewer prompts are slightly longer; founder will run the paid regenerated brief through Claude |
| 2026-10-08 | Brief V2 release hardening: per-card recipes and stored page context, fail-closed deterministic and semantic card consistency, stale-card fingerprinting, optimistic persistence, direct API quota enforcement, UI retry/accessibility fixes, two adversarial review tracks and full gates | Not time-tracked | $0; deterministic local tests and advisory query only | Each successful draft adds up to two short Sonnet scope-review calls (300 output-token cap each), counted in the existing ledger and $2/workspace/month cap. Total paid calls are capped at five per request and the existing $0.30 conservative reservation remains above the bounded worst case |

**Feature 29 subtotal: effort unmeasured · under ~$0.70 one-time · under ~$0.02 per brand per month.** No new vendors or keys.

## Rename: ClerAEO → Adein (2026-11-10)

| Date | Work item | Build effort | One-time cost | Running cost |
|---|---|---|---|---|
| 2026-11-10 | Rename across app, marketing site, docs and skills; compatibility for the old crawler, verification and storage names; new logo files | ~5 h | $0 (in-house) | $0 |
| pending | Domains: adein.ai (main), adeinai.com (backup); the founder is buying them | none | Registrar price, to be recorded once paid (no number is assumed here) | Annual renewal, same |
| 2026-11-20 | Design system revamp (dark calm glass shell, Overview and Visibility rebuilt, legacy panels reskinned), UI only | ~1 night | $0 (in-house) | $0 (no new services, no new dependencies) |
