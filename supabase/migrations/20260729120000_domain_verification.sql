-- Domain-ownership verification.
-- Nothing previously proved a user controlled the domain they entered, so any
-- user could point the audit crawler at a third party's site using our server
-- IP. Onboarding stays frictionless; crawl-dependent features (GEO audit,
-- page checks) require a verified domain.

alter table public.brand_profiles
  add column if not exists domain_verification_token text;

alter table public.brand_profiles
  add column if not exists domain_verified_at timestamptz;

alter table public.brand_profiles
  add column if not exists domain_verification_method text;

alter table public.brand_profiles
  drop constraint if exists brand_profiles_domain_verification_method_chk;

alter table public.brand_profiles
  add constraint brand_profiles_domain_verification_method_chk
    check (domain_verification_method is null
           or domain_verification_method in ('dns_txt', 'meta_tag'));
