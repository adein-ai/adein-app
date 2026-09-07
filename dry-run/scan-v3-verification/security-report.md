# Scan v3 security verification — 7 September 2026

Scope: local changes on `scan-rebuilt` above `6b6d982`, following the handoff threat model. This is a code and test review, not an independent external penetration test.

## Passed evidence

- Real Auth/PostgREST tests deny foreign workspace dashboard reads and writes. Supplying another workspace ID does not override authenticated membership. Service-only tables and RPCs deny browser roles.
- Entitlement read errors fail closed; dashboard/roster read errors return explicit unavailable responses.
- Unsigned webhook calls are rejected. Concurrent duplicate events insert once, and run claims prevent duplicate completion.
- Concurrent spend reservations enforce available budget. Exhaustion blocks new vendor work. API fallback retains a distinct collection-method label.
- Paid results survive raw-storage and analysis failures without duplicate purchases; batch creation and worker claims are atomic.
- Collector snapshot IDs are validated, bodies have time/stream-size bounds, retained answers retain a separate record-size bound, and oversized unused HTML no longer discards valid answers. HTML fragments remain capped.
- Final production dependency audit: zero known vulnerabilities. Full automated suite: 272 passed, zero failed. TypeScript and production build pass. Lint: zero errors, 55 existing warnings.

## Limits and remaining gates

Hosted configuration, production row-level security after migration, public webhook delivery, secret provisioning and a truly independent external review are not established by local tests. Whole snapshots still have a 32 MB ceiling; large real collector jobs need validation. Four uncertain test submissions retain reservations and require billing/vendor reconciliation; no replacement purchases were automatically made for them.

Credentials came from the existing environment and local Supabase CLI in memory. No secret file was created for testing. An automatic approval review rejected an earlier proposed temporary credential file; the in-memory approach was used instead.

Evidence: `database-results.json`, `snapshot-replay-results.json`, `live-results.json`; earlier fixes: `../scan-v3-handoff/codex-fix-verification.md`. No production migration, merge, deployment or global rollout was performed.
