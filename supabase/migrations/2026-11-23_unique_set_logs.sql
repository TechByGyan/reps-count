-- One row per set: a set of a planned exercise can only be logged once per workout.
-- Safety net for quick repeated taps or two devices logging the same set.
-- Safe to run more than once.

-- 1. Remove existing duplicates, keeping the earliest log of each set.
delete from public.set_logs s
using public.set_logs keep
where s.workout_id = keep.workout_id
  and s.plan_exercise_id = keep.plan_exercise_id
  and s.set_number = keep.set_number
  and (s.logged_at, s.id) > (keep.logged_at, keep.id);

-- 2. Stop new duplicates. Rows whose exercise was deleted from the plan
--    (plan_exercise_id is null) are not affected.
create unique index if not exists set_logs_one_per_set
  on public.set_logs (workout_id, plan_exercise_id, set_number);
