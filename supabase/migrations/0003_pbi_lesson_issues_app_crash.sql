-- Allow page crashes (app/error.tsx) to be reported alongside lesson problems.
alter table public.pbi_lesson_issues drop constraint pbi_lesson_issues_kind_check;
alter table public.pbi_lesson_issues add constraint pbi_lesson_issues_kind_check
  check (kind = any (array['reference-failed','checker-error','engine-failed','selftest-failed','app-crash']));
