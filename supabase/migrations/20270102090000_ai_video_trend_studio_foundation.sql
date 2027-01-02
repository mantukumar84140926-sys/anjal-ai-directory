-- AI Video Trend Studio: additive, private-by-default content pipeline foundation.
-- This migration does not modify existing Prompt Library tables or public routes.
-- Publishing and downloads require an approved pack plus verified asset licensing.

create table if not exists public.video_trend_packs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  source_url text,
  source_provider text,
  source_metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(source_metadata) = 'object'),
  research_score integer check (research_score between 0 and 1000),
  trend_summary text not null,
  content_hash text not null unique,
  status text not null default 'draft'
    check (status in ('draft', 'review', 'approved', 'published', 'rejected', 'archived')),
  quality_score integer check (quality_score between 0 and 100),
  license_review_status text not null default 'pending'
    check (license_review_status in ('pending', 'passed', 'blocked', 'not_required')),
  duplicate_of uuid references public.video_trend_packs(id) on delete set null,
  researched_at timestamptz not null default now(),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (duplicate_of is null or duplicate_of <> id),
  check (status <> 'published' or (quality_score is not null and quality_score >= 80 and license_review_status in ('passed', 'not_required')))
);

create index if not exists video_trend_packs_status_idx
  on public.video_trend_packs(status, researched_at desc);
create index if not exists video_trend_packs_published_idx
  on public.video_trend_packs(published_at desc) where status = 'published';

create table if not exists public.video_trend_pack_localizations (
  id uuid primary key default gen_random_uuid(),
  pack_id uuid not null references public.video_trend_packs(id) on delete cascade,
  locale text not null check (locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  title text not null,
  summary text not null,
  seo_title text,
  seo_description text,
  scene_prompts jsonb not null default '[]'::jsonb check (jsonb_typeof(scene_prompts) = 'array'),
  instructions jsonb not null default '{}'::jsonb check (jsonb_typeof(instructions) = 'object'),
  translation_status text not null default 'draft'
    check (translation_status in ('draft', 'review', 'approved', 'published', 'rejected')),
  quality_score integer check (quality_score between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (pack_id, locale),
  check (translation_status <> 'published' or (quality_score is not null and quality_score >= 85))
);

create index if not exists video_trend_localizations_locale_idx
  on public.video_trend_pack_localizations(locale, translation_status);

create table if not exists public.video_trend_assets (
  id uuid primary key default gen_random_uuid(),
  pack_id uuid not null references public.video_trend_packs(id) on delete cascade,
  localization_id uuid references public.video_trend_pack_localizations(id) on delete cascade,
  asset_type text not null
    check (asset_type in ('reference_video', 'audio', 'music', 'thumbnail', 'guide', 'other')),
  storage_path text,
  external_url text,
  mime_type text,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  checksum_sha256 text,
  license_type text not null default 'unknown'
    check (license_type in ('original', 'cc0', 'cc_by', 'cc_by_sa', 'licensed', 'public_domain', 'unknown', 'restricted')),
  license_source_url text,
  attribution text,
  license_verified_at timestamptz,
  status text not null default 'pending'
    check (status in ('pending', 'verified', 'blocked', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (storage_path is not null or external_url is not null),
  check (status <> 'published' or (license_verified_at is not null and license_type not in ('unknown', 'restricted')))
);

create index if not exists video_trend_assets_pack_idx
  on public.video_trend_assets(pack_id, asset_type);
create unique index if not exists video_trend_assets_checksum_idx
  on public.video_trend_assets(checksum_sha256) where checksum_sha256 is not null;

create table if not exists public.video_trend_pipeline_runs (
  id uuid primary key default gen_random_uuid(),
  run_date date not null default current_date,
  status text not null default 'running'
    check (status in ('running', 'completed', 'partial', 'failed')),
  trends_found integer not null default 0 check (trends_found >= 0),
  packs_created integer not null default 0 check (packs_created >= 0),
  packs_published integer not null default 0 check (packs_published >= 0),
  assets_blocked integer not null default 0 check (assets_blocked >= 0),
  error_summary text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists video_trend_pipeline_runs_date_idx
  on public.video_trend_pipeline_runs(run_date desc, started_at desc);

alter table public.video_trend_packs enable row level security;
alter table public.video_trend_pack_localizations enable row level security;
alter table public.video_trend_assets enable row level security;
alter table public.video_trend_pipeline_runs enable row level security;

-- Anonymous/authenticated visitors can only read fully published, quality-passed content.
drop policy if exists public_read_published_video_trend_packs on public.video_trend_packs;
create policy public_read_published_video_trend_packs
  on public.video_trend_packs for select to anon, authenticated
  using (status = 'published' and quality_score >= 80 and license_review_status in ('passed', 'not_required'));

drop policy if exists public_read_published_video_trend_localizations on public.video_trend_pack_localizations;
create policy public_read_published_video_trend_localizations
  on public.video_trend_pack_localizations for select to anon, authenticated
  using (
    translation_status = 'published'
    and quality_score >= 85
    and exists (
      select 1 from public.video_trend_packs p
      where p.id = pack_id
        and p.status = 'published'
        and p.quality_score >= 80
        and p.license_review_status in ('passed', 'not_required')
    )
  );

drop policy if exists public_read_verified_published_video_trend_assets on public.video_trend_assets;
create policy public_read_verified_published_video_trend_assets
  on public.video_trend_assets for select to anon, authenticated
  using (
    status = 'published'
    and license_verified_at is not null
    and license_type not in ('unknown', 'restricted')
    and exists (
      select 1 from public.video_trend_packs p
      where p.id = pack_id
        and p.status = 'published'
        and p.quality_score >= 80
        and p.license_review_status in ('passed', 'not_required')
    )
    and (
      localization_id is null
      or exists (
        select 1 from public.video_trend_pack_localizations l
        where l.id = localization_id
          and l.translation_status = 'published'
          and l.quality_score >= 85
      )
    )
  );

-- Pipeline run history is private. No public policies are created for it.
revoke all on public.video_trend_packs from anon, authenticated;
revoke all on public.video_trend_pack_localizations from anon, authenticated;
revoke all on public.video_trend_assets from anon, authenticated;
revoke all on public.video_trend_pipeline_runs from anon, authenticated;
grant select on public.video_trend_packs to anon, authenticated;
grant select on public.video_trend_pack_localizations to anon, authenticated;
grant select on public.video_trend_assets to anon, authenticated;
grant all on public.video_trend_packs to service_role;
grant all on public.video_trend_pack_localizations to service_role;
grant all on public.video_trend_assets to service_role;
grant all on public.video_trend_pipeline_runs to service_role;

comment on table public.video_trend_packs is
  'AI Video Trend Studio canonical packs; public visibility is restricted to quality- and license-approved published rows.';
comment on table public.video_trend_pack_localizations is
  'Reviewed locale-specific pack content; English (en) is intended as the default global publishing language, with Hindi (hi) supported equally.';
comment on table public.video_trend_assets is
  'Reference and downloadable media assets; publication requires explicit license verification.';
comment on table public.video_trend_pipeline_runs is
  'Private daily automation run ledger; service-role pipeline access only.';
