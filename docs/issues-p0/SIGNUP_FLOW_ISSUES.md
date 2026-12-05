# Signup & Onboarding Flow — P0/P1 Issues, Gaps & Fixes

**Last Updated:** 2026-12-06 (ISS-08 fixed locally, ISS-09 fixed; 2026-12-05: ISS-01 fixed; full gap list for the trial/payments work lives in the Claude doc "Adein — Onboarding, Free Scans & Payments: Gaps and Progress" and [[Change History]] 2026-12-05)  
**Scope:** End-to-end 3-stage signup flow (`/auth` → `/auth/callback` → `/onboarding` → `/api/onboarding/complete` → `/api/scans/run-now` → `/app`)

---

## Summary Matrix

| ID | Stage | Issue / Gap | Severity | Status | Needs Approval? |
|---|---|---|---|---|---|
| `FIX-01` | Stage 1 | Dead unmounted Redux store (`lib/store/`, `app/providers.tsx`) | P1 | **Fixed** | No |
| `FIX-02` | Stage 1 | `/auth/callback` error query params not displayed in `AuthForm` | P0 | **Fixed** | No |
| `FIX-03` | Stage 1 | Signup `emailRedirectTo` ignoring env / hardcoded `localhost:3000` fallbacks | P0 | **Fixed** | No |
| `FIX-04` | Stage 1 | `proxy.ts` redirecting `/auth/callback` when user already had a session; cookies not attached to redirect | P0 | **Fixed** | No |
| `FIX-05` | Stage 1 | Logout not clearing `httpOnly` session cookies on normal `signOut()` or error | P0 | **Fixed** | No |
| `FIX-06` | Stage 1 | Unreadable `.notice` text on dark mode + placement above divider | P0 | **Fixed** | No |
| `FIX-07` | Stage 1 | Generic 400 `"Signup could not be completed"` hiding reason + masked 429 + local dev IP rate-limit lock | P0 | **Fixed** | No |
| `FIX-08` | Stage 2 | `suggest-brand-profile` (and competitors/prompts) failing closed (`429`) via `rateLimitSharedStrict` + blocking Step 1 on LLM/fetch error | P0 | **Fixed** | No |
| `FIX-09` | Stage 2 | Onboarding goal selector was single-select only | P1 | **Fixed** | No |
| `ISS-01` | Stage 3 | First scan kickoff returns `402 subscription_required` for non-allowlisted signups | **P0** | **Fixed 2026-12-05** (free trial: onboarding scan + day-7 re-check) | Answered by founder |
| `ISS-02` | Stage 3 | `persistOnboarding()` writes across 7+ tables non-atomically without a DB transaction | **P0** | **Code + Migration Ready** *(apply migration)* | DB migration deploy |
| `ISS-03` | Stage 1 | PKCE verification fails across devices/browsers + no Resend Verification flow | **P0** | **Fixed** | No |
| `ISS-04` | Stage 1 | No Forgot Password / Reset Password flow + existing users get silent 200 on signup | **P1** | **Fixed** | No |
| `ISS-05` | Stage 2 | `salesChannels` stored in component `useState` instead of `WizardState` (wiped on refresh) | **P1** | **Fixed** | No |
| `ISS-06` | Stage 2/3 | `getUserPrimaryWorkspace()` & `/api/workspace/me` omit `goals: string[]` array | **P1** | **Fixed** | No |
| `ISS-07` | Stage 2 | If auto-complete fails after `suggest-brand-profile` fallback, Step 1 renders both unlocked `profile` AND `"Try again"` error banner | **P1** | **Fixed** | No |
| `ISS-08` | Stage 3 | `VISIBILITY_V3_ENABLED=false` (default in `.env.example`) causes `/api/scans/run-now` to return `503 scan_pipeline_disabled` | **P0** | **Fixed locally 2026-12-06** (`.env` flag on, duplicate line removed); set it in every deployed env that should scan | Ops / Env Config |
| `ISS-09` | Stage 2 | Fallback mode skips Steps 2 & 3 completely (`competitors: []`, 6 generic prompts) | **P2** | **Fixed 2026-12-06** (founder: show all 3 steps; a degraded analysis now gives an editable best-guess profile and the wizard continues) | Answered by founder |
| `ISS-10` | Repo | Unused duplicate `onboarding/` prototype directory at repo root | **P2** | **Open** | Approval before deletion |

