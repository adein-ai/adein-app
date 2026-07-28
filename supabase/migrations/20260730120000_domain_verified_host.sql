-- Bind domain verification to the exact host that was proven.
-- A boolean flag survives a website_url rewrite (onboarding re-submit, races);
-- comparing the stored host against the current one closes that class of bug.
alter table public.brand_profiles
  add column if not exists domain_verified_host text;

-- Backfill existing verified rows from their current website_url so nobody
-- loses verification when this ships.
update public.brand_profiles
set domain_verified_host = lower(
  regexp_replace(
    split_part(regexp_replace(website_url, '^https?://', ''), '/', 1),
    '^www\.', ''
  )
)
where domain_verified_at is not null
  and domain_verified_host is null
  and coalesce(website_url, '') <> '';
