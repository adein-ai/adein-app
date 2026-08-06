# Maintenance Runbook

The routine health check. Run it manually first; automate only once it has proven useful and
quiet. Findings are classified, not just listed.

## Risk classification

| Level | Action |
|---|---|
| **Low** | Report; optionally prepare a fix on a branch |
| **Medium** | Prepare a fix on a branch, request approval |
| **High** | Alert immediately, take **no** destructive action |
| **Critical** | Stop affected automation, provide an incident checklist → [[Incident Runbook]] |

## Every change (before any commit)

```bash
npx tsc --noEmit && npm test && npm run build
```

Plus: dependency-change review, secret scan (no new keys in tracked files), permission-impact
review (did this touch RLS, entitlements or `requireEntitlement`?), and the
[[Verification Standard]] if a UI section changed.

## Alternate-day audit

**1. Database health and security** — via the Supabase connection:
- `get_advisors` (security) — RLS gaps, exposed functions, auth config
- `get_advisors` (performance) — missing indexes, slow patterns
- `list_migrations` vs `supabase/migrations/` — must match exactly
- Confirm RLS is still enabled on **all** tables ([[Database Schema]])

**2. Application errors**
- Supabase logs for 5xx and failed jobs
- `visibility_sample_failures` — a rising count means the scan pipeline is degrading
- Stale `scan_live_events` rows (should be transient; leftovers mean a crashed scan)

**3. The scan pipeline** — the product dies quietly if this stops
- Did the cron run? Are there fresh rows in `visibility_samples` and `scans`?
- Are all 4 engines returning, or is one silently failing? ([[Visibility Score]] B3 was exactly
  this class of bug)
- `llm_spend_events` — is spend tracking with expectations from [[Cost Economics]]?

**4. Security regressions** (the classes we've actually been bitten by — [[Security Posture]])
- Any new outbound fetch that bypasses `safeFetch`
- Any new path that writes `website_url` without resetting domain verification
- Any quota enforced only in the client
- Any new migration whose filename sorts before its dependency

**5. Code and dependencies**
- `npm audit` for known vulnerabilities
- Uncommitted work sitting in the tree (currently: the marketing site — [[Current Status]])
- Branch drift between local, `origin`, `feature/v1-chunks` and `feature/design-8b`

**6. Product honesty sweep** — spot-check that no panel renders a fabricated zero, a fake
sparkline, or a metric without its explanation.

## Weekly

- Broken links and workflows on [[Marketing Site]]
- Billing/entitlement consistency: does every active workspace's access state match Stripe?
- Unresolved [[Risks]] and technical debt review
- Knowledge check: does the vault still match the code? Update the drifted notes.

## Monthly

- Full security review, access audit, backup-restore test, disaster-recovery review
- Product-health report for the founder
- Re-read [[Open Questions]] — has anything become answerable?

> Automated checks do not replace professional penetration testing.

## Output

Every run produces a short report: what was checked · findings by risk level · what was fixed ·
what needs approval · recommended next action. Anything durable goes into the vault
([[Change History]], [[Risks]]) rather than living only in a chat.

---
*Created 2026-08-05. Refine as real findings come in.*
