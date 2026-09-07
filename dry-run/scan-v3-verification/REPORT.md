# Scan v3 verification report

Updated 2026-09-07T18:16:25.953Z. Branch: scan-rebuilt at 6b6d982 plus local, uncommitted corrections. **Not cleared for rollout yet.**

## Completed verification

- All 29 migrations applied to free local Supabase; 10 real database/Auth/PostgREST checks passed. See [database report](database-report.md).
- 272 automated tests passed; TypeScript and production build passed. Lint: 0 errors, 55 existing warnings. Production dependency audit: 0 known vulnerabilities. See [security report](security-report.md).
- Valid paid collector answers no longer fail solely because unused full-page HTML/transport fields exceed the retained-record cap. All four existing snapshots replay successfully; the whole-body streaming cap remains.
- Fixed v3 prompt count, uncapped citation totals, misleading no-history trend wording, period labels, and Top-3 denominator wording. Final screenshot verification remains blocked by the locked Mac.

## Real vendor tests

Separate accounts: Dot & Key / IN / en and CeraVe / US / en. Both Standard plus Claude. Seven configured prompts each (six identical neutral prompts and one brand-specific prompt). Onboarding uses all four APIs; scheduled runs use ChatGPT/Gemini collectors, Perplexity API and Claude Batch. Three accelerated scheduled dates test the scheduler's actual one-prompt daily slices. These are not a full-volume or 14-day soak test.

Stored answer rows: **107**, of which **103** are successful. Token/operation-ledger estimated spend: **$2.4405**. Infrastructure cost: **$0**. Existing vendor credits were used; this estimate is not confirmed billing.

| Market | Kind | Method | Runs | Complete | Partial | Failed | Pending |
|---|---|---|---:|---:|---:|---:|---:|
| IN | onboarding | api | 4 | 4 | 0 | 0 | 0 |
| US | onboarding | api | 4 | 3 | 1 | 0 | 0 |
| US | scheduled | browser_collector | 6 | 2 | 0 | 4 | 0 |
| US | scheduled | api | 6 | 6 | 0 | 0 | 0 |
| IN | scheduled | browser_collector | 6 | 3 | 0 | 3 | 0 |
| IN | scheduled | api | 6 | 6 | 0 | 0 | 0 |
| US | scheduled | api_fallback | 2 | 2 | 0 | 0 | 0 |
| IN | scheduled | api_fallback | 1 | 1 | 0 | 0 | 0 |
| US | on_demand | api | 4 | 4 | 0 | 0 | 0 |

Historical failures are deliberately retained:

- Initial US onboarding: one Perplexity 429, correctly reported partial. The later normal Run Now used lower test concurrency and completed all 28 answers.
- First scheduled round: three collector records rejected as oversized before the fix; their separate API fallbacks completed.
- Second scheduled round: an attempted output-field optimization did not yield job IDs. It was removed. Four $0.0015 reservations remain conservative holds; vendor inventory showed no corresponding round-two snapshots. No automatic replacement purchase was made for these uncertain submissions.

The first four collector snapshots echoed the requested IN/US country. This confirms recorded routing metadata, not a causal location experiment: different brands and stochastic answers prevent a clean country-effect conclusion. Gemini API uses a market prompt hint, not a native location parameter. No competitor roster was seeded, so target-only share figures must not be read as market leadership.

## Remaining gates

1. Live execution is finished: the final scheduled round completed 8/8 engine runs and the US Run Now completed 28/28 answers. No active runs remain.
2. Unlock the Mac for final screenshots: both brands, both themes, 1440 and ultrawide.
3. Reconcile actual vendor billing against the cost model (20% gate). Bright Data balance API returned 403 with the existing token. Ledger estimates cannot clear this gate. Reconcile the four conservative submission holds.
4. Validate a large real collector job against the 32 MB whole-snapshot cap before claiming full-volume stress coverage.
5. Hosted configuration/public webhook delivery and independent external security review remain unverified. Production migration, merge and deployment remain separate.

The founder removed the separate three-day canary observation. The next rollout stage is the founder-structured 14-day dry run after readiness, not automatically started by this report. No paid Supabase branch or upgrade was purchased, and production was not modified.

## Resume visual verification

The local app and temporary login helper were stopped after testing. Local Supabase data is retained. Once the Mac is unlocked, run `node dry-run/scan-v3-verification/local-app.mjs start` and `node dry-run/scan-v3-verification/ui-login.mjs` from the repository, then use the loopback login launcher on port 3002. Credentials are read or generated in memory; do not save them to a temporary file.
