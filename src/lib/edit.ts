import type { ExerciseKind } from '@/data/library';
import { supabase } from '@/lib/supabase';
import { beats, saveWorkoutNote, type Best, type SetEntry, type SetLog, type Workout } from '@/lib/workout';

const num = (v: unknown) => (v == null ? null : Number(v));

/** The values a logged set can be changed to (only the ones its kind uses are saved). */
export function cleanEntry(kind: ExerciseKind, e: SetEntry): Pick<SetLog, 'reps' | 'weight_kg' | 'seconds' | 'meters'> {
  const round = (v: number | null, f: number) => (v == null ? null : Math.round(v * f) / f);
  return {
    reps: kind === 'weight_reps' || kind === 'bodyweight' ? e.reps : null,
    weight_kg: kind === 'weight_reps' ? round(e.weight_kg, 100) : null,
    seconds: kind === 'time' || kind === 'cardio' ? e.seconds : null,
    meters: kind === 'cardio' ? round(e.meters, 10) : null,
  };
}

/** Why a set can't be saved like this (or undefined if it's fine). */
export function entryProblem(kind: ExerciseKind, e: SetEntry) {
  if ((kind === 'weight_reps' || kind === 'bodyweight') && !e.reps) return 'Every set needs its reps';
  if (kind === 'time' && !e.seconds) return 'Every hold needs its time';
  if (kind === 'cardio' && !e.seconds && !e.meters) return 'A session needs a time or a distance';
  return undefined;
}

/**
 * Work out the PR flags of one exercise again, after its history was changed.
 * Same rule as when logging: a set is a PR when it beats the best from earlier days and every
 * earlier set that day. The very first day an exercise is done has no PRs.
 */
async function recomputePrs(name: string, kind: ExerciseKind) {
  const { data, error } = await supabase
    .from('set_logs')
    .select('id, workout_id, weight_kg, reps, seconds, is_pr, logged_at')
    .eq('exercise_name', name)
    .eq('kind', kind)
    .order('logged_at', { ascending: true })
    .limit(2000);
  if (error) throw error;
  const rows = (data ?? []).map((r) => ({ ...r, weight_kg: num(r.weight_kg) }));

  // Group into workouts, in the order they were done.
  const days: (typeof rows)[] = [];
  const index = new Map<string, number>();
  for (const r of rows) {
    const i = index.get(r.workout_id as string);
    if (i == null) {
      index.set(r.workout_id as string, days.length);
      days.push([r]);
    } else days[i].push(r);
  }

  const changes: { id: string; is_pr: boolean }[] = [];
  let best: Best | null = null;
  for (const day of days) {
    let top = best;
    for (const r of day) {
      const pr = kind !== 'cardio' && best != null && top != null && beats(kind, r, top);
      if (pr) top = r;
      if (pr !== r.is_pr) changes.push({ id: r.id as string, is_pr: pr });
    }
    // Carry the best of this day (PR or not) into the next ones.
    for (const r of day) if (!best || beats(kind, r, best)) best = r;
  }
  await Promise.all(
    changes.map(async (c) => {
      const { error: e } = await supabase.from('set_logs').update({ is_pr: c.is_pr }).eq('id', c.id);
      if (e) throw e;
    }),
  );
}

async function recomputeAll(exercises: { exercise_name: string; kind: ExerciseKind }[]) {
  const seen = new Set<string>();
  for (const ex of exercises) {
    const key = `${ex.kind}:${ex.exercise_name}`;
    if (seen.has(key) || ex.kind === 'cardio') continue;
    seen.add(key);
    await recomputePrs(ex.exercise_name, ex.kind);
  }
}

export type WorkoutEdits = {
  /** New values for changed sets, by set id. */
  changed: Map<string, SetEntry>;
  /** Sets to delete. */
  removed: Set<string>;
  /** The new note (null = unchanged). */
  note: string | null;
};

/** Save the changes made to a past workout, then fix the PR flags of the exercises touched. */
export async function saveWorkoutEdits(workout: Workout, edits: WorkoutEdits) {
  const touched: SetLog[] = [];
  for (const s of workout.sets) {
    if (edits.removed.has(s.id)) {
      touched.push(s);
      continue;
    }
    const entry = edits.changed.get(s.id);
    if (!entry) continue;
    const { error } = await supabase.from('set_logs').update(cleanEntry(s.kind, entry)).eq('id', s.id);
    if (error) throw error;
    touched.push(s);
  }
  if (edits.removed.size) {
    const { error } = await supabase.from('set_logs').delete().in('id', [...edits.removed]);
    if (error) throw error;
  }
  if (edits.note != null) await saveWorkoutNote(workout.id, edits.note);
  await recomputeAll(touched);
}

/** Delete a whole workout (its sets go with it), then fix the PR flags of its exercises. */
export async function deleteWorkout(workout: Workout) {
  const { error } = await supabase.from('workouts').delete().eq('id', workout.id);
  if (error) throw error;
  await recomputeAll(workout.sets);
}
