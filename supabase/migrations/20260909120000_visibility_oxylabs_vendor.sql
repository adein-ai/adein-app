-- Oxylabs as a second collector vendor.
--
-- 20260907120000_visibility_v3_pipeline.sql was edited in place to add 'oxylabs' to the vendor
-- whitelist and to add visibility_runs.vendor_job_ids, which is correct for a fresh replay because
-- that file is unapplied in production. But a database that ALREADY ran the earlier version of
-- that file gets neither change: `create table if not exists` is a no-op on an existing table.
-- Local development databases are in exactly that state.
--
-- This migration converges both cases. It is idempotent and a no-op on a fresh replay, where the
-- edited file has already produced this shape.

-- ---------------------------------------------------------------------------
-- 1. Per-prompt vendor job ids
-- ---------------------------------------------------------------------------
-- Oxylabs issues one job PER PROMPT, so a run holds N ids, index-aligned with submitted_jobs.
-- Kept out of submitted_jobs deliberately: that column means "the prompts we asked for" and is
-- read by the recovery path, which must not have to know about vendors.
alter table public.visibility_runs
  add column if not exists vendor_job_ids jsonb not null default '[]'::jsonb;

comment on column public.visibility_runs.vendor_job_ids is
  'One vendor job per prompt, in submission order, index-aligned with submitted_jobs. Populated '
  'only by vendors that issue a job per prompt (Oxylabs); empty for Bright Data and Claude '
  'batches, which carry a single vendor_job_id for the whole run.';

-- ---------------------------------------------------------------------------
-- 2. Widen the vendor whitelist
-- ---------------------------------------------------------------------------
-- Widening a CHECK from five allowed values to six cannot invalidate an existing row, so no
-- backfill or validation pass is needed.
do $$
begin
  alter table public.visibility_runs drop constraint if exists visibility_runs_vendor_check;
  alter table public.visibility_runs
    add constraint visibility_runs_vendor_check
    check (vendor in ('brightdata','oxylabs','anthropic','openai','google','perplexity'));
end $$;
