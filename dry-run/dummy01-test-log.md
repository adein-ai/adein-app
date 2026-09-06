# Dummy account test — dummy01 (2026-09-03)

Environment: local `next dev` (localhost:3000) against Supabase project `ycgzmcqzgkpupfjjqfbz` ("Rusty29-Pipelined's Project", the only active project — this IS the live database). Credentials in `dry-run/accounts.local.csv` (gitignored).

Baseline before test: 3 users / 3 workspaces (Minimalist, Avvatar Protein, Acme Corp), 22 scans, 384 samples, 3 entitlements. The `dummy.cleraeo.test@example.com` seed user (Acme Corp, 14 scans) is still present.

| Step | Result | Timing | Evidence |
|---|---|---|---|
| 1. `/auth?mode=signup` loads | OK, dark auth page, "Engines wired today: ChatGPT and Claude" footnote | 305 ms | dev log |
| 2. Signup with `+dummy01` Gmail alias | 200, generic "check your email" notice shown | 4.0 s server time | POST /api/auth/signup 200 |
| 3. auth.users row | created 20:56:33Z, `confirmation_sent_at` 20:56:33Z, unconfirmed | — | SQL |
| 4. Verification email click (founder, Gmail) | OK, `email_confirmed_at` 20:57:13Z — 40 s after signup; localhost:3000 callback accepted by Supabase redirect allow-list | 40 s | SQL poll |
| 5. Log in with verified account | 200, redirected to /onboarding | 2.4 s server | POST /api/auth/login 200 |
| 6. Onboarding step 1: brand "The Whole Truth", thewholetruthfoods.com, goal Brand Awareness, market India → Analyze | Profile returned: 90% confidence, industry Food & beverage, description accurate (clean-label protein brand), aliases TWT / The Whole Truth / Whole Truth Foods / Fitshit Health Solutions (parent co.) — aliases ARE populated by suggestion, contrary to the earlier vault note | 5.2 s | POST suggest-brand-profile 200 |
| 7. Competitor suggestions (auto after analyze) | 200 | 6.6 s | POST suggest-competitors 200 |

## dummy02 (2026-09-03, Dot & Key attempt 1)
- Signup 200 → founder clicked link → `email_confirmed_at` 21:34:09Z (~20 s). Founder landed on the OLD deployed site again: Supabase rejected `redirect_to` and fell back to Site URL. Diagnosis: allow-list edited on the wrong project (the active project is `ycgzmcqzgkpupfjjqfbz`, "Rusty29-Pipelined's Project"; the project named "ClerAEO" is inactive) and/or entry lacks the `/**` wildcard; Site URL itself still points at the old deployment. Run abandoned before onboarding.

## dummy03 (2026-09-03, Dot & Key full rerun)
- Marketing surface removed from the app in commit `ced03c5`; `app/page.tsx` now forwards a stray `?code=` to `/auth/callback` and routes by session state. 13 empty leftover directories under `app/(marketing)` deleted.
- Public AI-readiness audit (live cleraeoai.com API, zero LLM cost) for dotandkey.com: 69/100 grade C, Shopify, 30/30 crawlers allowed, schema 50 (Product/Offer/AggregateRating missing), citability 49, brand signals 46, no server-rendered H1.
- Signup 200 at local dev; awaiting verification click.

### dummy03 results (2026-09-04, local dev against live Supabase)
| Step | Result | Timing (server, from dev log) |
|---|---|---|
| Signup (real form) | 200 | ~3 s |
| Verification click (founder inbox) | confirmed 07:41:17Z | ~4 min human latency; landing page after the click not observed by Claude (founder to confirm it reached /onboarding), account confirmed regardless |
| Login | 200 → /onboarding | 2.8 s |
| suggest-brand-profile | 92% confidence, industry skincare, aliases "Dot and Key", "DotandKey" | 6.5 s |
| suggest-competitors | Minimalist, Deconstruct, Plum, Mamaearth, Azah, The Derma Co, Aqualogica (all real, correct market) | 8.6 s |
| suggest-prompts | 29 suggested, 20 selected, realistic Indian skincare queries | 17.8 s |
| onboarding/complete | 200, workspace slug `dot-key` | 8.1 s |
| First scan (free claim) | completed, 40 prompt results, score 93.3 (v2_1), claim row released correctly | ~70 s (07:44:10 → 07:45:20) |
| Paywall | "Subscribe to activate" gate appears immediately after the free scan (no entitlement row). Manual pilot entitlement inserted per billing/README.md (standard, 14 days) to mirror the pilot path | |
| Opportunities | empty until "Refresh opportunities" is clicked; 1 active after refresh ("3 untracked brands appearing in your prompts") | |
| Capture | 7 screenshots + 14 JSON dumps via puppeteer-core; first pass caught panels mid-load, script now waits for loading text to clear | ~60 s |

**CRITICAL FINDING: scan mention rates are primed.** `lib/llm/analysis.ts` `buildVisibilitySystemPrompt` names the target brand in the same call that generates the engine's answer ("Then analyze visibility for the target brand …"). Calibration (same 10 unbranded prompts, neutral system prompt, no brand named, same models, temp 0.3): ChatGPT 2/10 mentions vs product 9/10; Claude 8/10 vs product 10/10. Example: product scan answer to "vitamin C serum under 500 rupees" volunteers "Dot & Key typically offers … a higher price point" (counted as mentioned). Fix before the 20-brand run: generate the answer brand-blind, analyze in a second call (or a second turn), then re-run and re-calibrate. Reports built on the current metric must not be sent.
