-- Recommendation Quality V2: marketplaces and retailers where a brand sells.
alter table public.brand_profiles
  add column if not exists sales_channels jsonb not null default '[]'::jsonb;

comment on column public.brand_profiles.sales_channels is
  'Up to 20 sales channels: [{"retailer": "registry-domain|own_site|other", "url": "https URL or null"}].';