---

## Already Fixed (Baseline)

- **`FIX-01` — Removed dead Redux store:** Deleted `lib/store/` and `app/providers.tsx` (0 imports). Auth uses `apiFetch` + Supabase cookies; theme uses `app/components/dashboard/ThemeProvider.tsx`.
- **`FIX-02` — Verification callback error display:** Added `useEffect` in `app/auth/AuthForm.tsx` to read `?error=verification_failed` / `invalid_verification_link`.
- **`FIX-03` — Env-driven auth redirect origin:** Added `lib/auth-origin.ts` (`resolveAuthRedirectOrigin`, `resolveAppOriginFromEnv`), removed hardcoded `http://localhost:3000` fallbacks in auth and `lib/billing/stripe.ts`.
- **`FIX-04` — `/auth/callback` hardening:** Excluded `/auth/callback` from `isAuthPage` in `proxy.ts`; attached `applySessionToResponse()` cookies directly onto the `NextResponse.redirect("/onboarding")` in `app/auth/callback/route.ts`.
- **`FIX-05` — Logout cookie cleanup:** Called `clearSessionCookies(response)` unconditionally in `app/api/auth/logout/route.ts`.
- **`FIX-06` — Signup notice/error UI:** Moved feedback banners below the `.switchNote` divider in `AuthForm.tsx`; updated `.notice` to `var(--ink-900)` (white on dark, black on light) and `.error` to `var(--neg-on-soft)` in `app/auth/styles.module.css`.
- **`FIX-07` — Signup error messaging & dev throttle:** Added `formatSignupError()` in `app/api/auth/signup/route.ts` (maps rate-limit, invalid email, weak password, disabled signup, SMTP errors, and `503` network/DNS failures), surfaced `serverError` for `429` in `AuthForm.tsx`, and scoped the 5/15m IP limiter to production.
- **`FIX-08` — Onboarding suggestions & Step 1 unblock:** Switched onboarding suggestion routes to `rateLimitShared`, added LLM fallbacks in `lib/onboarding-suggestions.ts`, added toast + auto-complete in `app/onboarding/page.tsx` using `window.location.assign`, and prevented `Failed to fetch` from trapping Step 1.
- **`FIX-09` — Multiselect goals:** Updated `WizardState`, `BrandStep.tsx`, `app/onboarding/page.tsx`, `app/api/onboarding/complete/route.ts`, and `lib/onboarding.ts` to support multiple goals (`goals: string[]`).

---

## Open Issues & Fixes Needed

