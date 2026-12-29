-- PROPOSED additive migration — review and generate a timestamped migration
-- with `supabase migration new ...` before moving this SQL into supabase/migrations.
-- Do not apply until the branch build and a Supabase development-branch test pass.

alter table public.ai_tool_discoveries
  add column if not exists normalized_url text;

-- Keep the SQL backfill aligned with normalizeOfficialUrl() in the discovery
-- Edge Function: HTTPS scheme, lowercase hostname, remove www/query/fragment,
-- preserve product path, and remove trailing path slashes.
with source_urls as (
  select
    id,
    split_part(split_part(official_url, '?', 1), '#', 1) as clean_url
  from public.ai_tool_discoveries
)
update public.ai_tool_discoveries as discoveries
set normalized_url = regexp_replace(
  'https://' ||
  lower(regexp_replace(
    split_part(split_part(source_urls.clean_url, '://', 2), '/', 1),
    '^www[.]',
    '',
    'i'
  )) ||
  coalesce(substring(source_urls.clean_url from '^https://[^/]+(.*)$'), ''),
  '/+$',
  ''
)
from source_urls
where discoveries.id = source_urls.id;

alter table public.ai_tool_discoveries
  alter column normalized_url set not null;

-- This old constraint incorrectly limited the table to one product per hostname.
alter table public.ai_tool_discoveries
  drop constraint if exists ai_tool_discoveries_domain_unique;

create unique index if not exists ai_tool_discoveries_normalized_url_unique
  on public.ai_tool_discoveries (normalized_url);
