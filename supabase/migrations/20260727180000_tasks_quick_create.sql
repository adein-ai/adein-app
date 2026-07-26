-- QuickTask: tasks created directly from data points (losing prompts, absent
-- answers, citation gaps) without a backing opportunity row.
alter table public.tasks
  alter column opportunity_id drop not null;

-- Origin of the task for the list's origin chip: {section, label, ref}
alter table public.tasks
  add column if not exists origin jsonb;

-- Dedupe quick tasks per workspace on their origin signature (partial index;
-- opportunity-backed tasks keep their existing unique(opportunity_id)).
create unique index if not exists idx_tasks_quick_origin
  on public.tasks (workspace_id, (origin->>'signature'))
  where origin is not null and task_status != 'archived';
