-- Repcount update (22 Nov 2026): each set can have its own weight and reps.
-- Paste into Supabase → SQL Editor → New query → Run. Safe to run more than once.
-- (Already included in schema.sql for fresh setups.)

alter table public.plan_exercises add column if not exists set_targets jsonb;

alter table public.plan_exercises drop constraint if exists set_targets_shape;
alter table public.plan_exercises add constraint set_targets_shape check (
  set_targets is null
  or (jsonb_typeof(set_targets) = 'array'
      and jsonb_array_length(set_targets) between 1 and 20
      and pg_column_size(set_targets) < 4000)
);

-- Make the API notice the new column straight away.
notify pgrst, 'reload schema';
