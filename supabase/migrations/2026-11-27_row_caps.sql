-- =====================================================================
-- Reps Count: per-account storage limits (security audit, 27 Nov 2026)
-- Paste into Supabase → SQL Editor → New query → Run. Safe to run more than once.
--
-- Sign-up stays open, and the app key is public by design, so these limits stop one
-- account from filling the free 500 MB database. They are far above real use
-- (a heavy lifter logs ~5,000 sets a year):
--   • workouts: dates 2020–2100 only, at most 4,000 per account (~11 years of daily training)
--   • sets: at most 100 per workout and 50,000 per account
--   • plan: at most 40 exercises in one day (7 days per account is already enforced)
--   • badges: at most 5,000 per account
--
-- The app saves plans, workouts and badges with "upsert", which runs these insert checks
-- even when it only updates an existing row, so each count leaves out the row being saved.
-- Runs as the signed-in user (not SECURITY DEFINER): Row Level Security means it can only
-- count that user's own rows, which is exactly what it needs.
-- =====================================================================

alter table public.workouts drop constraint if exists workout_date_range;
alter table public.workouts add constraint workout_date_range
  check (workout_date between date '2020-01-01' and date '2100-12-31');

create or replace function public.enforce_row_caps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'set_logs' then
    if (select count(*) from public.set_logs where workout_id = new.workout_id) >= 100 then
      raise exception 'too many sets in one workout (limit 100)';
    end if;
    if (select count(*) from public.set_logs where user_id = new.user_id) >= 50000 then
      raise exception 'set limit reached for this account (50,000)';
    end if;
  elsif tg_table_name = 'workouts' then
    if (select count(*) from public.workouts
        where user_id = new.user_id and workout_date <> new.workout_date) >= 4000 then
      raise exception 'workout limit reached for this account (4,000)';
    end if;
  elsif tg_table_name = 'plan_exercises' then
    if (select count(*) from public.plan_exercises
        where plan_day_id = new.plan_day_id and id <> new.id) >= 40 then
      raise exception 'too many exercises in one day (limit 40)';
    end if;
  elsif tg_table_name = 'challenges' then
    if (select count(*) from public.challenges
        where user_id = new.user_id and not (code = new.code and period_start = new.period_start)) >= 5000 then
      raise exception 'badge limit reached for this account (5,000)';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists set_logs_cap on public.set_logs;
create trigger set_logs_cap before insert on public.set_logs
  for each row execute function public.enforce_row_caps();
drop trigger if exists workouts_cap on public.workouts;
create trigger workouts_cap before insert on public.workouts
  for each row execute function public.enforce_row_caps();
drop trigger if exists plan_exercises_cap on public.plan_exercises;
create trigger plan_exercises_cap before insert on public.plan_exercises
  for each row execute function public.enforce_row_caps();
drop trigger if exists challenges_cap on public.challenges;
create trigger challenges_cap before insert on public.challenges
  for each row execute function public.enforce_row_caps();
