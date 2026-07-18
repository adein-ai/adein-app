-- Tasks Workflow + "Visibility Trend Since You Shipped".
-- Dual status model (Workflow_and_Visibility_Trend_PRD_Update): task_status is
-- execution, measurement_status is measurement — a shipped task stays shipped
-- even when the result is low-confidence/unmeasurable. Scope + baseline are
-- frozen at ship time; day-28/60 due dates are set once and never move.

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  rec_type text not null,
  title text not null,
  task_status text not null default 'pending' check (task_status in (
    'pending', 'in_progress', 'shipped', 'archived'
  )),
  measurement_status text not null default 'not_started' check (measurement_status in (
    'not_started', 'baseline_ready', 'waiting_day_28', 'early_signal_ready',
    'waiting_day_60', 'measured', 'low_confidence', 'unmeasurable'
  )),
  -- Scope frozen at ship time (immutable afterwards)
  affected_prompts_at_ship text[] not null default '{}',
  tracked_platforms_at_ship text[] not null default '{}',
  plan_at_ship text,
  collection_cadence_at_ship int,
  locale_at_ship text,
  -- Original opportunity context preserved at creation
  opportunity_snapshot jsonb not null default '{}'::jsonb,
  recommendation_version text,
  detector_version text,
  impact_at_creation int,
  owner_user_id uuid,
  suggested_owner text,
  deadline_at timestamptz,
  notes text not null default '',
  overlap_status text not null default 'none' check (overlap_status in (
    'none', 'partial_overlap', 'superseded'
  )),
  measurement_reason text check (measurement_reason in (
    'baseline_missing', 'post_samples_missing', 'prompt_removed',
    'plan_changed', 'platform_scope_changed', 'overlapping_task',
    'technical_failure', 'tables_missing'
  )),
  attribution_note text,
  result jsonb,
  supplemental_result jsonb,
  recheck_at timestamptz,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  shipped_at timestamptz,
  measured_at timestamptz,
  archived_at timestamptz,
  last_user_activity_at timestamptz not null default now(),
  stale_at timestamptz,
  expires_at timestamptz,
  grace_notified_at timestamptz,
  -- Cron measurement safety
  measurement_locked_at timestamptz,
  measurement_locked_by text,
  last_measure_error text,
  last_measure_attempt_at timestamptz,
  technical_attempts int not null default 0,
  day_28_due_at timestamptz,
  day_60_due_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (opportunity_id)
);

create index if not exists tasks_workspace_status_idx
  on public.tasks (workspace_id, task_status);
create index if not exists tasks_measurement_due_idx
  on public.tasks (day_28_due_at, day_60_due_at)
  where task_status = 'shipped';

create table if not exists public.attribution_snapshots (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  snapshot_type text not null check (snapshot_type in (
    'pre_ship', 'day_28', 'day_60', 'recheck'
  )),
  prompt_text text not null,
  visibility_score numeric(5,2),
  sample_count int not null default 0,
  expected_sample_count int not null default 0,
  completeness numeric(4,2),
  window_start timestamptz,
  window_end timestamptz,
  aggregator_version text,
  measurement_version text not null default 'v1',
  invalidated_at timestamptz,
  plan_at_snapshot text,
  taken_at timestamptz not null default now()
);

-- Un-ship invalidates (never deletes) snapshots; only active ones are unique.
create unique index if not exists attribution_snapshots_active_uidx
  on public.attribution_snapshots (task_id, snapshot_type, prompt_text)
  where invalidated_at is null;

create table if not exists public.task_events (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  event_type text not null check (event_type in (
    'created', 'started', 'shipped', 'unshipped', 'notes_updated',
    'deadline_updated', 'early_signal_measured', 'final_measured',
    'measurement_failed', 'archived'
  )),
  previous_status text,
  new_status text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists task_events_task_idx
  on public.task_events (task_id, created_at);

drop trigger if exists trg_tasks_set_updated_at on public.tasks;
create trigger trg_tasks_set_updated_at
before update on public.tasks
for each row execute procedure public.set_updated_at();

alter table public.tasks enable row level security;
alter table public.attribution_snapshots enable row level security;
alter table public.task_events enable row level security;
revoke all on table public.tasks from anon, authenticated;
revoke all on table public.attribution_snapshots from anon, authenticated;
revoke all on table public.task_events from anon, authenticated;
grant all on table public.tasks to service_role;
grant all on table public.attribution_snapshots to service_role;
grant all on table public.task_events to service_role;
