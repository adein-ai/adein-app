# Workspace Hub

Brand · Team · Billing · Integrations. Settings pages, but they carry two things that
materially affect the product's accuracy: **aliases** and **domain verification**.

## Brand

Was a bare Brand Kit form. Now:

- **3-point readiness verdict** and editable identity (name / website / industry / description).
- **"Also known as" alias editor** and **Other domains** editor. This matters more than it
  looks: aliases drive mention detection, so **a missing alias silently undercounts the
  visibility score** — and they were previously frozen at onboarding with no UI at all.
  See [[Visibility Score]].
- **Domain ownership card** (DNS TXT + meta tag + Verify). The API existed but had **no UI
  anywhere**, while our own audit error told users to "verify in Workspace → Brand".
- Brand Kit collapses to filled/unfilled pills with "+ Edit all 8 fields" — feeds
  [[Brief Generator]].

## Team

Replaced a "coming soon" stub with the real member list (seat verdict, role, join date,
you-badge) and an **honest statement of what invites still need** (email delivery) instead of
a promise. Invites/roles/multi-brand need transactional email + invite tokens + role
enforcement → V1.5 / Studio-Agency.

## Billing

Plan verdict strip, and **usage meters replacing static limits**: prompts, weekly scorecard
opens, audits/month, briefs/month — each counted from the table that enforces the quota.
Unknown counts render "—", **never 0**. See [[Billing and Entitlements]].

## Integrations

Engine tiles driven by **real server platform state**, GA4 and Reddit cards, GA4 outage state
distinguished from "not configured", and a roadmap row (Search Console / Shopify / Slack /
Webhooks) marked honestly as **not built**.

> ⚠️ A Copilot tile was added here "matching the 'all 5 LLMs' promise" — but decision FR-2
> dropped Copilot from V1. See [[Contradictions]].

## Security fixes found here (all fixed) — see [[Security Posture]]

- **HIGH — domain-verification bypass.** Verification was a boolean, so any path that rewrote
  `website_url` kept the proof, including re-submitting onboarding (which then fires an audit).
  Fixed: verification is bound to a **host** (`domain_verified_host`), compared on use, and
  **fails closed** on error.
- **HIGH — TOCTOU race.** `verifyDomain` wrote the flag unconditionally after slow network
  checks; a concurrent PATCH could rebind it. Fixed with a guarded update + row-count check.
- **Migration ordering bug caught in round 2:** the host migration originally sorted *before*
  the migration that creates `domain_verified_at` — it would have broken every fresh database
  and stranded legacy rows. Renumbered.

## Verification

Logic+security agent 17 findings, UI agent 38 findings → all confirmed items fixed → round-2
agent 8/8 PASS plus 5 new defects found and fixed. `tsc` + 10/10 tests + `next build` green.
Live-verified in both themes; the security fix proven live (switching website → 403
`domain_not_verified` on audit).

A11y from that pass: new `--accent-on-soft` token (the old accent-on-accent-soft failed AA in
both themes), 24px chip targets + focus-visible, aria-labels on placeholder-only inputs,
`role="status"` on save/verify messages.

## Code paths

`BrandPanel.tsx` · `TeamPanel.tsx` · `BillingPanel.tsx` · `IntegrationsPanel.tsx` ·
`/api/workspace/{me,brand-kit,billing}`

---
*Sources: `docs/UI_Fixes.md` (2026-07-28 Workspace hub). Curated 2026-08-05.*


## Shell and profile changes, coded locally (2026-09-22)
- Sidebar is one uniform list: Overview (with its icon, larger and set apart), Visibility, Prompts, Competitors, Mentions, Sources, Traffic, Recommendations, Tasks, Site Health, Settings. No group labels, no icons except Overview, no brand logo tile. The brand name is a plain row at the top; the row at the bottom shows the brand name and opens a small menu (name, email, plan, My profile, Log out).
- The top-right avatar button (which logged you out on click) is removed; Log out now lives in the profile menu.
- Workspace tabs are now Brand, Team, Billing, Integrations. Methodology and Alerts are removed. The Engine status card moved from Alerts to the top of Integrations (`EngineStatusCard.tsx`). The alerts API is untouched. `/app/methodology` still redirects to the Workspace hub.
- New "My profile" page (`ProfilePanel.tsx`, route `?section=profile`): your details (brand, plan), change email (Supabase confirmation link), change password (current password checked first). Delete account is shown but switched off until the founder decides what happens to the workspace, brands and scan history; when built it is immediate and irreversible and blocked while a plan is active.
