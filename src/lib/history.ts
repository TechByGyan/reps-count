import { BODY_PARTS, SUGGESTIONS, type ExerciseKind } from '@/data/library';
import { supabase } from '@/lib/supabase';
import { localDate, type SetLog, type Workout } from '@/lib/workout';

const num = (v: unknown) => (v == null ? null : Number(v));

/** Every workout of the signed-in user, newest first, with its logged sets. */
export async function fetchHistory(): Promise<Workout[]> {
  const { data, error } = await supabase
    .from('workouts')
    .select(
      'id, workout_date, weekday, body_parts, planned_sets, completed_at, note, set_logs (id, plan_exercise_id, exercise_name, kind, set_number, reps, weight_kg, seconds, meters, is_pr, logged_at)',
    )
    .order('workout_date', { ascending: false })
    .limit(400);
  if (error) throw error;
  return (data ?? []).map((row) => {
    const { set_logs, ...w } = row as Record<string, unknown> & { set_logs: Record<string, unknown>[] };
    return {
      ...(w as Omit<Workout, 'sets'>),
      sets: (set_logs ?? [])
        .map((s) => ({ ...(s as SetLog), weight_kg: num(s.weight_kg), meters: num(s.meters) }))
        .sort((a, b) => a.logged_at.localeCompare(b.logged_at)),
    };
  });
}

/** A workout counts once at least one set was logged. */
export const trained = (w: Workout) => w.sets.length > 0;

// ---------- Dates -----------------------------------------------------------

