-- PBI Quest: one row of saved progress per learner.
-- Lives alongside other apps in the same Supabase project, so everything is prefixed pbi_.

create table if not exists public.pbi_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

comment on table public.pbi_progress is 'PBI Quest learner progress (XP, streak, completed lessons, mistakes), one row per user.';

alter table public.pbi_progress enable row level security;

drop policy if exists "pbi_progress: read own" on public.pbi_progress;
create policy "pbi_progress: read own" on public.pbi_progress
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "pbi_progress: insert own" on public.pbi_progress;
create policy "pbi_progress: insert own" on public.pbi_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "pbi_progress: update own" on public.pbi_progress;
create policy "pbi_progress: update own" on public.pbi_progress
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "pbi_progress: delete own" on public.pbi_progress;
create policy "pbi_progress: delete own" on public.pbi_progress
  for delete to authenticated using ((select auth.uid()) = user_id);
