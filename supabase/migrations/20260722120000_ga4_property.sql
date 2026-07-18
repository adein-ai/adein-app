-- AI Insights: GA4 property connection (per workspace).

alter table public.brand_profiles
  add column if not exists ga4_property_id text;
