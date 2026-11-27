import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { isoWeekday } from '@/data/library';
import { isDaySet, type PlanDay } from '@/lib/plan';
import { supabase } from '@/lib/supabase';
import { localDate, samePlanType } from '@/lib/workout';
import { useDayChoice } from '@/hooks/useDayChoice';
import { useAuth } from '@/providers/AuthProvider';

/** The training days of the plan, in order (Monday's first). Rest days are left out. */
export const trainingDays = (week: PlanDay[]) => week.filter((d) => isDaySet(d) && !d.is_rest);

/** Which plan day a workout was: the weekday it was logged under, and its body parts. */
type Done = { weekday: number; parts: string[] };

type Recent = {
  /** Today's workout, if one was started (a set or a note saved). */
  today: Done | null;
  /** True when today's workout was finished (every set done, or "Finish workout" tapped). */
  todayDone: boolean;
  /** The most recent earlier workout that had sets logged. */
  last: Done | null;
};

async function fetchRecent(date: string): Promise<Recent> {
  const { data, error } = await supabase
    .from('workouts')
    .select('workout_date, weekday, body_parts, completed_at, set_logs(count)')
    .lte('workout_date', date)
    .order('workout_date', { ascending: false })
    .limit(10);
  if (error) throw error;
  let today: Done | null = null;
  let todayDone = false;
  let last: Done | null = null;
  for (const row of data ?? []) {
    const sets = (row.set_logs as { count: number }[] | null)?.[0]?.count ?? 0;
    const done = { weekday: row.weekday as number, parts: row.body_parts as string[] };
    if (row.workout_date === date) {
      today = done;
      todayDone = !!row.completed_at && sets > 0;
    } else if (sets > 0 && !last) last = done;
  }
  return { today, todayDone, last };
}

/**
 * Which plan day to train today, going by the ORDER of the plan, not the weekday:
 * 1. the user's own pick (the "Change" button, which is only offered before anything is logged),
 * 0. once today's workout is finished, the one after it (shown as "Up next" until tomorrow),
 * 2. else the workout already started today (a set logged or a note saved),
 * 3. else the training day after the last one done (Back → Chest → Legs → … → back to the start),
 * 4. else (no history yet) today's weekday in the plan.
 */
export function useTodaysPlanDay(week: PlanDay[]) {
  const { session } = useAuth();
  const [recent, setRecent] = useState<{ date: string; value: Recent } | null>(null);
  const date = localDate();
  const [pickedWeekday, setPicked] = useDayChoice<number>('workout-pick', date);

  const load = useCallback(() => {
    if (!session) return;
    const d = localDate();
    fetchRecent(d)
      .then((value) => setRecent({ date: d, value }))
      .catch((e) => {
        console.warn('[today] loading recent workouts failed', e);
        setRecent({ date: d, value: { today: null, todayDone: false, last: null } });
      });
  }, [session]);
  useFocusEffect(load);
  // A new day started while the app was open: work out the next workout again.
  const stale = !!recent && recent.date !== date;
  useEffect(() => {
    if (stale) load();
  }, [stale, load]);

  const days = trainingDays(week);
  // The plan day it was logged under when that still matches (so two days with the same body
  // parts, e.g. Push twice a week, stay apart); else the first day with the same body parts.
  const planDayOf = (done: Done | null) =>
    done
      ? (days.find((d) => d.weekday === done.weekday && samePlanType(d.body_parts, done.parts)) ??
        days.find((d) => samePlanType(d.body_parts, done.parts)))
      : undefined;
  const fallback = week[isoWeekday() - 1];
  const ready = recent?.date === date;

  let day: PlanDay = fallback;
  let finished: PlanDay | null = null;
  if (days.length && ready) {
    const started = planDayOf(recent.value.today);
    if (recent.value.todayDone && started) finished = started;
    const choice = pickedWeekday != null ? days.find((d) => d.weekday === pickedWeekday) : undefined;
    const lastDone = planDayOf(recent.value.last);
    const next = lastDone ? days[(days.indexOf(lastDone) + 1) % days.length] : undefined;
    day = finished
      ? days[(days.indexOf(finished) + 1) % days.length]
      : // A workout already started today wins over an earlier "Change workout" pick.
        (started ?? choice ?? next ?? (fallback && !fallback.is_rest && isDaySet(fallback) ? fallback : days[0]));
  }

  return {
    day,
    /** Position in the plan's order, e.g. 2 of 6 (0 when the plan has no training days). */
    position: days.indexOf(day) + 1,
    total: days.length,
    days,
    ready: ready || !session,
    /** Today's workout, once it's finished; `day` is then the next one ("Up next"). */
    finished,
    /** Train a different plan day today (only offered before anything is logged). */
    choose: (weekday: number) => setPicked(weekday),
    /** Re-read the database (e.g. after the first set of the day is logged). */
    reload: load,
  };
}
