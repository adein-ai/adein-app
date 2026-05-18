create table if not exists public.search_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  ip text not null,
  brand_input text not null,
  brand_name text not null,
  category text not null
);

create index if not exists search_logs_created_at_idx
  on public.search_logs (created_at desc);

create index if not exists search_logs_brand_name_idx
  on public.search_logs (brand_name);

alter table public.search_logs enable row level security;
