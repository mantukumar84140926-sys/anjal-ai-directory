#!/usr/bin/env bash
set -euo pipefail
export PGHOST="${PGHOST:-127.0.0.1}"
export PGPORT="${PGPORT:-5432}"
export PGDATABASE="${PGDATABASE:-anjal_test}"
export PGUSER="${PGUSER:-postgres}"
export PGPASSWORD="${PGPASSWORD:-postgres}"

psql -v ON_ERROR_STOP=1 <<'SQL'
do $$
begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end
$$;
create schema if not exists auth;
create table if not exists auth.users(id uuid primary key);
create or replace function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
insert into auth.users(id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222')
on conflict do nothing;
SQL

psql -v ON_ERROR_STOP=1 -f supabase/proposals/user_reviews_personalization.sql

psql -v ON_ERROR_STOP=1 <<'SQL'
do $$
begin
  if not (select relrowsecurity from pg_class where oid='public.tool_reviews'::regclass) then raise exception 'RLS missing on tool_reviews'; end if;
  if not (select relrowsecurity from pg_class where oid='public.tool_favorites'::regclass) then raise exception 'RLS missing on tool_favorites'; end if;
  if not (select relrowsecurity from pg_class where oid='public.user_preferences'::regclass) then raise exception 'RLS missing on user_preferences'; end if;
  if has_table_privilege('anon','public.tool_reviews','INSERT') then raise exception 'anon must not insert reviews'; end if;
  if has_column_privilege('anon','public.tool_reviews','user_id','SELECT') then raise exception 'anon must not read reviewer user IDs'; end if;
  if not has_column_privilege('anon','public.tool_reviews','review_text','SELECT') then raise exception 'anon must read approved review content'; end if;
  if not has_column_privilege('authenticated','public.tool_reviews','user_id','SELECT') then raise exception 'authenticated must read own review identity for RLS-scoped lookup'; end if;
  if has_table_privilege('anon','public.tool_favorites','SELECT') then raise exception 'anon must not read favorites'; end if;
end
$$;
SQL

# User A creates a pending review, favorite, and category preference.
psql -v ON_ERROR_STOP=1 <<'SQL'
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
insert into public.tool_reviews(user_id,tool_slug,display_name,rating,review_text,status)
values ('11111111-1111-4111-8111-111111111111','sample-tool','Reviewer A',5,'A useful test review with enough detail.','pending');
insert into public.tool_favorites(user_id,tool_slug)
values ('11111111-1111-4111-8111-111111111111','sample-tool');
insert into public.user_preferences(user_id,preferred_categories)
values ('11111111-1111-4111-8111-111111111111',array['coding'])
on conflict(user_id) do update set preferred_categories=excluded.preferred_categories;
insert into public.user_preferences(user_id,preferred_categories)
values ('11111111-1111-4111-8111-111111111111',array['coding','research'])
on conflict(user_id) do update set preferred_categories=excluded.preferred_categories;
do $
begin
  if (select count(*) from public.tool_reviews) <> 1 then raise exception 'Owner cannot read own pending review'; end if;
  if (select count(*) from public.tool_favorites) <> 1 then raise exception 'Owner cannot read own favorite'; end if;
  if (select count(*) from public.user_preferences where preferred_categories=array['coding','research']) <> 1 then raise exception 'Owner preferences upsert failed'; end if;
  raise notice 'PASS: owner can read own pending review, favorite and saved preferences';
end
$;
reset role;
SQL

# User B must not see User A's pending review, favorites, or preferences.
psql -v ON_ERROR_STOP=1 <<'SQL'
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
do $
begin
  if (select count(*) from public.tool_reviews) <> 0 then raise exception 'Other user can read pending review'; end if;
  if (select count(*) from public.tool_favorites) <> 0 then raise exception 'Other user can read favorites'; end if;
  if (select count(*) from public.user_preferences) <> 0 then raise exception 'Other user can read preferences'; end if;
  raise notice 'PASS: other users cannot read pending reviews, favorites or preferences';
end
$;
reset role;
SQL

# A signed-in user cannot promote their own pending review to approved.
if psql -v ON_ERROR_STOP=1 <<'SQL'
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
update public.tool_reviews set status='approved' where tool_slug='sample-tool';
SQL
then
  echo "ERROR: authenticated user unexpectedly changed review moderation status"
  exit 1
else
  echo "PASS: authenticated user cannot change moderation status"
fi

# Only the service-side owner/moderator can approve; approved reviews become public.
psql -v ON_ERROR_STOP=1 <<'SQL'
update public.tool_reviews set status='approved' where tool_slug='sample-tool';
set role anon;
do $
begin
  if (select count(*) from public.tool_reviews where tool_slug='sample-tool') <> 1 then raise exception 'Anon cannot read approved review'; end if;
  raise notice 'PASS: anon can read approved reviews';
end
$;
reset role;
select 'PASS: review, favorites and personalization RLS smoke test' as result;
SQL
