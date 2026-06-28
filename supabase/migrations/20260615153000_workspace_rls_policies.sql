create or replace function public.is_workspace_member(target_workspace_id uuid)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = target_workspace_id
      and wm.user_id = auth.uid()
  );
$$;

create or replace function public.is_workspace_admin(target_workspace_id uuid)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = target_workspace_id
      and wm.user_id = auth.uid()
      and wm.role in ('owner', 'admin')
  );
$$;

drop policy if exists workspaces_select_member on public.workspaces;
create policy workspaces_select_member
on public.workspaces
for select
to authenticated
using (public.is_workspace_member(id));

drop policy if exists workspaces_update_admin on public.workspaces;
create policy workspaces_update_admin
on public.workspaces
for update
to authenticated
using (public.is_workspace_admin(id))
with check (public.is_workspace_admin(id));

drop policy if exists workspace_members_select_member on public.workspace_members;
create policy workspace_members_select_member
on public.workspace_members
for select
to authenticated
using (public.is_workspace_member(workspace_id));

drop policy if exists workspace_members_manage_admin on public.workspace_members;
create policy workspace_members_manage_admin
on public.workspace_members
for all
to authenticated
using (public.is_workspace_admin(workspace_id))
with check (public.is_workspace_admin(workspace_id));

drop policy if exists onboarding_states_member_rw on public.onboarding_states;
create policy onboarding_states_member_rw
on public.onboarding_states
for all
to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

drop policy if exists brand_profiles_member_rw on public.brand_profiles;
create policy brand_profiles_member_rw
on public.brand_profiles
for all
to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

drop policy if exists social_profiles_member_rw on public.social_profiles;
create policy social_profiles_member_rw
on public.social_profiles
for all
to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

drop policy if exists competitors_member_rw on public.competitors;
create policy competitors_member_rw
on public.competitors
for all
to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

drop policy if exists kb_nodes_member_rw on public.kb_nodes;
create policy kb_nodes_member_rw
on public.kb_nodes
for all
to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

drop policy if exists kb_prompts_member_rw on public.kb_prompts;
create policy kb_prompts_member_rw
on public.kb_prompts
for all
to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

drop policy if exists scans_member_rw on public.scans;
create policy scans_member_rw
on public.scans
for all
to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

drop policy if exists scan_prompt_results_member_rw on public.scan_prompt_results;
create policy scan_prompt_results_member_rw
on public.scan_prompt_results
for all
to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

drop policy if exists scan_platform_scores_member_rw on public.scan_platform_scores;
create policy scan_platform_scores_member_rw
on public.scan_platform_scores
for all
to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

drop policy if exists scan_citations_member_rw on public.scan_citations;
create policy scan_citations_member_rw
on public.scan_citations
for all
to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

drop policy if exists daily_visibility_snapshots_member_rw on public.daily_visibility_snapshots;
create policy daily_visibility_snapshots_member_rw
on public.daily_visibility_snapshots
for all
to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));