### `ISS-01` — First Scan Kickoff Returns `402 subscription_required` for Organic Signups
- **Status:** **By Design / Awaiting Product Decision (Open Question #5)**
- **Steps to Reproduce:**
  1. Sign up with an email **not** listed in `public.dry_run_allowlist`.
  2. Complete onboarding (Step 3 → **Start My AI Visibility Scan**, or fallback auto-complete).
  3. Onboarding calls `POST /api/scans/run-now`.
- **Root Cause:**
  - `app/auth/AuthForm.tsx` promises *"Your first scan is free"*, and onboarding finishes by calling `POST /api/scans/run-now` (`app/onboarding/page.tsx`).
  - Commit `6b6d982` intentionally gated `kind === "onboarding"` behind `if (!access.active) return 402` to prevent unverified/unpaid scan cost abuse while awaiting the founder decision on a 7-day no-card trial (`docs/brain/04-decisions/Change History.md`, 2026-11-19).
- **Fix Needed:**
  - Once Open Question #5 is finalized: either allow 1 free `"onboarding"` scan per workspace without `access.active`, automatically grant a 7-day trial in `persistOnboarding()`, or update the copy on `/auth` and `/onboarding` to state that an active plan/trial is required.

---

### `ISS-02` — Non-Atomic Multi-Table Writes in `persistOnboarding()`
- **Status:** **Code + Migration Ready (Needs Supabase Migration Apply)**
- **Steps to Reproduce:**
  1. Submit `POST /api/onboarding/complete`.
  2. Fail partway through `lib/onboarding.ts` (e.g., `kb_prompts` insert fails after `kb_prompts.delete()` and `competitors` insert succeeded).
- **Root Cause:** `persistOnboarding()` executed sequential PostgREST queries (`workspaces`, `workspace_members`, `brand_profiles`, `social_profiles`, `competitors`, `kb_nodes`, `kb_prompts`, `onboarding_states`) with no transaction boundary.
- **Fix Applied:**
  - Added `supabase/migrations/20261203120000_persist_onboarding_tx.sql` defining transactional `public.persist_onboarding_tx(...)` (`security definer`, `service_role`-only).
  - Updated `persistOnboarding()` in `lib/onboarding.ts` to perform read-only checks first and invoke `persist_onboarding_tx` in one ACID transaction (gracefully falling back to sequential writes if `PGRST202` pre-migration).
- **Remaining Step:** Apply `supabase/migrations/20261203120000_persist_onboarding_tx.sql` to the target Supabase database.

---

### `ISS-03` — PKCE Email Verification Fails Cross-Device + No Resend Flow
- **Status:** **Fixed**
- **Steps to Reproduce:**
  1. Sign up on Desktop Chrome (`POST /api/auth/signup` sets `sb-*-auth-token-code-verifier` cookie on Desktop Chrome).
  2. Open the verification email on Mobile or Safari and click the link (`GET /auth/callback?code=...`).
- **Root Cause:** `@supabase/ssr` uses PKCE by default (`?code=`), which fails without the original browser's `code_verifier` cookie, and `/auth` had no Resend Verification action.
- **Fix Applied:**
  - Updated `app/auth/callback/route.ts` to also accept cross-device `?token_hash=...&type=...` via `supabase.auth.verifyOtp(...)`.
  - Added `POST /api/auth/resend` (`app/api/auth/resend/route.ts`) with production rate limiting and anti-enumeration response.
  - Added a **Resend verification email** button in `app/auth/AuthForm.tsx` on signup confirmation and `?error=verification_failed` / `invalid_verification_link`.

---

### `ISS-04` — Missing Forgot Password / Reset Flow & Silent Existing-User Signup
- **Status:** **Fixed**
- **Steps to Reproduce:**
  1. User who already has an account forgets and submits **Create account** or forgets their password on Log in.
  2. `AuthForm.tsx` had no Forgot Password or Reset Password flow.
- **Root Cause:** No `/api/auth/forgot-password`, `/api/auth/reset-password`, or `/auth/reset-password` UI existed.
- **Fix Applied:**
  - Added `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, and `app/auth/reset-password/page.tsx`.
  - Updated `app/auth/callback/route.ts` and `proxy.ts` to route `type=recovery` / `?next=/auth/reset-password` cleanly when authenticated.
  - Added **"Forgot password?"** mode and UI in `app/auth/AuthForm.tsx`.

---

### `ISS-05` — `salesChannels` Lost on Page Refresh in Onboarding Step 3
- **Status:** **Fixed**
- **Steps to Reproduce:**
  1. Advance to Onboarding Step 3 and add one or more sales channels (Amazon, Flipkart, Nykaa, etc.).
  2. Refresh the browser tab (`F5`).
  3. `WizardState` restores from `sessionStorage`, but `salesChannels` resets to `[]`.
- **Root Cause:** `salesChannels` was stored in local React `useState` in `app/onboarding/page.tsx` instead of `WizardState` (`app/onboarding/state.ts`).
- **Fix Applied:** Moved `salesChannels: SalesChannel[]` into `WizardState` (`app/onboarding/state.ts`) and wired `app/onboarding/page.tsx` to read/update `state.salesChannels`.

---

### `ISS-06` — `getUserPrimaryWorkspace()` & `/api/workspace/me` Omit `goals: string[]`
- **Status:** **Fixed**
- **Steps to Reproduce:**
  1. Select multiple goals during onboarding Step 1 and complete onboarding.
  2. Call `GET /api/workspace/me`.
- **Root Cause:** `lib/onboarding.ts` persisted `goals` into `brand_profiles.metadata` and `onboarding_states.payload`, but `getUserPrimaryWorkspace()` only parsed and returned `goal: string | null`, and `app/api/workspace/me/route.ts` did not return `goals`.
- **Fix Applied:** Updated `getUserPrimaryWorkspace()` in `lib/onboarding.ts` to extract `goals: string[]` (falling back to comma-splitting `goal`) and included `goals` in `GET /api/workspace/me`.

---

### `ISS-07` — Fallback Catch Leaves Error Banner + `"Try again"` Visible Alongside Unlocked `profile`
- **Status:** **Fixed**
- **Steps to Reproduce:**
  1. Trigger `suggest-brand-profile` fallback (`fallback: true` or fetch error).
  2. Have `completeAndRedirectToDashboard(fallbackProfile)` throw (e.g., transient error on `/api/onboarding/complete`).
- **Root Cause:** `BrandStep.tsx` rendered `{analyzeError && !analyzing ? ... : null}` independently of `profile`, so both the Step-1 `"Try again"` error block and the unlocked editable profile card appeared together.
- **Fix Applied:** Scoped the `"Try again"` error block in `app/onboarding/steps/BrandStep.tsx` to `!profile`, showed a non-blocking status note when `profile` is present, and cleared `analyzeError` when continuing.

---

### `ISS-08` — `VISIBILITY_V3_ENABLED=false` Blocks Onboarding Scan With `503`
- **Status:** Open *(Ops / Env Configuration + Code Check)*
- **Steps to Reproduce:**
  1. Run with `VISIBILITY_V3_ENABLED=false` (the default in `.env.example`) and workspace not in `VISIBILITY_CANARY_WORKSPACE_ID`.
  2. Complete onboarding → `POST /api/scans/run-now` returns `503 scan_pipeline_disabled`.
- **Root Cause:** Legacy scan path was removed; `app/api/scans/run-now/route.ts` requires `isV3EnabledForWorkspace(workspaceId)` to be true.
- **Fix Needed:**
  - Ensure `VISIBILITY_V3_ENABLED=true` is set in `.env` / production env (and consider warning in startup/health checks or surfacing a clear state instead of silent `void` kickoff error).

---

### `ISS-09` — Fallback Mode Skips Steps 2 & 3 Completely
- **Status:** Deferred / By Design *(Per prior product instruction)*
- **Details:** When `suggest-brand-profile` falls back (e.g., Anthropic low credits), `app/onboarding/page.tsx` auto-completes onboarding with `competitors: []` and 6 generic prompts and redirects to `/app` with a toast. Kept intentionally as requested; revisit once Anthropic billing/credits are funded or allow background competitor/prompt enrichment post-onboarding.

---

### `ISS-10` — Duplicate `onboarding/` Prototype Directory at Repo Root
- **Status:** Open *(Approval required before file deletion)*
- **Details:** Repo root contains an older `onboarding/` folder (`onboarding/ui/page.tsx`, `onboarding/lib/onboarding-suggestions.ts`, etc.) alongside the active Next.js App Router files in `app/onboarding/` and `lib/onboarding*.ts`. Easy to accidentally open or edit the wrong file.
- **Fix Needed:** Delete or archive `onboarding/` after user approval.
