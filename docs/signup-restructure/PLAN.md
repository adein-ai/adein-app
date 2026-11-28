# Signup Restructure — Master Plan

**Created:** 2026-11-20  
**Status:** In Progress  
**Scope:** E2E signup/login, Redux state, theme system, auth guard, landing → auth flow

---

## 1. Project Context (what exists today)

### Auth System
- **Provider:** Supabase Auth (email + password only, no OAuth)
- **Routes:** `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout`, `/auth/callback`
- **Client:** `lib/auth-client.ts` (apiFetch, redirectToAuth), `lib/auth-server.ts` (getRequestUser with JWT verification), `lib/auth-session.ts` (cookie-based session handling)
- **Flow:** Signup → email verification → callback → onboarding. Login → session cookie → redirect based on onboarding status
- **Dashboard guard:** Client-side only — DashboardPageInner checks `/api/workspace/me`, redirects on 401. No Next.js middleware.

### Theme System
- **Current:** React Context in `ThemeProvider.tsx`, persisted to localStorage key `adein:theme`
- **Tokens:** CSS custom properties in `dashboard.css` — `:root` (light) and `.dashboard-page[data-theme="dark"]`
- **Default:** Dark theme
- **Issue:** ThemeProvider wraps `.dashboard-page` div, theme applies only inside that wrapper

### State Management
- **Current:** No centralized state. Each component fetches its own data via `apiFetch`. No Redux, no Zustand, no global store.
- **Package.json:** No state library installed

### Landing/Root Page
- **Current `app/page.tsx`:** Server component that immediately checks auth → redirects to `/auth`, `/onboarding`, or `/app`. No landing page shown.

---

## 2. What We're Building

### 2.1 Landing Page as Default
- Root `/` shows a minimal landing/hero page with Login and Signup buttons
- No auth check at `/` — it's a public page
- Clicking Login/Signup navigates to `/auth?mode=login` or `/auth?mode=signup`
- Dashboard is only accessible via `/app` (protected)

### 2.2 E2E Signup Flow (bug-free)
1. `/auth?mode=signup` → clean, beautiful form
2. Submit → `POST /api/auth/signup` → Supabase signUp → "Check your email" notice
3. User clicks email link → `GET /auth/callback?code=...` → exchanges code → redirects to `/onboarding`
4. Onboarding completes → `/app`

**Edge cases handled:**
- Already signed in → auto-redirect
- Duplicate email → silent success (no enumeration)
- Rate limits → clear error
- Verification link expired → error with re-send option
- Network failure → specific error copy
- Password too short → client + server validation

### 2.3 E2E Login Flow
1. `/auth?mode=login` → form
2. Submit → `POST /api/auth/login` → session cookie set
3. Check workspace → redirect to `/app` or `/onboarding`
4. 401/wrong creds → clear error message

### 2.4 Redux Toolkit — Centralized State
Install `@reduxjs/toolkit` and `react-redux`. Build a modular store:

```
lib/store/
  index.ts           ← configureStore, root reducer, typed hooks
  authSlice.ts       ← user, session status, loading, error
  themeSlice.ts      ← theme preference, synced to localStorage
  # Future modules:
  workspaceSlice.ts  ← workspace data (later)
  billingSlice.ts    ← entitlements (later)
```

**Auth slice state:**
```ts
{
  user: { id, email } | null,
  status: 'idle' | 'loading' | 'authenticated' | 'unauthenticated',
  error: string | null,
  onboardingCompleted: boolean | null,
}
```

**Theme slice state:**
```ts
{
  mode: 'dark' | 'light',   // synced to localStorage
}
```

### 2.5 Auth Guard — Proper Production Level
- **Next.js Middleware** (`middleware.ts` at project root): checks auth cookie presence, redirects unauthenticated requests away from `/app/*`, `/onboarding/*`, `/admin/*`
- **Server Component guard** in `app/app/layout.tsx`: verifies the user server-side via `getRequestUser()`; if null → redirect to `/auth`
- **Client fallback** in DashboardPageInner stays as a safety net (401 → redirectToAuth)
- **Logout:** `POST /api/auth/logout` → clear server cookies + `signOutClient()` → redirect to `/` (landing), not `/auth`

### 2.6 Signup Page UI Redesign
**Philosophy:** Clean, visual, focused. Less wall-of-text, more product imagery.

**Layout (desktop):**
```
┌──────────────────────────────────┬──────────────────────┐
│                                  │                      │
│   [Visual/Product Preview]       │   Logo               │
│   Animated orbit mark            │   "Create account"   │
│   or screenshot carousel         │                      │
│                                  │   [Email field]      │
│   3 icon-led value props         │   [Password field]   │
│   (small, horizontal)            │   [Submit button]    │
│                                  │                      │
│   "Engines: ChatGPT, Gemini..." │   "Have account? →"  │
│                                  │                      │
└──────────────────────────────────┴──────────────────────┘
```