export function parseDate(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** "Thu 12 Nov" */
export const shortDay = (date: string) =>
  parseDate(date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** "12 Nov" */
export const dayMonth = (date: string) => parseDate(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** The Monday that starts the week of `d`, as YYYY-MM-DD. */
export function weekStart(d: Date) {
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return localDate(monday);
}

// ---------- Consistency -----------------------------------------------------

/** Everything trained in one week (Monday–Sunday). Volume is weight × reps, in kg. */
export type WeekTotals = { start: string; workouts: number; sets: number; volume: number; prs: number };

/** Weekly totals for the last `weeks` weeks, oldest first (empty weeks included). */
export function weeklyTotals(workouts: Workout[], weeks = 8, today = new Date()): WeekTotals[] {
  const thisWeek = parseDate(weekStart(today));
  const out: WeekTotals[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(thisWeek.getFullYear(), thisWeek.getMonth(), thisWeek.getDate() - i * 7);
    out.push({ start: localDate(start), workouts: 0, sets: 0, volume: 0, prs: 0 });
  }
  for (const w of workouts) {
    if (!trained(w)) continue;
    const slot = out.find((x) => x.start === weekStart(parseDate(w.workout_date)));
    if (!slot) continue;
    slot.workouts++;
    for (const s of w.sets) {
      slot.sets++;
      if (s.is_pr) slot.prs++;
      if (s.kind === 'weight_reps') slot.volume += (s.weight_kg ?? 0) * (s.reps ?? 0);
    }
  }
  return out;
}

// ---------- Per-exercise progress -----------------------------------------

/** The best set of one exercise in one workout. */
export type SessionBest = { date: string; weight_kg: number | null; reps: number | null; seconds: number | null; pr: boolean };

export type ExerciseSeries = {
  key: string;
  name: string;
  kind: ExerciseKind;
  /** The body part this exercise is listed under (e.g. Squat → Legs). */
  bodyPart: string;
  /** Oldest first. */
  sessions: SessionBest[];
};

/** Heavier wins, then more reps (weights); more reps (bodyweight); longer (holds). */
function better(kind: ExerciseKind, a: SetLog, b: SetLog) {
  if (kind === 'weight_reps') {
    const wa = a.weight_kg ?? 0;
    const wb = b.weight_kg ?? 0;
    return wa > wb || (wa === wb && (a.reps ?? 0) > (b.reps ?? 0));
  }
  if (kind === 'bodyweight') return (a.reps ?? 0) > (b.reps ?? 0);
  return (a.seconds ?? 0) > (b.seconds ?? 0);
}

/** Each exercise's top set per workout, most-trained exercises first (cardio left out). */
export function exerciseSeries(workouts: Workout[]): ExerciseSeries[] {
  const map = new Map<string, ExerciseSeries>();
  for (const w of [...workouts].sort((a, b) => a.workout_date.localeCompare(b.workout_date))) {
    const top = new Map<string, { best: SetLog; pr: boolean }>();
    for (const s of w.sets) {
      if (s.kind === 'cardio') continue;
      const key = `${s.kind}:${s.exercise_name}`;
      const cur = top.get(key);
      top.set(key, {
        best: !cur || better(s.kind, s, cur.best) ? s : cur.best,
        pr: (cur?.pr ?? false) || s.is_pr,
      });
    }
    for (const [key, { best, pr }] of top) {
      const series = map.get(key) ?? {
        key,
        name: best.exercise_name,
        kind: best.kind,
        bodyPart: bodyPartOf(best.exercise_name, w.body_parts),
        sessions: [],
      };
      series.sessions.push({ date: w.workout_date, weight_kg: best.weight_kg, reps: best.reps, seconds: best.seconds, pr });
      map.set(key, series);
    }
  }
  // Weighted lifts first (they're what "weight going up" is about), then by how often they're trained.
  const rank = (k: ExerciseKind) => (k === 'weight_reps' ? 0 : 1);
  return [...map.values()].sort(
    (a, b) => rank(a.kind) - rank(b.kind) || b.sessions.length - a.sessions.length || a.name.localeCompare(b.name),
  );
}

// ---------- Body parts ------------------------------------------------------

/** Order body parts are listed in. "Arms" and "Full Body" are combos, so they come last. */
const PART_ORDER = [...BODY_PARTS.filter((p) => p !== 'Arms' && p !== 'Full Body'), 'Arms', 'Full Body'];

/**
 * The one body part an exercise is grouped under: the first part whose suggestion list has it
 * (Face Pull → Back, Dips → Chest, Leg Raise → Abs), else the first part of the day it was done.
 */
export function bodyPartOf(name: string, dayParts: string[]) {
  const lower = name.toLowerCase();
  for (const part of PART_ORDER) {
    if (SUGGESTIONS[part]?.some((s) => s.name.toLowerCase() === lower)) return part;
  }
  return dayParts[0] ?? 'Other';
}

export type BodyPartGroup = {
  part: string;
  exercises: ExerciseSeries[];
  /** One point per workout that trained this body part: total weight lifted (or total reps). */
  sessions: { date: string; volume: number; reps: number; sets: number }[];
  /** True when the group has weighted sets, so volume (weight × reps) is meaningful. */
  weighted: boolean;
};

/** Exercises grouped by body part, each group with its overall per-session totals. */
export function bodyPartGroups(workouts: Workout[], series: ExerciseSeries[]): BodyPartGroup[] {
  const partOf = new Map(series.map((s) => [s.key, s.bodyPart]));
  const groups = new Map<string, BodyPartGroup>();
  for (const s of series) {
    const g = groups.get(s.bodyPart) ?? { part: s.bodyPart, exercises: [], sessions: [], weighted: false };
    g.exercises.push(s);
    if (s.kind === 'weight_reps') g.weighted = true;
    groups.set(s.bodyPart, g);
  }
  for (const w of [...workouts].sort((a, b) => a.workout_date.localeCompare(b.workout_date))) {
    const totals = new Map<string, { volume: number; reps: number; sets: number }>();
    for (const set of w.sets) {
      const part = partOf.get(`${set.kind}:${set.exercise_name}`);
      if (!part) continue;
      const t = totals.get(part) ?? { volume: 0, reps: 0, sets: 0 };
      t.sets++;
      t.reps += set.reps ?? 0;
      if (set.kind === 'weight_reps') t.volume += (set.weight_kg ?? 0) * (set.reps ?? 0);
      totals.set(part, t);
    }
    for (const [part, t] of totals) groups.get(part)?.sessions.push({ date: w.workout_date, ...t });
  }
  return [...groups.values()].sort((a, b) => PART_ORDER.indexOf(a.part) - PART_ORDER.indexOf(b.part));
}
