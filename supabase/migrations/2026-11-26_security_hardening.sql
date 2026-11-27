-- =====================================================================
-- Reps Count: security hardening (Step 9 review, 26 Nov 2026)
-- Paste into Supabase → SQL Editor → New query → Run. Safe to run more than once.
--
-- 1. A logged set may only point at the user's OWN plan exercise.
-- 2. The username is taken from the login email (USERNAME@users.repcount.app), so nobody can
--    sign up through the API with a mismatched name and block someone else's username.
-- 3. Size limits in the database itself (not only in the app).
-- =====================================================================

-- 1. Child rows must point at parents the same user owns (now also set_logs → plan_exercises).
create or replace function public.check_same_owner()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if tg_table_name = 'plan_exercises' then
    if not exists (select 1 from public.plan_days d where d.id = new.plan_day_id and d.user_id = new.user_id) then
      raise exception 'plan day does not belong to this user';
    end if;
  elsif tg_table_name = 'set_logs' then
    if not exists (select 1 from public.workouts w where w.id = new.workout_id and w.user_id = new.user_id) then
      raise exception 'workout does not belong to this user';
    end if;
    if new.plan_exercise_id is not null
       and not exists (select 1 from public.plan_exercises e where e.id = new.plan_exercise_id and e.user_id = new.user_id) then
      raise exception 'exercise does not belong to this user';
    end if;
  end if;
  return new;
end;
$$;

-- 2. Username comes from the email: "gyan.singh@users.repcount.app" → "gyan singh".
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if lower(split_part(new.email, '@', 2)) <> 'users.repcount.app' then
    raise exception 'sign up with a username';
  end if;
  insert into public.profiles (id, username)
  values (new.id, replace(lower(split_part(new.email, '@', 1)), '.', ' '));
  return new;
end;
$$;

-- 3. Size limits.
alter table public.set_logs drop constraint if exists exercise_name_length;
alter table public.set_logs add constraint exercise_name_length check (char_length(exercise_name) between 1 and 60);

alter table public.plan_days drop constraint if exists body_parts_size;
alter table public.plan_days add constraint body_parts_size
  check (cardinality(body_parts) <= 12 and char_length(array_to_string(body_parts, ',')) <= 400);

alter table public.workouts drop constraint if exists body_parts_size;
alter table public.workouts add constraint body_parts_size
  check (cardinality(body_parts) <= 12 and char_length(array_to_string(body_parts, ',')) <= 400);
