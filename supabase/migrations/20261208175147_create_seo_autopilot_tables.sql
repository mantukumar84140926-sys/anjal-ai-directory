create table if not exists public.seo_autopilot_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'completed', 'partial', 'failed')),
  urls_discovered integer not null default 0 check (urls_discovered >= 0),
  urls_checked integer not null default 0 check (urls_checked >= 0),
  issue_count integer not null default 0 check (issue_count >= 0),
  error_summary text,
  metrics jsonb not null default '{}'::jsonb
);

create table if not exists public.seo_autopilot_issues (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.seo_autopilot_runs(id) on delete cascade,
  url text not null,
  issue_code text not null,
  severity text not null check (severity in ('critical', 'high', 'medium', 'low')),
  message text not null,
  recommendation text not null,
  observed_value text,
  created_at timestamptz not null default now()
);

create index if not exists seo_autopilot_runs_started_at_idx
  on public.seo_autopilot_runs (started_at desc);
create index if not exists seo_autopilot_issues_run_id_idx
  on public.seo_autopilot_issues (run_id);
create index if not exists seo_autopilot_issues_url_idx
  on public.seo_autopilot_issues (url);
create index if not exists seo_autopilot_issues_code_idx
  on public.seo_autopilot_issues (issue_code);

alter table public.seo_autopilot_runs enable row level security;
alter table public.seo_autopilot_issues enable row level security;
revoke all on table public.seo_autopilot_runs from anon, authenticated;
revoke all on table public.seo_autopilot_issues from anon, authenticated;
grant all on table public.seo_autopilot_runs to service_role;
grant all on table public.seo_autopilot_issues to service_role;

select cron.schedule(
  'seo-autopilot-daily',
  '15 5 * * *',
  $$
    select net.http_post(
      url := 'https://fqxxsibgrzbkncyymjqk.supabase.co/functions/v1/seo-autopilot-audit',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-autopilot-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ai_tool_autopilot_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 180000
    );
  $$
);
