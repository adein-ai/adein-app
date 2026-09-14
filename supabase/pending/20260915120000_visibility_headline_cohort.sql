-- NOT APPLIED. Prepared 2026-09-14 for founder approval. Kept outside supabase/migrations/ so no
-- tool applies it by accident; move it into supabase/migrations/ when approved.
--
-- Why: the shared reporting scope (lib/visibility/v3/reporting-scope.ts) recomputes a published
-- period's answers from stored rows. That can differ from the stored figure when a scheduled batch
-- was still running at publication time, so the cards and the headline could disagree. Storing the
-- exact cohort at publication (and on a verification hold, which publishes later) removes the
-- recompute: every surface reads the same answer ids the figure was computed from.
--
-- Scope of change: four nullable columns, no backfill (older rows cannot be reconstructed
-- reliably; they stay null and keep the recompute plus the mismatch warning). No RLS change: both
-- tables are already service-role only (revoke all from anon, authenticated).
--
-- Follow-up code is already present in the local branch. It is deliberately not deployable until
-- this migration is applied:
--   1. headline.ts buildCandidateHeadline: return the batch ids and raw answer ids of
--      headlineEligibleRows(rows, runs) with the candidate.
--   2. headline-store.ts publishHeadline / openVerification: write the new columns; resolveVerification
--      carries the candidate's cohort into the published row.
--   3. reporting-scope.ts publishedCohort: when the columns are set, take every row of
--      cohort_batch_ids inside the period (so tiles, citations, method notes and verbatim keep their
--      secondary-series, error and no-surface rows) and use cohort_answer_ids to pin exactly the
--      primary set the metrics read; drop the mismatch warning for such rows.

alter table public.visibility_published_headlines
  add column if not exists cohort_batch_ids uuid[],
  add column if not exists cohort_answer_ids uuid[];

comment on column public.visibility_published_headlines.cohort_batch_ids is
  'visibility_runs.batch_id of every settled scheduled batch that contributed to this figure. Null on rows published before 2026-09-15.';
comment on column public.visibility_published_headlines.cohort_answer_ids is
  'visibility_raw_answers.id of every primary-series observed answer the figure was computed from (branded and indeterminate included; the metrics drop them). Null on rows published before 2026-09-15.';

alter table public.visibility_headline_verifications
  add column if not exists candidate_cohort_batch_ids uuid[],
  add column if not exists candidate_cohort_answer_ids uuid[];

comment on column public.visibility_headline_verifications.candidate_cohort_batch_ids is
  'Batches behind the held candidate; copied to the published row if the hold resolves to publish.';
comment on column public.visibility_headline_verifications.candidate_cohort_answer_ids is
  'Answers behind the held candidate; copied to the published row if the hold resolves to publish.';
