create table if not exists public.ai_tool_publish_notification_outbox (
  id uuid primary key default gen_random_uuid(),
  discovery_id uuid not null unique references public.ai_tool_discoveries(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'sent', 'no_subscribers')),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

alter table public.ai_tool_publish_notification_outbox enable row level security;
revoke all on table public.ai_tool_publish_notification_outbox from anon, authenticated;
grant all on table public.ai_tool_publish_notification_outbox to service_role;

create or replace function public.enqueue_ai_tool_publish_notification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.verification_status = 'verified'
     and new.publication_status = 'published'
     and (tg_op = 'INSERT'
          or old.verification_status is distinct from 'verified'
          or old.publication_status is distinct from 'published') then
    insert into public.ai_tool_publish_notification_outbox (discovery_id)
    values (new.id)
    on conflict (discovery_id) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.enqueue_ai_tool_publish_notification() from public, anon, authenticated;

drop trigger if exists ai_tool_publish_notification_enqueue on public.ai_tool_discoveries;
create trigger ai_tool_publish_notification_enqueue
after insert or update of verification_status, publication_status on public.ai_tool_discoveries
for each row execute function public.enqueue_ai_tool_publish_notification();
