create table if not exists public.brand_profiles (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  brand_name text not null,
  website_url text not null,
  primary_industry text not null,
  subdomain_url text,
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists public.social_profiles (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  platform text not null,
  profile_url text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint social_profiles_platform_chk
    check (platform in ('linkedin', 'x', 'instagram', 'youtube', 'other'))
);

create unique index if not exists social_profiles_workspace_platform_uidx
  on public.social_profiles (workspace_id, platform);

create table if not exists public.competitors (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  company_name text not null,
  website_url text not null
);

create unique index if not exists competitors_workspace_company_uidx
  on public.competitors (workspace_id, lower(company_name));

create index if not exists competitors_workspace_created_at_idx
  on public.competitors (workspace_id, created_at desc);

create table if not exists public.kb_nodes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  parent_id uuid references public.kb_nodes(id) on delete cascade,
  node_type text not null,
  name text not null,
  description text,
  sort_order integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint kb_nodes_type_chk
    check (node_type in ('category', 'subcategory', 'subsubcategory', 'product'))
);

create index if not exists kb_nodes_workspace_parent_sort_idx
  on public.kb_nodes (workspace_id, parent_id, sort_order, created_at);

create table if not exists public.kb_prompts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  kb_node_id uuid not null references public.kb_nodes(id) on delete cascade,
  prompt_text text not null,
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint kb_prompts_source_chk
    check (source in ('manual', 'import_shopify', 'import_csv', 'import_api'))
);

create index if not exists kb_prompts_workspace_node_idx
  on public.kb_prompts (workspace_id, kb_node_id, created_at);

drop trigger if exists trg_brand_profiles_set_updated_at on public.brand_profiles;
create trigger trg_brand_profiles_set_updated_at
before update on public.brand_profiles
for each row execute procedure public.set_updated_at();

drop trigger if exists trg_social_profiles_set_updated_at on public.social_profiles;
create trigger trg_social_profiles_set_updated_at
before update on public.social_profiles
for each row execute procedure public.set_updated_at();

drop trigger if exists trg_competitors_set_updated_at on public.competitors;
create trigger trg_competitors_set_updated_at
before update on public.competitors
for each row execute procedure public.set_updated_at();

drop trigger if exists trg_kb_nodes_set_updated_at on public.kb_nodes;
create trigger trg_kb_nodes_set_updated_at
before update on public.kb_nodes
for each row execute procedure public.set_updated_at();

drop trigger if exists trg_kb_prompts_set_updated_at on public.kb_prompts;
create trigger trg_kb_prompts_set_updated_at
before update on public.kb_prompts
for each row execute procedure public.set_updated_at();

alter table public.brand_profiles enable row level security;
alter table public.social_profiles enable row level security;
alter table public.competitors enable row level security;
alter table public.kb_nodes enable row level security;
alter table public.kb_prompts enable row level security;

revoke all on table public.brand_profiles from anon, authenticated;
revoke all on table public.social_profiles from anon, authenticated;
revoke all on table public.competitors from anon, authenticated;
revoke all on table public.kb_nodes from anon, authenticated;
revoke all on table public.kb_prompts from anon, authenticated;

grant all on table public.brand_profiles to service_role;
grant all on table public.social_profiles to service_role;
grant all on table public.competitors to service_role;
grant all on table public.kb_nodes to service_role;
grant all on table public.kb_prompts to service_role;
