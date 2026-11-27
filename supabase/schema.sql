-- =====================================================================
-- Reps Count database schema
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run more than once.
--
-- Security model: every table has Row Level Security (RLS) switched on,
-- and every policy checks `auth.uid() = user_id`. That means the
-- database itself refuses to show or change another user's rows,
-- even if the app had a bug.
-- =====================================================================

-- ---------- Profiles: one row per user ------------------------------
create table if not exists public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  username       text not null,
  weight_unit    text not null default 'kg' check (weight_unit in ('kg', 'lbs')),
  distance_unit  text not null default 'km' check (distance_unit in ('km', 'mi')),
  sound_on       boolean not null default true,
  haptics_on     boolean not null default true,
  reminders_on   boolean not null default true,
  morning_time   time not null default '07:30',
  evening_time   time not null default '19:00',
  onboarded_at   timestamptz,               -- set when the weekly plan is first saved
  created_at     timestamptz not null default now(),
  -- letters, numbers, _ and single spaces between words (e.g. "gyan singh"), 3–20 characters
  constraint username_format check (username ~ '^[a-z0-9_]+( [a-z0-9_]+)*$' and char_length(username) between 3 and 20)
);
create unique index if not exists profiles_username_key on public.profiles (lower(username));

-- Create the profile automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  -- The username comes from the login email ("gyan.singh@users.repcount.app" → "gyan singh").
  if lower(split_part(new.email, '@', 2)) <> 'users.repcount.app' then
    raise exception 'sign up with a username';
  end if;
  insert into public.profiles (id, username)
  values (new.id, replace(lower(split_part(new.email, '@', 1)), '.', ' '));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Usernames are permanent (logging in depends on them).
create or replace function public.lock_username()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.username is distinct from old.username then
    raise exception 'username cannot be changed';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_lock_username on public.profiles;
create trigger profiles_lock_username before update on public.profiles
  for each row execute function public.lock_username();

-- ---------- Weekly plan: 7 days per user ----------------------------
create table if not exists public.plan_days (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  weekday     smallint not null check (weekday between 1 and 7),  -- 1 = Monday … 7 = Sunday
  is_rest     boolean not null default false,
  body_parts  text[] not null default '{}',                       -- e.g. {Back,Biceps}
  updated_at  timestamptz not null default now(),
  unique (user_id, weekday)
);

-- ---------- Exercises inside each plan day --------------------------
create table if not exists public.plan_exercises (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_day_id      uuid not null references public.plan_days (id) on delete cascade,
  name             text not null check (char_length(name) between 1 and 60),
  kind             text not null check (kind in ('weight_reps', 'bodyweight', 'time', 'cardio')),
  position         integer not null default 0,                    -- order in the day (drag to reorder)
  target_sets      smallint check (target_sets between 1 and 20),
  target_reps      smallint check (target_reps between 1 and 200),
  target_weight_kg numeric(6, 2) check (target_weight_kg >= 0),   -- always stored in kg
  weight_unit      text not null default 'kg' check (weight_unit in ('kg', 'lbs')), -- how the user wants to see it
  target_seconds   integer check (target_seconds > 0),            -- time-based / cardio
  target_meters    numeric(9, 1) check (target_meters >= 0),      -- cardio distance, stored in metres
  created_at       timestamptz not null default now()
);
-- Alternating exercises: 'A' / 'B' exercises in a day take turns (e.g. Deadlift one week, Barbell Row the next).
alter table public.plan_exercises add column if not exists rotation text;
alter table public.plan_exercises drop constraint if exists rotation_values;
alter table public.plan_exercises add constraint rotation_values check (rotation is null or rotation in ('A', 'B'));
alter table public.profiles drop constraint if exists username_format;
alter table public.profiles add constraint username_format
  check (username ~ '^[a-z0-9_]+( [a-z0-9_]+)*$' and char_length(username) between 3 and 20);

create index if not exists plan_exercises_day_idx on public.plan_exercises (plan_day_id, position);

