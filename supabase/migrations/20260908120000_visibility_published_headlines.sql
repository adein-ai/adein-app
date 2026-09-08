-- Published rolling headline and the prominence smoothing series.
--
-- Depends on 20260907120000_visibility_v3_pipeline.sql (public.visibility_runs) and on
-- public.workspaces. Apply in that order; a fresh replay of the whole directory does this
-- naturally because of the filename timestamps.
--
-- Why a table rather than a computed value: the headline is a published fact with an identity.
-- It must survive a page refresh, a replayed batch and a redeploy without moving, and the
-- smoothing series is only well defined if each publication happens exactly once.

-- ---------------------------------------------------------------------------
-- 1. Published headlines
-- ---------------------------------------------------------------------------
create table if not exists public.visibility_published_headlines (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,

  -- Reporting window this figure covers. 28 days on Standard, 14 on Pro.
  period_start timestamptz not null,
  period_end timestamptz not null,

  -- Visibility = mentioned_answers / analysed_answers * 100, discovery prompts only.
  visibility numeric(6,3) not null check (visibility >= 0 and visibility <= 100),
  mentioned_answers integer not null check (mentioned_answers >= 0),
  analysed_answers integer not null check (analysed_answers > 0),

  -- Prominence is a separate index, never blended into visibility. Null when no analysed
  -- answer carried a determinable position.
  prominence numeric(7,3) check (prominence is null or prominence >= 0),
  prominence_position_unavailable integer not null default 0 check (prominence_position_unavailable >= 0),
  smoothed_prominence numeric(7,3),

  -- Identity of the measurement method. Two rows with different values are not comparable
  -- and the dashboard must mark the break rather than drawing one line through it.
  methodology_version text not null,

  -- Identity of the completed scheduled batch this figure came from. The idempotency key:
  -- replaying a batch, or refreshing a page, cannot create a second row or advance smoothing.
  batch_key text not null,

  -- How much of the triggering batch actually delivered. Stored rather than inferred so a figure
  -- produced while an engine was failing is inspectable, and so the verification check on
  -- completeness has something to read.
  batch_runs_total integer not null default 0 check (batch_runs_total >= 0),
  batch_runs_completed integer not null default 0 check (batch_runs_completed >= 0),

  state text not null default 'published' check (state in ('published','verifying','superseded')),
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- One published row per completed batch, per workspace. This is what makes publication
-- idempotent; the application relies on the conflict, it does not check-then-insert.
create unique index if not exists visibility_published_headlines_batch_uidx
  on public.visibility_published_headlines (workspace_id, batch_key);

create index if not exists visibility_published_headlines_current_idx
  on public.visibility_published_headlines (workspace_id, period_end desc);

alter table public.visibility_published_headlines enable row level security;
revoke all on table public.visibility_published_headlines from anon, authenticated;
grant all on table public.visibility_published_headlines to service_role;

-- ---------------------------------------------------------------------------
-- 2. Verification holds
-- ---------------------------------------------------------------------------
-- A candidate that moved the headline by 10 points or more waits here while its sample
-- composition, completion, collection method, detection and raw answers are checked. The
-- previously verified headline stays on screen throughout, with its own timestamp.
create table if not exists public.visibility_headline_verifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,

  batch_key text not null,
  candidate_visibility numeric(6,3) not null,
  candidate_mentioned_answers integer not null,
  candidate_analysed_answers integer not null,
  candidate_prominence numeric(7,3),
  candidate_position_unavailable integer not null default 0 check (candidate_position_unavailable >= 0),
  candidate_period_start timestamptz not null,
  candidate_period_end timestamptz not null,
  methodology_version text not null,

  -- Signed, in percentage points, against the retained headline.
  delta_points numeric(6,3) not null,

  -- Completeness of the triggering batch, so the completion check has a fact to read rather
  -- than re-deriving it from runs that may have been cleaned up by the time the hold resolves.
  batch_runs_total integer not null default 0 check (batch_runs_total >= 0),
  batch_runs_completed integer not null default 0 check (batch_runs_completed >= 0),

  retained_headline_id uuid references public.visibility_published_headlines(id) on delete set null,

  state text not null default 'open' check (state in ('open','published','explained')),
  checks jsonb not null default '{}'::jsonb,
  resolution text,

  opened_at timestamptz not null default now(),
  -- One scheduled reporting cycle from opened_at. A hold may not outlive it.
  due_at timestamptz not null,
  resolved_at timestamptz
);

-- One verification per candidate publication. A repeated batch does not open a second check.
create unique index if not exists visibility_headline_verifications_batch_uidx
  on public.visibility_headline_verifications (workspace_id, batch_key);

create index if not exists visibility_headline_verifications_open_idx
  on public.visibility_headline_verifications (due_at) where state = 'open';

alter table public.visibility_headline_verifications enable row level security;
revoke all on table public.visibility_headline_verifications from anon, authenticated;
grant all on table public.visibility_headline_verifications to service_role;

-- ---------------------------------------------------------------------------
-- 3. Fresh checks
-- ---------------------------------------------------------------------------
-- Manual runs keep their sold allowances (4 on Standard, 8 on Pro) and report themselves.
-- This column marks the runs that must never reach the published headline or the smoothing
-- series. It is set at queue time by the on-demand path.
alter table public.visibility_runs
  add column if not exists excluded_from_headline boolean not null default false;

comment on column public.visibility_runs.excluded_from_headline is
  'True for manual fresh checks. Their answers are shown as their own result with their own '
  'timestamp and evidence, and are never aggregated into the published rolling headline.';

create index if not exists visibility_runs_headline_eligible_idx
  on public.visibility_runs (workspace_id, created_at desc) where excluded_from_headline = false;
