import * as Crypto from 'expo-crypto';

import type { ExerciseKind } from '@/data/library';
import { supabase } from '@/lib/supabase';
import type { WeightUnit } from '@/lib/units';

/** One planned set. Only the fields that match the exercise kind are used. */
export type SetTarget = {
  reps: number | null;
  weight_kg: number | null; // always stored in kg
  seconds: number | null; // time-based exercises
};

export type PlanExercise = {
  id: string;
  name: string;
  kind: ExerciseKind;
  target_sets: number | null;
  target_reps: number | null;
  target_weight_kg: number | null;
  weight_unit: WeightUnit;
  target_seconds: number | null;
  target_meters: number | null;
  /** Per-set targets (weight × reps can differ per set). Null for cardio. */
  set_targets: SetTarget[] | null;
  /**
   * Alternating exercises: 'A' and 'B' exercises in a day take turns (e.g. Deadlift one
   * week, Bent Over Row the next). Null = done every time.
   */
  rotation: Rotation | null;
};

export type Rotation = 'A' | 'B';

export const MAX_SETS = 20;

const num = (v: unknown) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

/**
 * Turn whatever is stored into a clean list of sets. Exercises saved before
 * per-set targets existed only have "sets × reps @ weight", so we expand that.
 */
export function normalizeSets(ex: {
  kind: ExerciseKind;
  set_targets?: unknown;
  target_sets: number | null;
  target_reps: number | null;
  target_weight_kg: number | null;
  target_seconds: number | null;
}): SetTarget[] | null {
  if (ex.kind === 'cardio') return null;
  if (Array.isArray(ex.set_targets) && ex.set_targets.length > 0) {
    return ex.set_targets.slice(0, MAX_SETS).map((s: Record<string, unknown>) => ({
      reps: num(s?.reps),
      weight_kg: num(s?.weight_kg),
      seconds: num(s?.seconds),
    }));
  }
  const count = Math.min(MAX_SETS, Math.max(1, ex.target_sets ?? 3));
  return Array.from({ length: count }, () => ({
    reps: ex.target_reps,
    weight_kg: ex.target_weight_kg,
    seconds: ex.target_seconds,
  }));
}

export type PlanDay = {
  weekday: number; // 1 = Monday … 7 = Sunday
  is_rest: boolean;
  body_parts: string[];
  exercises: PlanExercise[];
};

/** A day is "set" once it's a rest day or has at least one body part. */
export const isDaySet = (d: PlanDay) => d.is_rest || d.body_parts.length > 0;

export const newId = () => Crypto.randomUUID();

export function emptyWeek(): PlanDay[] {
  return [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, is_rest: false, body_parts: [], exercises: [] }));
}

/**
 * The `rotation` column comes from the 24 Nov database update. Until that update has been
 * run in Supabase, the app works without it (no Week A / Week B) instead of failing.
 */
let rotationColumn = true;
const isMissingColumn = (e: unknown) => typeof e === 'object' && e !== null && ['42703', 'PGRST204'].includes((e as { code?: string }).code ?? '');

const EXERCISE_FIELDS =
  'id, name, kind, position, target_sets, target_reps, target_weight_kg, weight_unit, target_seconds, target_meters, set_targets';

async function selectPlanRows() {
  const run = () =>
    supabase
      .from('plan_days')
      .select(`weekday, is_rest, body_parts, plan_exercises (${EXERCISE_FIELDS}${rotationColumn ? ', rotation' : ''})`)
      .order('weekday');
  let res = await run();
  if (res.error && rotationColumn && isMissingColumn(res.error)) {
    console.warn('[plan] rotation column missing; run supabase/migrations/2026-11-24_*.sql');
    rotationColumn = false;
    res = await run();
  }
  return res;
}

/** Load the signed-in user's 7-day plan (missing days come back empty). */
export async function fetchPlan(): Promise<PlanDay[]> {
  const { data: raw, error } = await selectPlanRows();
  if (error) throw error;
  const data = raw as unknown as {
    weekday: number;
    is_rest: boolean;
    body_parts: string[] | null;
    plan_exercises: (Omit<PlanExercise, 'set_targets' | 'rotation'> & {
      position: number;
      set_targets?: unknown;
      rotation?: string | null;
    })[] | null;
  }[];

  const week = emptyWeek();
  for (const row of data ?? []) {
    const day = week[row.weekday - 1];
    day.is_rest = row.is_rest;
    day.body_parts = row.body_parts ?? [];
    day.exercises = [...(row.plan_exercises ?? [])]
      .sort((a, b) => a.position - b.position)
      .map(({ position: _position, ...ex }) => {
        const clean = {
          ...ex,
          target_weight_kg: ex.target_weight_kg == null ? null : Number(ex.target_weight_kg),
          target_meters: ex.target_meters == null ? null : Number(ex.target_meters),
          rotation: ex.rotation === 'A' || ex.rotation === 'B' ? ex.rotation : null,
        } as Omit<PlanExercise, 'set_targets'> & { set_targets?: unknown };
        return { ...clean, set_targets: normalizeSets(clean) } as PlanExercise;
      });
  }
  return week;
}

/**
 * Save the whole week. Days are upserted, exercises are upserted in order,
 * and any exercise that was removed in the editor is deleted.
 */
export async function savePlan(userId: string, week: PlanDay[]) {
  const { data: days, error: dayErr } = await supabase
    .from('plan_days')
    .upsert(
      week.map((d) => ({
        user_id: userId,
        weekday: d.weekday,
        is_rest: d.is_rest,
        body_parts: d.is_rest ? [] : d.body_parts,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: 'user_id,weekday' },
    )
    .select('id, weekday');
  if (dayErr) throw dayErr;

  const dayId = new Map((days ?? []).map((d) => [d.weekday, d.id as string]));
  const rows = week.flatMap((d) =>
    d.is_rest
      ? []
      : d.exercises.map((ex, position) => ({
          ...ex,
          user_id: userId,
          plan_day_id: dayId.get(d.weekday)!,
          position,
        })),
  );

  // Write the new/changed exercises FIRST, then remove the ones that were deleted.
  // If the connection drops halfway, nothing the user kept is ever lost.
  if (rows.length) {
    const upsert = () =>
      supabase
        .from('plan_exercises')
        .upsert(rotationColumn ? rows : rows.map(({ rotation: _rotation, ...r }) => r), { onConflict: 'id' });
    let { error: exErr } = await upsert();
    if (exErr && rotationColumn && isMissingColumn(exErr)) {
      rotationColumn = false;
      ({ error: exErr } = await upsert());
    }
    if (exErr) throw exErr;
  }
  const keep = rows.map((r) => r.id);
  let del = supabase.from('plan_exercises').delete().eq('user_id', userId);
  if (keep.length) del = del.not('id', 'in', `(${keep.join(',')})`);
  const { error: delErr } = await del;
  if (delErr) throw delErr;
}

export async function markOnboarded(userId: string) {
  const { error } = await supabase
    .from('profiles')
    .update({ onboarded_at: new Date().toISOString() })
    .eq('id', userId)
    .is('onboarded_at', null);
  if (error) throw error;
}