-- Per-set targets, e.g. [{"reps":12,"weight_kg":40},{"reps":10,"weight_kg":50},{"reps":8,"weight_kg":60}].
-- target_sets / target_reps / target_weight_kg above still hold the set count and the first set's values.
alter table public.plan_exercises add column if not exists set_targets jsonb;
alter table public.plan_exercises drop constraint if exists set_targets_shape;
alter table public.plan_exercises add constraint set_targets_shape check (
  set_targets is null
  or (jsonb_typeof(set_targets) = 'array'
      and jsonb_array_length(set_targets) between 1 and 20
      and pg_column_size(set_targets) < 4000)
);

-- ---------- Workouts: one per user per calendar day -----------------
create table if not exists public.workouts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_date  date not null,                                    -- the user's local date
  weekday       smallint not null check (weekday between 1 and 7),
  body_parts    text[] not null default '{}',                     -- snapshot of the plan that day
  planned_sets  smallint not null default 0,                      -- for the progress ring
  completed_at  timestamptz,                                      -- set when every planned set is done
  note          text check (char_length(note) <= 2000),           -- daily note
  created_at    timestamptz not null default now(),
  unique (user_id, workout_date)
);

-- ---------- Logged sets ----------------------------------------------
create table if not exists public.set_logs (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id        uuid not null references public.workouts (id) on delete cascade,
  plan_exercise_id  uuid references public.plan_exercises (id) on delete set null,
  exercise_name     text not null,                                -- kept even if the exercise is deleted later
  kind              text not null check (kind in ('weight_reps', 'bodyweight', 'time', 'cardio')),
  set_number        smallint not null check (set_number >= 1),
  reps              smallint check (reps >= 0),
  weight_kg         numeric(6, 2) check (weight_kg >= 0),
  seconds           integer check (seconds >= 0),
  meters            numeric(9, 1) check (meters >= 0),
  is_pr             boolean not null default false,
  logged_at         timestamptz not null default now()
);
create index if not exists set_logs_workout_idx on public.set_logs (workout_id);
create unique index if not exists set_logs_one_per_set on public.set_logs (workout_id, plan_exercise_id, set_number);
create index if not exists set_logs_exercise_idx on public.set_logs (user_id, exercise_name, logged_at);

-- ---------- Challenges -----------------------------------------------
create table if not exists public.challenges (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  code          text not null check (code in ('starter_3', 'streak_7', 'days_30', 'perfect_week', 'pr_week')),
  period_start  date not null default current_date,               -- which week/run this attempt belongs to
  progress      smallint not null default 0,
  target        smallint not null,
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  unique (user_id, code, period_start)
);

-- ---------- Row Level Security --------------------------------------
alter table public.profiles       enable row level security;
alter table public.plan_days      enable row level security;
alter table public.plan_exercises enable row level security;
alter table public.workouts       enable row level security;
alter table public.set_logs       enable row level security;
alter table public.challenges     enable row level security;

-- Profiles: read & update only your own (created by the trigger above).
drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- All other tables: full access to your own rows, nothing else.
do $$
declare t text;
begin
  foreach t in array array['plan_days', 'plan_exercises', 'workouts', 'set_logs', 'challenges'] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Child rows must point at a parent the same user owns.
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

drop trigger if exists plan_exercises_owner on public.plan_exercises;
create trigger plan_exercises_owner before insert or update on public.plan_exercises
  for each row execute function public.check_same_owner();
drop trigger if exists set_logs_owner on public.set_logs;
create trigger set_logs_owner before insert or update on public.set_logs
  for each row execute function public.check_same_owner();

-- ---------- Size limits (also enforced by the app) -------------------
alter table public.set_logs drop constraint if exists exercise_name_length;
alter table public.set_logs add constraint exercise_name_length check (char_length(exercise_name) between 1 and 60);
alter table public.plan_days drop constraint if exists body_parts_size;
alter table public.plan_days add constraint body_parts_size
  check (cardinality(body_parts) <= 12 and char_length(array_to_string(body_parts, ',')) <= 400);
alter table public.workouts drop constraint if exists body_parts_size;
alter table public.workouts add constraint body_parts_size
  check (cardinality(body_parts) <= 12 and char_length(array_to_string(body_parts, ',')) <= 400);

-- ---------- Per-account storage limits (27 Nov 2026 audit) ----------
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
