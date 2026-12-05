-- ============================================================================
-- Transactional onboarding persistence RPC (`persist_onboarding_tx`).
-- Replaces multi-step client-side PostgREST writes with a single ACID Postgres
-- transaction so a failure midway can never leave empty kb_prompts / wiped
-- competitors alongside an incomplete onboarding_states row.
-- ============================================================================

create or replace function public.persist_onboarding_tx(
  p_user_id uuid,
  p_workspace_id uuid,
  p_workspace_name text,
  p_workspace_slug text,
  p_reset_verification boolean,
  p_brand_name text,
  p_website_url text,
  p_primary_industry text,
  p_subdomain_url text,
  p_description text,
  p_brand_aliases jsonb,
  p_include_subdomains boolean,
  p_domain_variations jsonb,
  p_metadata jsonb,
  p_brand_kit jsonb,
  p_market text,
  p_language text,
  p_socials jsonb,
  p_competitors jsonb,
  p_topics jsonb,
  p_prompts jsonb,
  p_onboarding_payload jsonb
)
returns table (workspace_id uuid, workspace_slug text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_workspace_id uuid;
  v_workspace_slug text;
  v_existing_id uuid;
  v_base_slug text;
  v_candidate_slug text;
  v_attempt integer := 0;
  v_fallback_node_id uuid;
begin
  if p_workspace_id is not null then
    update public.workspaces
       set name = p_workspace_name,
           status = 'active'
     where id = p_workspace_id
     returning id, slug into v_workspace_id, v_workspace_slug;

    if v_workspace_id is null then
      raise exception 'Failed to update workspace';
    end if;
  else
    select wm.workspace_id
      into v_existing_id
      from public.workspace_members wm
     where wm.user_id = p_user_id
       and wm.role = 'owner'
     order by wm.created_at asc
     limit 1;

    if v_existing_id is not null then
      update public.workspaces
         set name = p_workspace_name,
             status = 'active'
       where id = v_existing_id
       returning id, slug into v_workspace_id, v_workspace_slug;
    else
      v_base_slug := coalesce(nullif(trim(p_workspace_slug), ''), 'workspace');
      loop
        exit when v_attempt >= 20;
        v_candidate_slug := case
          when v_attempt = 0 then v_base_slug
          else v_base_slug || '-' || (v_attempt + 1)::text
        end;
        begin
          insert into public.workspaces (name, slug, status)
          values (p_workspace_name, v_candidate_slug, 'active')
          returning id, slug into v_workspace_id, v_workspace_slug;
          exit;
        exception when unique_violation then
          v_attempt := v_attempt + 1;
        end;
      end loop;

      if v_workspace_id is null then
        raise exception 'Could not allocate a unique workspace slug';
      end if;
    end if;
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_workspace_id, p_user_id, 'owner')
  on conflict (workspace_id, user_id) do update
    set role = 'owner';

  insert into public.brand_profiles (
    workspace_id,
    brand_name,
    website_url,
    primary_industry,
    subdomain_url,
    description,
    brand_aliases,
    include_subdomains,
    domain_variations,
    metadata,
    brand_kit,
    market,
    language
  )
  values (
    v_workspace_id,
    p_brand_name,
    p_website_url,
    p_primary_industry,
    p_subdomain_url,
    p_description,
    coalesce(p_brand_aliases, '[]'::jsonb),
    coalesce(p_include_subdomains, true),
    coalesce(p_domain_variations, '[]'::jsonb),
    coalesce(p_metadata, '{}'::jsonb),
    coalesce(p_brand_kit, '{}'::jsonb),
    coalesce(nullif(trim(p_market), ''), 'US'),
    coalesce(nullif(trim(p_language), ''), 'en')
  )
  on conflict (workspace_id) do update
    set brand_name = excluded.brand_name,
        website_url = excluded.website_url,
        primary_industry = excluded.primary_industry,
        subdomain_url = excluded.subdomain_url,
        description = excluded.description,
        brand_aliases = excluded.brand_aliases,
        include_subdomains = excluded.include_subdomains,
        domain_variations = excluded.domain_variations,
        metadata = excluded.metadata,
        brand_kit = excluded.brand_kit,
        market = excluded.market,
        language = excluded.language,
        domain_verified_at = case
          when p_reset_verification then null
          else public.brand_profiles.domain_verified_at
        end,
        domain_verification_method = case
          when p_reset_verification then null
          else public.brand_profiles.domain_verification_method
        end,
        domain_verified_host = case
          when p_reset_verification then null
          else public.brand_profiles.domain_verified_host
        end;

  delete from public.social_profiles where social_profiles.workspace_id = v_workspace_id;
  if jsonb_typeof(p_socials) = 'array' and jsonb_array_length(p_socials) > 0 then
    insert into public.social_profiles (workspace_id, platform, profile_url)
    select
      v_workspace_id,
      s->>'platform',
      s->>'profileUrl'
    from jsonb_array_elements(p_socials) as s;
  end if;

  delete from public.competitors where competitors.workspace_id = v_workspace_id;
  if jsonb_typeof(p_competitors) = 'array' and jsonb_array_length(p_competitors) > 0 then
    insert into public.competitors (workspace_id, company_name, website_url)
    select
      v_workspace_id,
      c->>'companyName',
      coalesce(c->>'websiteUrl', '')
    from jsonb_array_elements(p_competitors) as c;
  end if;

  delete from public.kb_prompts where kb_prompts.workspace_id = v_workspace_id;
  delete from public.kb_nodes where kb_nodes.workspace_id = v_workspace_id;

  insert into public.kb_nodes (workspace_id, node_type, name, description, sort_order, metadata)
  select
    v_workspace_id,
    'category',
    t.name,
    'Onboarding topic',
    (t.ord - 1)::integer,
    '{}'::jsonb
  from jsonb_array_elements_text(coalesce(p_topics, '[]'::jsonb)) with ordinality as t(name, ord);

  select n.id
    into v_fallback_node_id
    from public.kb_nodes n
   where n.workspace_id = v_workspace_id
   order by n.sort_order asc, n.created_at asc
   limit 1;

  if v_fallback_node_id is null then
    raise exception 'Failed to save knowledge base';
  end if;

  insert into public.kb_prompts (workspace_id, kb_node_id, prompt_text, source, is_branded)
  select
    v_workspace_id,
    coalesce(
      (
        select n.id
          from public.kb_nodes n
         where n.workspace_id = v_workspace_id
           and n.name = p->>'topic'
         limit 1
      ),
      v_fallback_node_id
    ),
    p->>'text',
    'manual',
    coalesce((p->>'is_branded')::boolean, false)
  from jsonb_array_elements(coalesce(p_prompts, '[]'::jsonb)) as p;

  insert into public.onboarding_states (workspace_id, current_step, completed_at, payload)
  values (
    v_workspace_id,
    6,
    now(),
    coalesce(p_onboarding_payload, '{}'::jsonb)
  )
  on conflict (workspace_id) do update
    set current_step = excluded.current_step,
        completed_at = excluded.completed_at,
        payload = excluded.payload;

  return query select v_workspace_id, v_workspace_slug;
end;
$$;

revoke all on function public.persist_onboarding_tx(
  uuid, uuid, text, text, boolean, text, text, text, text, text,
  jsonb, boolean, jsonb, jsonb, jsonb, text, text, jsonb, jsonb, jsonb, jsonb, jsonb
) from public, anon, authenticated;

grant execute on function public.persist_onboarding_tx(
  uuid, uuid, text, text, boolean, text, text, text, text, text,
  jsonb, boolean, jsonb, jsonb, jsonb, text, text, jsonb, jsonb, jsonb, jsonb, jsonb
) to service_role;
