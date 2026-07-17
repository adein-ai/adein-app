-- Visibility V2: persist citation-mismatch flags and sentiment instead of
-- discarding them after parsing. These are tracked separately from the
-- composite score (spec Section 10 edge cases + Section 9 Issue "sentiment
-- flagged separately"), not new score inputs.

alter table public.visibility_samples
  add column if not exists cited_without_mention boolean not null default false;

alter table public.visibility_samples
  add column if not exists mention_without_citation boolean not null default false;

alter table public.visibility_samples
  add column if not exists sentiment text;

alter table public.visibility_samples
  drop constraint if exists visibility_samples_sentiment_chk;

alter table public.visibility_samples
  add constraint visibility_samples_sentiment_chk
    check (sentiment is null or sentiment in ('positive', 'neutral', 'mixed', 'negative'));
