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
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end
$$;

create table public.gsc_search_analytics_daily(id integer);
create table public.gsc_url_inspection_cursor(id integer);
create table public.gsc_url_inspection_status(id integer);
create table public.seo_autopilot_daily_reports(id integer);
create table public.seo_autopilot_recommendations(id integer);
create table public.seo_competitor_pages(id integer);
create table public.seo_competitor_sources(id integer);
create table public.seo_content_change_proposals(id integer);
create table public.seo_internal_link_proposals(id integer);
create table public.seo_release_backups(id integer);
create table public.seo_sitemap_submission_log(id integer);

alter table public.gsc_search_analytics_daily enable row level security;
alter table public.gsc_url_inspection_cursor enable row level security;
alter table public.gsc_url_inspection_status enable row level security;
alter table public.seo_autopilot_daily_reports enable row level security;
alter table public.seo_autopilot_recommendations enable row level security;
alter table public.seo_competitor_pages enable row level security;
alter table public.seo_competitor_sources enable row level security;
alter table public.seo_content_change_proposals enable row level security;
alter table public.seo_internal_link_proposals enable row level security;
alter table public.seo_release_backups enable row level security;
alter table public.seo_sitemap_submission_log enable row level security;

grant all on all tables in schema public to anon, authenticated, service_role;
SQL

psql -v ON_ERROR_STOP=1 -f docs/database/seo-autopilot-private-table-grants.sql

psql -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare
  t text;
  tables text[] := array[
    'gsc_search_analytics_daily','gsc_url_inspection_cursor','gsc_url_inspection_status',
    'seo_autopilot_daily_reports','seo_autopilot_recommendations','seo_competitor_pages',
    'seo_competitor_sources','seo_content_change_proposals','seo_internal_link_proposals',
    'seo_release_backups','seo_sitemap_submission_log'
  ];
  privilege text;
  privileges text[] := array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'];
begin
  foreach t in array tables loop
    if not coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.'||t)),false) then
      raise exception 'RLS unexpectedly disabled on %', t;
    end if;
    foreach privilege in array privileges loop
      if has_table_privilege('anon','public.'||t,privilege) then
        raise exception 'anon still has % on %', privilege,t;
      end if;
      if has_table_privilege('authenticated','public.'||t,privilege) then
        raise exception 'authenticated still has % on %', privilege,t;
      end if;
      if not has_table_privilege('service_role','public.'||t,privilege) then
        raise exception 'service_role missing % on %', privilege,t;
      end if;
    end loop;
  end loop;
end
$$;
select 'PASS: 11 internal tables deny anon/authenticated and retain service_role access' as result;
SQL
