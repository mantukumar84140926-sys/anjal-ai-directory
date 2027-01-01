#!/usr/bin/env bash
set -euo pipefail

export PGHOST="${PGHOST:-127.0.0.1}"
export PGPORT="${PGPORT:-5432}"
export PGDATABASE="${PGDATABASE:-anjal_test}"
export PGUSER="${PGUSER:-postgres}"
export PGPASSWORD="${PGPASSWORD:-postgres}"

psql -v ON_ERROR_STOP=1 <<'SQL'
create extension if not exists pgcrypto;

create table public.ai_tool_discoveries (
  id uuid primary key default gen_random_uuid(),
  official_url text not null,
  normalized_domain text not null,
  constraint ai_tool_discoveries_domain_unique unique (normalized_domain)
);

insert into public.ai_tool_discoveries (official_url, normalized_domain)
values ('https://www.example.ai/product-a/?utm_source=test#section', 'example.ai');
SQL

# Exercise the actual CLI-generated migration committed to this branch.
psql -v ON_ERROR_STOP=1 -f supabase/migrations/20261229054617_all_plus_product_url_uniqueness.sql

psql -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare
  actual text;
begin
  select normalized_url into actual
  from public.ai_tool_discoveries
  where normalized_domain = 'example.ai';

  if actual is distinct from 'https://example.ai/product-a' then
    raise exception 'Unexpected backfilled normalized_url: %', actual;
  end if;
end
$$;

-- A second product on the same hostname must now be accepted.
insert into public.ai_tool_discoveries (official_url, normalized_domain, normalized_url)
values ('https://example.ai/product-b', 'example.ai', 'https://example.ai/product-b');

-- A www/query variant of the same product must be rejected by the unique index.
do $$
begin
  begin
    insert into public.ai_tool_discoveries (official_url, normalized_domain, normalized_url)
    values ('https://www.example.ai/product-a/?ref=another', 'example.ai', 'https://example.ai/product-a');
    raise exception 'Duplicate canonical product URL was unexpectedly accepted';
  exception
    when unique_violation then
      null;
  end;
end
$$;

do $$
begin
  if (select count(*) from public.ai_tool_discoveries) <> 2 then
    raise exception 'Expected exactly two distinct products after migration smoke test';
  end if;
end
$$;

select 'PASS: CLI migration backfill, same-host products, and duplicate URL protection' as result;
SQL