**Key changes:**
- Left panel: larger orbit animation + 3 compact icon-badges instead of text paragraphs
- Right panel: form-focused, minimal text, prominent CTA
- Mobile: stacked — form on top, brief value strip below
- Teal accent for primary actions, true black (#000000) background in dark mode (replacing warm-black #121110)

### 2.7 Theme System via Redux + localStorage
- Replace ThemeProvider's React Context with Redux `themeSlice`
- On app boot: read from `localStorage('adein:theme')` → dispatch to store
- On toggle: dispatch action → middleware writes to localStorage + sets `data-theme` on `<html>`
- **Color change:** Dark mode `--bg` from `#121110` to `#000000` (pure black). Keep teal `#138a7e` accent.
- ThemeProvider becomes a thin wrapper that reads from Redux and applies the `data-theme` attribute

---

## 3. File Changes Matrix

| File | Action | Description |
|---|---|---|
| `package.json` | MODIFY | Add `@reduxjs/toolkit`, `react-redux` |
| `lib/store/index.ts` | CREATE | Configure store, export typed hooks |
| `lib/store/authSlice.ts` | CREATE | Auth state, login/signup/logout thunks |
| `lib/store/themeSlice.ts` | CREATE | Theme mode, localStorage sync |
| `app/providers.tsx` | CREATE | Redux Provider + Theme initializer wrapper |
| `app/layout.tsx` | MODIFY | Wrap children in `<Providers>` |
| `app/page.tsx` | REWRITE | Landing page (public, no auth check) |
| `app/auth/AuthForm.tsx` | REWRITE | Clean UI, Redux-connected |
| `app/auth/page.tsx` | MODIFY | Update for new AuthForm props |
| `app/auth/styles.module.css` | REWRITE | New design system |
| `app/components/dashboard/ThemeProvider.tsx` | MODIFY | Read from Redux, apply data-theme |
| `app/app/layout.tsx` | MODIFY | Add server-side auth guard |
| `middleware.ts` | CREATE | Auth cookie check for protected routes |
| `app/dashboard.css` | MODIFY | Dark theme `--bg: #000000` |
| `app/api/auth/logout/route.ts` | MODIFY | Clear cookies more thoroughly |

---

## 4. Execution Phases

### Phase 1: Foundation (Redux + Theme)
1. Install dependencies
2. Create store structure (`lib/store/`)
3. Create Providers wrapper
4. Wire theme slice to localStorage
5. Update `dashboard.css` dark `--bg` to `#000000`
6. Update root layout

### Phase 2: Auth Guard
1. Create `middleware.ts` for route protection
2. Add server-side guard in `app/app/layout.tsx`
3. Update logout to redirect to `/` instead of `/auth`

### Phase 3: Landing Page
1. Rewrite `app/page.tsx` as public landing
2. Add hero section with Login/Signup CTAs

### Phase 4: Signup/Login UI
1. Create Redux auth slice with thunks
2. Rewrite AuthForm — clean, visual, Redux-connected
3. Test full E2E: signup → email → callback → onboarding → dashboard
4. Test: login → dashboard
5. Test: logout → landing
6. Test: unauthenticated `/app` → redirect

### Phase 5: Verification
1. Both themes tested
2. Edge cases: duplicate email, wrong password, rate limit, expired link
3. Mobile responsive
4. `npx tsc --noEmit && npm test && npm run build` all green

---

## 5. Assumptions

| # | Assumption | Rationale |
|---|---|---|
| A1 | Redux Toolkit is the state library (not Zustand/Jotai) | User explicitly requested Redux |
| A2 | Supabase Auth stays as the auth provider | Existing infra, no reason to change |
| A3 | Email+password only for now (no OAuth) | Scope control — OAuth can be added to the auth slice later |
| A4 | The landing page is a simple hero, not a full marketing site | Marketing site lives in `adein-lp-react` repo |
| A5 | Dark theme default stays, but `--bg` changes to pure black `#000000` | User request: "replace dark with black" |
| A6 | Teal accent `#138a7e` is kept | User request: "keep the current teal colour" |
| A7 | Existing dashboard components (Sidebar, Topbar, panels) are NOT touched | Scope: auth + theme + landing only |
| A8 | The auth page design is a two-column split (visual + form) on desktop | Production pattern, matches existing layout direction |

---

## 6. Decisions Log

| # | Decision | Date | Why |
|---|---|---|---|
| D1 | Use Next.js middleware for auth guard instead of only client-side redirects | 2026-11-20 | Production-grade: prevents flash of protected content, works on first request |
| D2 | Redux store in `lib/store/` not `app/store/` | 2026-11-20 | Keeps `app/` for Next.js routes only; `lib/` is the existing pattern for shared logic |
| D3 | ThemeProvider stays as a component but reads from Redux | 2026-11-20 | Backward compatible — existing dashboard code using `useDashTheme()` keeps working via a compatibility hook |
| D4 | Landing page at `/` replaces the current auth-check redirect | 2026-11-20 | User wants landing shown until explicit login/signup click |
| D5 | Logout redirects to `/` (landing) not `/auth` | 2026-11-20 | Cleaner UX — user sees the product page, can choose to log back in |
| D6 | Auth cookie check in middleware is name-presence only (not signature verification) | 2026-11-20 | Middleware runs on the edge and can't do async JWKS fetch; server-side layout does the real verification; middleware just prevents the content flash |

---

## 7. Work Tracking

| Task | Status | Notes |
|---|---|---|
| Phase 1: Redux + Theme foundation | ⬜ Not started | |
| Phase 2: Auth guard middleware | ⬜ Not started | |
| Phase 3: Landing page | ⬜ Not started | |
| Phase 4: Auth UI + Redux auth slice | ⬜ Not started | |
| Phase 5: E2E verification | ⬜ Not started | |
| Docs updated | ⬜ Not started | |

