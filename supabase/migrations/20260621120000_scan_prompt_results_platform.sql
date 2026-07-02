alter table public.scan_prompt_results
  add column if not exists platform text not null default 'chatgpt';

alter table public.scan_prompt_results
  drop constraint if exists scan_prompt_results_platform_chk;

alter table public.scan_prompt_results
  add constraint scan_prompt_results_platform_chk
  check (platform in ('chatgpt', 'perplexity', 'gemini', 'claude', 'copilot'));

create index if not exists scan_prompt_results_scan_platform_idx
  on public.scan_prompt_results (scan_id, platform, created_at);
