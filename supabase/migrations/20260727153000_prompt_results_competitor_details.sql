-- B1: per-competitor rank + tone per answer (new scans populate; old rows null)
alter table public.scan_prompt_results
  add column if not exists competitor_details jsonb;
