-- Dedupe quick tasks against OPEN tasks only: a shipped/measured task must
-- not block re-raising a recurring problem.
drop index if exists idx_tasks_quick_origin;
create unique index if not exists idx_tasks_quick_origin
  on public.tasks (workspace_id, (origin->>'signature'))
  where origin is not null and task_status in ('pending', 'in_progress');
