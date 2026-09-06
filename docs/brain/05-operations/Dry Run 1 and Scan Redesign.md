# Dry Run 1 and Scan Redesign

*2026-09-04. Source of truth for what the first one-brand dry run found and what was decided about the scan methodology, cadence and pricing. The full handoff (same content, more detail) is `dry-run/HANDOFF-scan-redesign.md` at repo root; the 20-brand plan is `dry-run/PLAN-20-brand-dry-run.md`.*

## What the run proved
Real customer path works end to end (verified signup, onboarding, ~70 s first scan on 20 prompts x 2 engines, dashboard, scripted capture, 6-page PDF). Paywall appears right after the free scan; pilot path is the manual `entitlements` row. Supabase Site URL still points at the old deployment. Marketing surface removed from the product app in `ced03c5`.

## The defect
`lib/llm/analysis.ts` primes the answer with the target brand (see [[Visibility Score]] and [[System Architecture]] for the old pipeline). Calibration: ChatGPT 2/10 neutral vs 9/10 product; Claude 8/10 vs 10/10. No raw answer is stored (only `answer_summary`), citations are invented (no search), cron and retries share the path, branded prompts were mixed into the score. Every answer-derived number from the old pipeline is invalid; the Dot & Key report is DRAFT only.

## Decisions (2026-09-04)
- Two-stage pipeline: brand-blind generation, verbatim raw answer + real citations stored first, separate analysis; score version bumped, legacy rows excluded; additive migrations only.
- Shared neutral answer bank across brands, which requires a canonical prompt library per vertical (custom prompts never cached). Batch multi-brand analysis; deterministic parser before any classifier.
- Discovery Visibility (unbranded) is the score; Brand Battle (branded) is separate.
- Grounded ChatGPT, Perplexity, Gemini; Claude model-only and labelled. Verified vs model-only vs estimated must be visible.
- Standard $30, 30 prompts, weekly full scan. Pro $60, 60 prompts, full scan every 3 days + daily 5-prompt watchlist pulse + implementation mode + recommendations. Position as "daily monitoring, full scan every 3 days", never "daily scan".
- Cold-start COGS estimates (list prices): Standard ~$4.50, Pro ~$27 to $32; mature ~$4 / ~$10. Lock after the pilot logs real tokens.
- Customer timelines: signals 7 to 14 days, preliminary 14, meaningful 28, authority 60; model-only engines do not move until a model update.
- Phases A (neutral pipeline, 2 d), C (engines, 1 to 2 d), B (library + bank, 2 to 3 d), D (split + recommendations + cadence, 2 d). Dry run needs A + C, run on the Pro cadence.

## Conflicts to resolve
Quotas 20/40 in `lib/plan.ts`; sampler 2/day; budget 4500; coverage weight in scoring; 7-day windows; 5 engines hard-coded in UI; marketing "7 engines"; positioning "daily 4-engine at $29"; `answer_summary` shown as answer text. See [[Pricing and Plans]], [[Cost Economics]], [[Decision Log]].
