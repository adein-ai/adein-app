# Database, security and recovery test report

Completed 7 September 2026 on local Supabase (real PostgreSQL 17, Auth and PostgREST). No hosted database or production migration was changed. Infrastructure cost: $0. Vendors were faked for this stage.

All 29 repository migrations applied successfully to a clean database. All 10 integration scenarios passed:

1. Separate authenticated accounts can read their own data; cross-account reads/writes are blocked. Browser roles cannot access service-only tables/RPCs.
2. Simultaneous Run Now requests produce one four-engine batch.
3. Twelve concurrent claim attempts produce one owner.
4. Two overlapping cron ticks complete 30 prompts × four engines without duplicate generation.
5. Exhausted budget blocks new work.
6. Collector failure creates one separately labelled API fallback.
7. Duplicate webhook events are deduplicated; unsigned requests are denied.
8. Ten concurrent budget reservations admit only the two affordable operations.
9. A forced raw-answer write failure recovers paid answers without replacement purchases.
10. A closed analysis-failed run recovers without regenerating answers.

Evidence: `database-results.json`; runnable harness: `database-checks.mjs`. The 129 fake generations are not real vendor usage. This validates local database behaviour, not hosted deployment configuration or public webhook delivery.
