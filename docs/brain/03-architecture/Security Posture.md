# Security Posture

Everything here was found by adversarial review and fixed. Kept as a record so the same
classes of bug get checked for again — see [[Maintenance Runbook]].

## The `safeFetch` boundary

Every outbound fetch to a user-supplied URL goes through `safeFetch`. It was **rewritten onto
node `http(s)` with the connection pinned to the pre-validated IP** — closing the DNS-rebinding
TOCTOU that `fetch()`'s independent re-resolution left open. This protects *every* consumer at
once: crawl ([[GEO Audit]]), page-check ([[Sources and Citations]]), domain verification,
competitor scrape ([[Prompt Intelligence]]).

Also enforced there:

- Private-IP and localhost blocking, redirect caps
- **Response bodies capped at 3MB** (memory DoS)
- Idle **and** total-duration timeouts (drip-feed attacks)
- Truncated bodies no longer pass as complete 200s; timeout classification preserved

Verified live: SSRF probe rejected, redirects followed safely.

## Public-site access (2026-10-08, replaces the verification gate)

Domain verification is **no longer required** to read a brand's public pages (founder decision after a competitor check: Semrush, Ahrefs, Otterly, ClayHog, Searchable and Peec read public sites without it). The guardrails instead, in `lib/net/site-access.ts`: `safeFetch` on every fetch, same host only, an identified `AdeinBot` user agent, robots.txt obeyed (own group merged, `*` fallback, wildcards via a linear glob matcher capped at 512-character rules, ordinary 4xx = allowed, 429/5xx/unreachable = paused), and small cached reads (500 sitemap URLs, about 15 pages per refresh at 2 in parallel, 30 per audit at 4). A shared URL policy is enforced on the initial request and every redirect, so redirects cannot leave the brand host or enter a robots-disallowed path. Sitemap discovery, fallback pages, Site Health, grounding, product facts, competitor discovery, llms.txt detection and the public checker all use the same policy. Verification stays as optional proof for future private-data features.

2026-11-25 audit: permissions are checked for the user agent actually sent, `AdeinBot`. A legacy `ClerAEOBot` denial is also respected, but a legacy Allow cannot override a wildcard denial for `AdeinBot`. Regression tests cover the mixed-group cases.

## Domain verification (two HIGH findings, historical)

1. **Bypass.** Verification was a boolean flag, so any path that rewrote `website_url` kept the
   proof — including re-submitting `/api/onboarding/complete`, which then fires an audit
   immediately. **Fix:** verification is bound to a host (`domain_verified_host`);
   `isDomainVerified` compares stored host against current host and **fails closed on error**.
   Onboarding also resets verification on host change (defence in depth).
2. **TOCTOU race.** `verifyDomain` wrote the flag unconditionally after slow network checks; a
   concurrent PATCH could rebind it to an unproven domain. **Fix:** the update is guarded by
   `.eq("website_url", checkedUrl)` plus a row-count check.

Proven live: switching the website URL produces `403 domain_not_verified` on audit.

## Authorization

- **Weekly scorecard opens are enforced server-side** with payload redaction, plus an API guard
  against unlocking a redacted card directly. An earlier version enforced only in the client.
- Owner/admin gate on billing routes (`lib/billing/authz.ts`).
- Timing-safe, multi-`v1` Stripe webhook signature verification; idempotency on event id.
- **RLS enabled on all 33 tables** — see [[Database Schema]].
- `harden_function_search_path` migration applied.

## Authentication (verified 2026-08-05)

`lib/auth-server.ts` once had a fallback that trusted JWT claims without signature
verification — flagged "fix before production" on 2026-07-16. **It is fixed.**
`verifyAccessToken` validates through supabase-js `getClaims()`, then additionally requires
`role === "authenticated"` and a matching issuer, and rejects otherwise. There is **no
local-decode shortcut** left in the file, and the source comments say so deliberately.
Cookies are httpOnly.

## Secrets discipline

- `.env.local` is never committed; `.env.example` documents the names only.
- This vault records **variable names only, never values** — see [[Environment and Secrets]].
- ⚠️ **Historical exposure:** API keys and passwords were pasted into Claude Code chat sessions
  during development and remain in the local transcript files. See [[Risks]] for the rotation list.

## Rate limiting

Public `/ai-readiness`: 5/hour/IP and 300/hour globally. Competitor scrape: 1 per domain per
day. `x-real-ip` is trusted as platform-set (Vercel).

## The standing practice

Every section gets an adversarial **logic/security** agent alongside the UI agent, and
findings must be fixed and re-verified in a second round before the section is done.
That practice is why this page is long — see [[Verification Standard]].

---
*Sources: `docs/UI_Fixes.md` (security sections), feature READMEs. Curated 2026-08-05.*
