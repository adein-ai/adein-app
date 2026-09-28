-- Day 0 grant for the seven dry-run brands. Run ONLY with the founder's yes, after all seven
-- accounts have signed up and finished onboarding, and BEFORE anyone presses Run Now.
-- Idempotent: re-running updates the same rows.
--
-- Effect per workspace owned by shuklatejanshu+dryrun01..07@gmail.com:
--   entitlements: standard plan, manual grant, active until 2026-10-31, Claude add-on,
--                 grant_reason 'dry-run ...' (turns on the Days 2-12 schedule in scheduler.ts)
--   brand_profiles: no hard spend cap (2026-09-29: the reservation-based cap blocked real work because
--                   in-flight worst-case ceilings of ~$1/prompt stack up across parallel engines);
--                   spend_cap_since = now() so the status email measures spend from Day 0; not paused

with targets as (
  select m.workspace_id, u.email
  from auth.users u
  join public.workspace_members m on m.user_id = u.id
  where u.email ~ '^shuklatejanshu\+dryrun0[1-7]@gmail\.com$'
)
insert into public.entitlements (workspace_id, plan, source, access_state, addons, trial_ends_at, grant_reason, granted_at)
select workspace_id, 'standard', 'manual', 'active', '["claude"]'::jsonb, '2026-10-31T00:00:00Z', 'dry-run 2026-09 ' || email, now()
from targets
on conflict (workspace_id) do update set
  plan = excluded.plan, source = excluded.source, access_state = excluded.access_state,
  addons = excluded.addons, trial_ends_at = excluded.trial_ends_at,
  grant_reason = excluded.grant_reason, granted_at = excluded.granted_at;

update public.brand_profiles b
set spend_cap_usd = null, spend_cap_since = now(), visibility_paused = false
from public.workspace_members m join auth.users u on u.id = m.user_id
where b.workspace_id = m.workspace_id and u.email ~ '^shuklatejanshu\+dryrun0[1-7]@gmail\.com$';

-- Verify: expect 7 rows, each active, claude, cap null, prompts = 20 and branded <= 6.
-- Any other prompt count: fix it in the app before pressing Run Now (Run Now refuses it anyway).
select u.email, w.name, e.access_state, e.addons, left(e.grant_reason, 30) reason, b.spend_cap_usd,
       (select count(*) from public.kb_prompts p where p.workspace_id = w.id) prompts,
       (select count(*) from public.kb_prompts p where p.workspace_id = w.id and p.is_branded) branded
from auth.users u
join public.workspace_members m on m.user_id = u.id
join public.workspaces w on w.id = m.workspace_id
left join public.entitlements e on e.workspace_id = w.id
left join public.brand_profiles b on b.workspace_id = w.id
where u.email ~ '^shuklatejanshu\+dryrun0[1-7]@gmail\.com$'
order by u.email;
