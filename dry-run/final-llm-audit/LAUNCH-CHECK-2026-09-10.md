# Focused launch readiness — 10 September 2026

Decision: prepare a controlled launch after deployment setup; do not deploy current configuration as-is. No new code audit or full test rerun was needed.

## Evidence checked

- All 26 source files in the final audit manifest still match their reviewed SHA-256 values. Reuse the 381-test, production-build and dependency audit evidence. Browser observations from the prior pass remain applicable to the unchanged UI source; no new browser edge-state coverage claimed.
- Vercel current production deployment is Ready at main / ced03c5 (4 September). Production branch tracking is configured to feature/design-8b, not the intended reviewed release path.
- Vercel Production / Project environment list contains NEXT_PUBLIC_APP_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_URL. Production / Shared states “No shared variables linked.” Engine credentials, scan v3 enablement, cron secret and collector webhook configuration are absent from these lists. Secret values were not revealed.
- Read-only production Supabase SQL confirms 27 migrations; latest names include scan_live_events and domain_verified_host. public.visibility_runs and public.visibility_published_headlines are absent (NULL). The new scan pipeline cannot run against this schema yet.
- Repository vercel.json requests visibility-tick every five minutes and collect-samples daily. Hosting schedule entitlement/enforcement still needs confirmation when preparing the deployment; no plan purchase or settings change was made.

## Minimal launch sequence

1. Commit and push the already-reviewed local fixes to the release branch.
2. Configure the intended Vercel production branch and required production engine/cron/webhook/v3 variables using existing credentials.
3. Apply the four reviewed migrations in order, after backup/readiness confirmation: shared_rate_limits, visibility_v3_pipeline, visibility_published_headlines, visibility_oxylabs_vendor.
4. Deploy the corrected release and perform one budget-capped real scan plus immediate auth/dashboard/cron smoke check.
5. If successful, admit a few initial users and monitor their first scans. Cosmetic warnings and exhaustive visual polish need not block this limited launch.

No source changes, push, merge, production migration, deployment, paid vendor requests or hosting-setting writes were made in this focused check. The SQL editor automatically created an untitled read-only query artifact. Historical uncertain purchases remain an accounting follow-up; automated duplicate spending protections were already tested.
