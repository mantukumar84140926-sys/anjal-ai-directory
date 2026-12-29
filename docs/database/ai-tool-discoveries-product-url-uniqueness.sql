-- PROPOSED additive migration — review and generate a timestamped migration
-- with `supabase migration new ...` before moving this SQL into supabase/migrations.
-- Do not apply until the branch build and a Supabase development-branch test pass.

alter table public.ai_tool_discoveries
  add column if not exists normalized_url text;

update public.ai_tool_discoveries
set normalized_url = regexp_replace(
  regexp_replace(
    split_part(split_part(official_url, '?', 1), '#', 1),
    '^https://www[.]',
    'https://',
    'i'
  ),
  '/+$',
  ''
)
where normalized_url is null;

alter table public.ai_tool_discoveries
  alter column normalized_url set not null;

-- This old constraint incorrectly limited the table to one product per hostname.
alter table public.ai_tool_discoveries
  drop constraint if exists ai_tool_discoveries_domain_unique;

create unique index if not exists ai_tool_discoveries_normalized_url_unique
  on public.ai_tool_discoveries (normalized_url);
