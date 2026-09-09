# Final LLM branch audit report

**Decision: NO-GO for production deployment / customer rollout.** Local code corrections and automated verification are complete within the reviewed scope. Remaining release gates below are not established. Do not deploy the unchanged remote branch.

## Version and scope

Reviewed `final-llm-setup` at `87999c008b5308067ff919392fb963b1261c4271`, followed by local uncommitted corrections. Source identities are recorded in `source-manifest.json`; `audit-fixes.patch` captures tracked corrections, and the new `lib/visibility/v3/dashboard-publication.ts` must also be included when committing. No commit, push, merge, production migration, deployment or paid scan was performed. Existing unrelated HOME.md and temporary seed-script changes were preserved.

## Fresh evidence

| Gate | Result | Evidence |
|---|---|---|
| Automated suite | 381 passed, 0 failed, 0 skipped | final-tests.log |
| TypeScript | Passed; also checked by final build | final-typecheck.log, release-build.log |
| Production build | Passed after final source corrections | release-build.log |
| Lint | 0 errors, 59 warnings | final-lint.log |
| Production dependency audit | 0 known vulnerabilities | final-dependency-audit.json |
| Real local Auth/PostgREST/PostgreSQL | 10 security/concurrency/recovery scenarios passed, fake vendors | database-results.json, database.log |
| Migration replay | 31 migrations passed fresh and upgrade from first 27, baseline workspace retained | migrations.json |
| Secret pattern scan | 1,075 tracked files, no matches to selected key/private-key patterns | secret-pattern-scan.json |
| Independent second review | Security/collector, scoring/publication, UI source corrections reviewed; no further confirmed blocker in reviewed fixes | round2-security.md, round2-scoring.md, round2-ui.md |
| Browser smoke | Local authenticated stored-data dashboard loaded; published score/count aligned; dark/light inspected at 1440, 2560 viewport also attempted | Browser observations in this task; limits below |

The two additional lint warnings came from the upgraded Next lint rule flagging existing location.assign calls. The remaining warnings were already present; they are not 59 unused-variable warnings. Secret scanning was limited pattern matching of the working tree, not a full-history or entropy-based secret audit.

The first database attempts hit a stale test budget and the interrupted dependency install. The harness was corrected to accommodate historical local fixture spend; the completed run passed all ten checks. Storage faults were simulated only in disposable local testing and removed in finally blocks. No intentional fault was planted in application source.

## Confirmed problems corrected

1. Updated vulnerable Next.js to 16.3.3 and Sharp override to >=0.35.4, with matching Next lint package and lockfile. Original dependency audit flagged critical Next and high Sharp advisories; current audit is clean.
2. Oxylabs transient result-read errors stay pending before deadline instead of prematurely triggering fallback purchases.
3. Per-prompt vendor purchases are durably journalled; successful job IDs survive interruption, uncertain submissions retain holds, and retry/fallback cannot automatically repurchase unknown jobs. Legacy bulk journal entries remain compatible.
4. Market is propagated through vendor selection and stored routing; unsupported Oxylabs markets use the supported alternative.
5. Reanalysis pages past already-corrected historical rows and progresses beyond the first workspaces.
6. Publication excludes unsettled batches, including running siblings, and holds while stale analyses still need correction.
7. Verification checks the candidate's fixed window and recomputed evidence rather than a later plan/window. An independently found fix regression that hid mixed collection methods was corrected and covered by a regression test.
8. Published dashboard score, directional change, dates and denominator now share publication scope; the score and history use the same query result.
9. Corrected obsolete formula tooltip, two-decimal visibility display, and explicit all-engine fresh-check scope.

Detailed original findings and reproduction evidence are in security-review.md, scoring-review.md and ui-review.md. Their original NO-GO findings sections are historical; fix and second-review sections describe the corrections.

## Remaining release gates

- **Commit and recheck the exact release candidate.** The fixes are local. Remote commit 87999c0 still contains the original findings. Include the new helper file, preserve unrelated changes, and verify CI on the final commit before considering deployment.
- **Complete browser edge-state and accessibility verification.** Local smoke testing verified login, persisted data, theme switching, and published score/count alignment at 1440px. At 2560px DOM width equalled viewport width, but captured images cropped the right side; full ultrawide visual sign-off is therefore not claimed. Empty, unavailable, partial, filtered and keyboard interactions were not all exercised in-browser. Vendor credentials were intentionally disabled, so configured-engine filtering was not validated. The browser build preceded the final non-UI verification correction; the final source subsequently passed production build.
- **Hosted readiness:** verify environment variables, actual RLS/function privileges after migration, cron scheduling, public webhook delivery and production smoke checks. Local SQL replay does not prove hosted configuration.
- **Live integration/accounting:** no new paid vendor calls were made. Reconcile existing uncertain pre-fix purchases with vendor billing; lost historical job IDs cannot be repaired from code alone. Verify representative real collector delivery and large responses with an agreed spending cap before broad rollout.
- **Operational release plan:** validate backups, migration order and recovery steps against the actual hosted state. Application rollback does not undo database migrations. Four migrations are expected beyond the documented 27-production baseline, but live state was not rechecked in this audit.
- **Publication contract:** code intentionally allows settled partial batches with completeness metadata. This is not the same as every engine delivering every answer. Confirm release copy and expectations reflect that behavior before launch.

Unbenchmarked limitation: historical reanalysis paging can grow with retained history. No hosted full-volume stress test, 14-day soak, or independent external penetration test was performed. Passing evidence is not a guarantee of zero bugs.

## Recommended next step

Package these local fixes into a reviewable release commit, finish the remaining browser/hosted readiness gates, then perform a separately authorized controlled deployment with immediate smoke checks. Until then: **production approval withheld**.
