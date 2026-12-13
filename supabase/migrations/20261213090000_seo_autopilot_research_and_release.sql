-- SEO Autopilot research, content proposals, internal links and release evidence.
create table if not exists public.seo_competitor_sources (
  id uuid primary key default gen_random_uuid(),
  domain text not null unique,
  sitemap_url text,
  active boolean not null default true,
  last_crawled_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
create table if not exists public.seo_competitor_pages (
  id uuid primary key default gen_random_uuid(),
  domain text not null,
  page_url text not null unique,
  title text,
  description text,
  h1 text,
  headings text[] not null default '{}',
  topic_terms text[] not null default '{}',
  fetched_at timestamptz not null default now()
);
create index if not exists seo_competitor_pages_domain_idx on public.seo_competitor_pages(domain);
create table if not exists public.seo_content_change_proposals (
  id uuid primary key default gen_random_uuid(),
  target_url text not null,
  change_type text not null check (change_type in ('title','meta_description','content_outline','ranking_refresh')),
  current_value text,
  proposed_value text,
  rationale text not null,
  evidence jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','approved','rejected','implemented','rolled_back')),
  backup jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists seo_content_proposal_dedupe_idx on public.seo_content_change_proposals(target_url,change_type,proposed_value);
create index if not exists seo_content_proposals_status_idx on public.seo_content_change_proposals(status,created_at desc);
create table if not exists public.seo_internal_link_proposals (
  id uuid primary key default gen_random_uuid(),
  source_url text not null,
  target_url text not null,
  anchor_text text not null,
  rationale text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','implemented')),
  created_at timestamptz not null default now(),
  unique(source_url,target_url,anchor_text)
);
create table if not exists public.seo_sitemap_submission_log (
  id uuid primary key default gen_random_uuid(),
  sitemap_url text not null,
  submitted_at timestamptz not null default now(),
  http_status integer,
  response_body text,
  success boolean not null default false
);
create table if not exists public.seo_release_backups (
  id uuid primary key default gen_random_uuid(),
  branch_name text,
  commit_sha text,
  snapshot jsonb not null default '{}'::jsonb,
  checks jsonb not null default '{}'::jsonb,
  status text not null default 'prepared' check (status in ('prepared','tested','published','rolled_back','blocked')),
  created_at timestamptz not null default now()
);
alter table public.seo_competitor_sources enable row level security;
alter table public.seo_competitor_pages enable row level security;
alter table public.seo_content_change_proposals enable row level security;
alter table public.seo_internal_link_proposals enable row level security;
alter table public.seo_sitemap_submission_log enable row level security;
alter table public.seo_release_backups enable row level security;
insert into public.seo_competitor_sources(domain,sitemap_url) values
 ('toolify.ai','https://www.toolify.ai/sitemap.xml'),
 ('futurepedia.io','https://www.futurepedia.io/sitemap.xml'),
 ('theresanaiforthat.com','https://www.theresanaiforthat.com/sitemap.xml'),
 ('aitools.fyi','https://aitools.fyi/sitemap.xml')
on conflict(domain) do nothing;
