-- PROPOSAL ONLY: do not apply to production until the user approves.
-- User reviews are authenticated, one-per-user-per-tool, and hidden until moderated.
-- Favorites and category preferences are private to the signed-in user.

create table if not exists public.tool_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tool_slug text not null check (char_length(tool_slug) between 1 and 160),
  display_name text not null check (char_length(display_name) between 2 and 60),
  rating smallint not null check (rating between 1 and 5),
  review_text text not null check (char_length(review_text) between 20 and 1200),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tool_reviews_user_tool_unique unique (user_id, tool_slug)
);
create index if not exists tool_reviews_public_idx on public.tool_reviews(tool_slug, status, created_at desc);

alter table public.tool_reviews enable row level security;
drop policy if exists tool_reviews_read_approved_or_own on public.tool_reviews;
create policy tool_reviews_read_approved_or_own on public.tool_reviews
  for select to anon, authenticated
  using (status = 'approved' or (select auth.uid()) = user_id);
drop policy if exists tool_reviews_insert_own_pending on public.tool_reviews;
create policy tool_reviews_insert_own_pending on public.tool_reviews
  for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'pending');
drop policy if exists tool_reviews_update_own_pending on public.tool_reviews;
create policy tool_reviews_update_own_pending on public.tool_reviews
  for update to authenticated
  using ((select auth.uid()) = user_id and status = 'pending')
  with check ((select auth.uid()) = user_id and status = 'pending');
drop policy if exists tool_reviews_delete_own_pending on public.tool_reviews;
create policy tool_reviews_delete_own_pending on public.tool_reviews
  for delete to authenticated
  using ((select auth.uid()) = user_id and status = 'pending');
revoke all on public.tool_reviews from anon, authenticated;
grant select (id, user_id, tool_slug, display_name, rating, review_text, status, created_at, updated_at) on public.tool_reviews to authenticated;
grant select (id, tool_slug, display_name, rating, review_text, status, created_at, updated_at) on public.tool_reviews to anon;
grant insert (user_id, tool_slug, display_name, rating, review_text, status) on public.tool_reviews to authenticated;
grant update (display_name, rating, review_text, updated_at) on public.tool_reviews to authenticated;
grant delete on public.tool_reviews to authenticated;

create table if not exists public.tool_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  tool_slug text not null check (char_length(tool_slug) between 1 and 160),
  created_at timestamptz not null default now(),
  primary key (user_id, tool_slug)
);
alter table public.tool_favorites enable row level security;
drop policy if exists tool_favorites_owner_select on public.tool_favorites;
create policy tool_favorites_owner_select on public.tool_favorites for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists tool_favorites_owner_insert on public.tool_favorites;
create policy tool_favorites_owner_insert on public.tool_favorites for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists tool_favorites_owner_delete on public.tool_favorites;
create policy tool_favorites_owner_delete on public.tool_favorites for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.tool_favorites from anon, authenticated;
grant select (user_id, tool_slug, created_at) on public.tool_favorites to authenticated;
grant insert (user_id, tool_slug) on public.tool_favorites to authenticated;
grant delete on public.tool_favorites to authenticated;

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferred_categories text[] not null default '{}',
  updated_at timestamptz not null default now(),
  constraint user_preferences_category_count check (cardinality(preferred_categories) <= 20)
);
alter table public.user_preferences enable row level security;
drop policy if exists user_preferences_owner_select on public.user_preferences;
create policy user_preferences_owner_select on public.user_preferences for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists user_preferences_owner_insert on public.user_preferences;
create policy user_preferences_owner_insert on public.user_preferences for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists user_preferences_owner_update on public.user_preferences;
create policy user_preferences_owner_update on public.user_preferences for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
revoke all on public.user_preferences from anon, authenticated;
grant select (user_id, preferred_categories, updated_at) on public.user_preferences to authenticated;
grant insert (user_id, preferred_categories, updated_at) on public.user_preferences to authenticated;
grant update (preferred_categories, updated_at) on public.user_preferences to authenticated;
