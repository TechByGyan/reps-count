-- Reps Count update (24 Nov 2026). Paste into Supabase → SQL Editor → New query → Run.
-- Safe to run more than once. (Already included in schema.sql for fresh setups.)

-- 1. Usernames may contain single spaces between words, e.g. "gyan singh" (shown as GYAN SINGH).
--    Still 3–20 characters, stored in lower case.
alter table public.profiles drop constraint if exists username_format;
alter table public.profiles add constraint username_format
  check (username ~ '^[a-z0-9_]+( [a-z0-9_]+)*$' and char_length(username) between 3 and 20);

-- 2. Alternating exercises: 'A' / 'B' exercises in a day take turns
--    (e.g. Deadlift one week, Bent Over Row the next). Null = every time.
alter table public.plan_exercises add column if not exists rotation text;
alter table public.plan_exercises drop constraint if exists rotation_values;
alter table public.plan_exercises add constraint rotation_values check (rotation is null or rotation in ('A', 'B'));

-- 3. (From 23 Nov, in case it wasn't run yet) one row per logged set.
delete from public.set_logs s
using public.set_logs keep
where s.workout_id = keep.workout_id
  and s.plan_exercise_id = keep.plan_exercise_id
  and s.set_number = keep.set_number
  and (s.logged_at, s.id) > (keep.logged_at, keep.id);
create unique index if not exists set_logs_one_per_set
  on public.set_logs (workout_id, plan_exercise_id, set_number);

-- Make the API notice the new column straight away.
notify pgrst, 'reload schema';

-- Show any existing account that looks like GYAN SINGH (so an old one can be removed).
select id, username, created_at from public.profiles
where replace(replace(username, '_', ''), ' ', '') like '%gyan%';
