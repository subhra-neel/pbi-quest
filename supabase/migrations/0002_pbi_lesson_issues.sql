-- PBI Quest: automatic reports when a lesson (not the learner) is at fault,
-- e.g. a reference solution that fails, a chart checker that crashes, or a
-- package that won't install. Write-only from the app; read in the dashboard.

create table if not exists public.pbi_lesson_issues (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  exercise_id text not null check (char_length(exercise_id) <= 80),
  kind text not null check (kind in ('reference-failed', 'checker-error', 'engine-failed', 'selftest-failed')),
  message text not null check (char_length(message) <= 2000),
  app_version text check (char_length(app_version) <= 80),
  user_agent text check (char_length(user_agent) <= 400)
);

comment on table public.pbi_lesson_issues is 'PBI Quest lesson problems reported automatically by the browser. Insert-only for clients.';

create index if not exists pbi_lesson_issues_created_idx on public.pbi_lesson_issues (created_at desc);

alter table public.pbi_lesson_issues enable row level security;

drop policy if exists "pbi_lesson_issues: anyone can report" on public.pbi_lesson_issues;
create policy "pbi_lesson_issues: anyone can report" on public.pbi_lesson_issues
  for insert to anon, authenticated with check (true);
-- No select/update/delete policies: reports are only readable with the service role (dashboard / SQL editor).
