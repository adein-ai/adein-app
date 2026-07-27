-- Persist the audit issue list so restored audits keep full fidelity.
-- Null (not '[]') for pre-migration rows: null = "not recorded", never "zero issues".
alter table public.geo_audits add column if not exists issues jsonb;
