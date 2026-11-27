import type { ExerciseKind } from '@/data/library';
import { newId, type PlanDay, type PlanExercise, type Rotation, type SetTarget } from '@/lib/plan';
import { supabase } from '@/lib/supabase';

/** One logged set, as stored in `set_logs`. */
export type SetLog = {
  id: string;
  plan_exercise_id: string | null;
  exercise_name: string;
  kind: ExerciseKind;
  set_number: number;
  reps: number | null;
  weight_kg: number | null;
  seconds: number | null;
  meters: number | null;
  is_pr: boolean;
  logged_at: string;
};

/** One day's workout, as stored in `workouts`, with its logged sets. */
export type Workout = {
  id: string;
  workout_date: string;
  weekday: number;
  body_parts: string[];
  planned_sets: number;
  completed_at: string | null;
  note: string | null;
  sets: SetLog[];
};

/** The values entered for a set before it's logged. */
export type SetEntry = SetTarget & { meters: number | null };

/** The user's local calendar date as YYYY-MM-DD (not UTC, so late-evening sessions count for today). */
export function localDate(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** How many sets an exercise has: its set list, or one session for cardio. */
export function plannedSetsFor(ex: PlanExercise) {
  if (ex.kind === 'cardio') return 1;
  return ex.set_targets?.length ?? ex.target_sets ?? 0;
}

export function plannedSetsForDay(day: PlanDay) {
  return day.is_rest ? 0 : day.exercises.reduce((n, ex) => n + plannedSetsFor(ex), 0);
}

/** Logged sets that count toward today's plan (an exercise's sets 1..N). */
export function countDone(day: PlanDay, sets: SetLog[]) {
  if (day.is_rest) return 0;
  let done = 0;
  for (const ex of day.exercises) {
    const n = plannedSetsFor(ex);
    const logged = new Set(sets.filter((s) => s.plan_exercise_id === ex.id && s.set_number <= n).map((s) => s.set_number));
    done += logged.size;
  }
  return done;
}

const num = (v: unknown) => (v == null ? null : Number(v));

function cleanLog(row: Record<string, unknown>): SetLog {
  return {
    ...(row as SetLog),
    weight_kg: num(row.weight_kg),
    meters: num(row.meters),
  };
}

/** Load the workout for a date (null if nothing has been logged yet). */
export async function fetchWorkout(date: string): Promise<Workout | null> {
  const { data, error } = await supabase
    .from('workouts')
    .select(
      'id, workout_date, weekday, body_parts, planned_sets, completed_at, note, set_logs (id, plan_exercise_id, exercise_name, kind, set_number, reps, weight_kg, seconds, meters, is_pr, logged_at)',
    )
    .eq('workout_date', date)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { set_logs, ...w } = data as Record<string, unknown> & { set_logs: Record<string, unknown>[] };
  return {
    ...(w as Omit<Workout, 'sets'>),
    sets: (set_logs ?? []).map(cleanLog).sort((a, b) => a.logged_at.localeCompare(b.logged_at)),
  };
}

/** Create today's workout row (or refresh its plan snapshot) and return its id. */
export async function ensureWorkout(userId: string, date: string, day: PlanDay): Promise<string> {
  const { data, error } = await supabase
    .from('workouts')
    .upsert(
      {
        user_id: userId,
        workout_date: date,
        weekday: day.weekday,
        body_parts: day.body_parts,
        planned_sets: plannedSetsForDay(day),
      },
      { onConflict: 'user_id,workout_date' },
    )
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}

/** Build the row for a set that's about to be logged (id is made here so the UI can update instantly). */
export function makeSetLog(ex: PlanExercise, setNumber: number, entry: SetEntry): SetLog {
  const round = (v: number | null, f: number) => (v == null ? null : Math.round(v * f) / f);
  return {
    id: newId(),
    plan_exercise_id: ex.id,
    exercise_name: ex.name,
    kind: ex.kind,
    set_number: setNumber,
    reps: ex.kind === 'weight_reps' || ex.kind === 'bodyweight' ? entry.reps : null,
    weight_kg: ex.kind === 'weight_reps' ? round(entry.weight_kg, 100) : null,
    seconds: ex.kind === 'time' || ex.kind === 'cardio' ? entry.seconds : null,
    meters: ex.kind === 'cardio' ? round(entry.meters, 10) : null,
    is_pr: false,
    logged_at: new Date().toISOString(),
  };
}

/** The best an exercise has ever been done, for spotting a new personal record. */
export type Best = { weight_kg: number | null; reps: number | null; seconds: number | null };

/** Did `set` beat `best`? Heavier weight wins; at the same weight, more reps. Holds: longer time. */
export function beats(kind: ExerciseKind, set: Best, best: Best) {
  switch (kind) {
    case 'weight_reps': {
      const w = set.weight_kg ?? 0;
      const bw = best.weight_kg ?? 0;
      return w > bw || (w === bw && (set.reps ?? 0) > (best.reps ?? 0));
    }
    case 'bodyweight':
      return (set.reps ?? 0) > (best.reps ?? 0);
    case 'time':
      return (set.seconds ?? 0) > (best.seconds ?? 0);
    case 'cardio':
      return false; // cardio has no PRs (time vs distance can't be ranked simply)
  }
}

/** The local midnight that starts `date` (YYYY-MM-DD), as an ISO timestamp. */
function startOf(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toISOString();
}

/**
 * Best set ever logged for each exercise before `date`, keyed by `kind:name`.
 * One small query per exercise (sorted on the server), so it stays fast however long the history gets.
 * Exercises never logged before have no entry: their first sets aren't PRs.
 */
export async function fetchBests(date: string, exercises: { name: string; kind: ExerciseKind }[]) {
  const before = startOf(date);
  const bests = new Map<string, Best>();
  await Promise.all(
    exercises
      .filter((ex) => ex.kind !== 'cardio')
      .map(async (ex) => {
        let q = supabase
          .from('set_logs')
          .select('weight_kg, reps, seconds')
          .eq('exercise_name', ex.name)
          .eq('kind', ex.kind)
          .lt('logged_at', before);
        q =
          ex.kind === 'weight_reps'
            ? q.order('weight_kg', { ascending: false, nullsFirst: false }).order('reps', { ascending: false, nullsFirst: false })
            : ex.kind === 'bodyweight'
              ? q.order('reps', { ascending: false, nullsFirst: false })
              : q.order('seconds', { ascending: false, nullsFirst: false });
        const { data, error } = await q.limit(1).maybeSingle();
        if (error) throw error;
        if (data) bests.set(bestKey(ex), { weight_kg: num(data.weight_kg), reps: data.reps, seconds: data.seconds });
      }),
  );
  return bests;
}

export const bestKey = (ex: { name: string; kind: ExerciseKind }) => `${ex.kind}:${ex.name}`;

/** True when the database refused a row because that set is already logged (unique constraint). */
export function isDuplicateError(e: unknown) {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === '23505';
}

export async function insertSetLog(userId: string, workoutId: string, log: SetLog) {
  const { error } = await supabase.from('set_logs').insert({ ...log, user_id: userId, workout_id: workoutId });
  if (error) throw error;
}

/** Save a set's PR flag (after today's PRs were re-checked). */
export async function setPrFlag(id: string, isPr: boolean) {
  const { error } = await supabase.from('set_logs').update({ is_pr: isPr }).eq('id', id);
  if (error) throw error;
}

export async function deleteSetLog(id: string) {
  const { error } = await supabase.from('set_logs').delete().eq('id', id);
  if (error) throw error;
}

/** Mark the day finished (or un-finish it if a set was undone). */
export async function setWorkoutCompleted(workoutId: string, completedAt: string | null) {
  const { error } = await supabase.from('workouts').update({ completed_at: completedAt }).eq('id', workoutId);
  if (error) throw error;
}

// ---------- Alternating exercises (Week A / Week B) ----------------------

export const hasRotation = (day: PlanDay) => day.exercises.some((ex) => ex.rotation);

/** The day with only the exercises for this turn (A or B); untagged ones are always kept. */
export function applyRotation(day: PlanDay, active: Rotation | null): PlanDay {
  if (!active) return day;
  return { ...day, exercises: day.exercises.filter((ex) => !ex.rotation || ex.rotation === active) };
}

/** Which turn has sets logged today already (so the screen sticks with it). */
export function loggedRotation(day: PlanDay, sets: SetLog[]): Rotation | null {
  for (const s of sets) {
    const ex = day.exercises.find((e) => e.id === s.plan_exercise_id);
    if (ex?.rotation) return ex.rotation;
  }
  return null;
}

/** Which turn (A or B) was done most recently before `date`; null if neither was ever logged. */
export async function fetchLastRotation(date: string, day: PlanDay): Promise<Rotation | null> {
  const tagged = day.exercises.filter((ex) => ex.rotation);
  if (!tagged.length) return null;
  // Only sets logged against THIS day's alternating exercises count (the same exercise done
  // untagged on another day must not decide the turn).
  const { data, error } = await supabase
    .from('set_logs')
    .select('plan_exercise_id')
    .in('plan_exercise_id', tagged.map((ex) => ex.id))
    .lt('logged_at', startOf(date))
    .order('logged_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return tagged.find((ex) => ex.id === data.plan_exercise_id)?.rotation ?? null;
}

// ---------- Last time ------------------------------------------------------

/** What an exercise looked like the last time it was done (before today). */
export type LastSession = { date: string; sets: SetLog[] };

/** The most recent earlier session of each exercise, keyed by `kind:name`. */
export async function fetchLastSessions(date: string, exercises: { name: string; kind: ExerciseKind }[]) {
  const out = new Map<string, LastSession>();
  const names = [...new Set(exercises.map((ex) => ex.name))];
  if (!names.length) return out;
  const { data, error } = await supabase
    .from('set_logs')
    .select('id, workout_id, plan_exercise_id, exercise_name, kind, set_number, reps, weight_kg, seconds, meters, is_pr, logged_at')
    .in('exercise_name', names)
    .lt('logged_at', startOf(date))
    .order('logged_at', { ascending: false })
    .limit(600);
  if (error) throw error;
  const latestWorkout = new Map<string, string>();
  for (const row of data ?? []) {
    const k = bestKey({ name: row.exercise_name as string, kind: row.kind as ExerciseKind });
    if (!latestWorkout.has(k)) latestWorkout.set(k, row.workout_id as string);
    if (latestWorkout.get(k) !== row.workout_id) continue;
    const log = cleanLog(row);
    const entry = out.get(k) ?? { date: localDate(new Date(log.logged_at)), sets: [] };
    entry.sets.push(log);
    out.set(k, entry);
  }
  for (const entry of out.values()) entry.sets.sort((a, b) => a.set_number - b.set_number);
  return out;
}

// ---------- Notes ----------------------------------------------------------

/** Same body parts, in any order. */
export function samePlanType(a: string[], b: string[]) {
  return a.length === b.length && a.every((p) => b.includes(p));
}

/** The latest note written on an earlier day of the same workout (e.g. the last Chest + Triceps day). */
export async function fetchLastNote(date: string, bodyParts: string[]): Promise<{ date: string; note: string } | null> {
  if (!bodyParts.length) return null;
  const { data, error } = await supabase
    .from('workouts')
    .select('workout_date, note')
    .lt('workout_date', date)
    .contains('body_parts', bodyParts)
    .containedBy('body_parts', bodyParts)
    .not('note', 'is', null)
    .neq('note', '')
    .order('workout_date', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? { date: data.workout_date as string, note: data.note as string } : null;
}

export async function saveWorkoutNote(workoutId: string, note: string) {
  const { error } = await supabase
    .from('workouts')
    .update({ note: note.trim() ? note.trim() : null })
    .eq('id', workoutId);
  if (error) throw error;
}
