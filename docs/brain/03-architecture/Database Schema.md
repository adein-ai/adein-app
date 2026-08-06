# Database Schema

**Supabase project `ycgzmcqzgkpupfjjqfbz`** (us-west-2, Postgres 17, ACTIVE_HEALTHY).
**33 tables, RLS enabled on every one. All 27 migrations applied** — verified 2026-08-05.

> There is a second, **INACTIVE** project named "ClerAEO" (`znhtousavyecdkkuooys`, Tokyo).
> It is not in use. The feature READMEs also reference `szpramiskmycrjhawvzw`, which no longer
> exists. See [[Contradictions]].

## Tables by domain

**Workspace & identity**
`workspaces` · `workspace_members` · `onboarding_states` · `brand_profiles` ·
`social_profiles` · `competitors`

**Prompts & knowledge base**
`kb_nodes` · `kb_prompts`

**Scanning & metrics** — the substrate for [[Visibility Score]]
`scans` · `scan_prompt_results` · `scan_platform_scores` · `scan_citations` ·
`visibility_samples` · `visibility_sample_failures` · `daily_visibility_snapshots` ·
`daily_kpi_snapshots` · `scan_live_events` *(transient — cleared on persist and on crash)*

**Citations** — [[Sources and Citations]]
`citation_page_checks` *(7-day cache, persisted reason + matched alias)*

**Audit** — [[GEO Audit]] / [[Cannibalization]]
`geo_audits` *(incl. `issues`; null = not recorded, never a fake zero)* · `geo_audit_pages` ·
`geo_cannibalization_dismissals`

**Recommendations & work** — [[Recommendation Engine]] / [[Tasks and Attribution]]
`opportunities` · `tasks` · `attribution_snapshots` *(partial unique index preserves
invalidated un-ship history)* · `task_events` *(audit log)*

**Discovery** — [[Prompt Intelligence]]
`prompt_discovery_runs` · `prompt_candidates` · `discovery_cache`

**Commerce & spend** — [[Billing and Entitlements]]
`entitlements` · `stripe_webhook_events` *(PK on event id = idempotency)* · `llm_spend_events`

**Misc** `search_logs` · `waitlist_emails`

## Migration history (27, chronological)

`search_logs` · `waitlist_emails` · `workspaces_onboarding` · `brand_competitors_kb` ·
`scans_history_citations` · `workspace_rls_policies` · `scan_prompt_results_platform` ·
`visibility_v2_samples` · `visibility_samples_citation_sentiment` · `workspace_plan` ·
`citation_page_checks` · `geo_audits` · `opportunities` · `briefs_brand_kit` · `ga4_property` ·
`entitlements` · `tasks_attribution` · `prompt_discovery` · `harden_function_search_path` ·
`domain_verification` · `daily_kpi_snapshots` · `prompt_results_competitor_details` ·
`tasks_quick_create` · `tasks_quick_origin_open_only` · `geo_audits_issues` ·
`domain_verified_host` · `scan_live_events`

Files live in `supabase/migrations/`.

## Rules learned the hard way

1. **Migration ordering is load-bearing.** `domain_verified_host` originally sorted *before*
   the migration creating `domain_verified_at` — it would have broken every fresh database and
   permanently stranded legacy rows. Caught in a round-2 adversarial pass; renumbered to
   `20260730120000`. **Always check a new migration's filename against a fresh-DB replay.**
2. **Null ≠ zero.** `geo_audits.issues` uses null to mean "not recorded" so restored audits
   can't fabricate a clean bill of health.
3. **Never destroy history.** Un-shipping a task *invalidates* snapshots rather than deleting
   them; superseded knowledge is archived, not overwritten.
4. **Structured sample data is preserved indefinitely** (raw answer text 90 days) — this is the
   data moat, see [[ICP and Positioning]].

## Current data

One real test workspace with 20 tracked prompts, 6 scans, 240 prompt results, 244 citations,
120 visibility samples, 2 audits, 60 audited pages, 3 tasks. Enough to exercise the app;
**not enough for the 5-brand dry run** — see [[Current Status]].

---
*Verified live against Supabase on 2026-08-05.*
