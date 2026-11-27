import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { PlanDay, PlanExercise, Rotation } from '@/lib/plan';
import {
  applyRotation,
  beats,
  bestKey,
  countDone,
  deleteSetLog,
  ensureWorkout,
  fetchBests,
  fetchLastNote,
  fetchLastRotation,
  fetchLastSessions,
  fetchWorkout,
  hasRotation,
  insertSetLog,
  isDuplicateError,
  localDate,
  loggedRotation,
  makeSetLog,
  plannedSetsFor,
  plannedSetsForDay,
  saveWorkoutNote,
  setPrFlag,
  setWorkoutCompleted,
  type Best,
  type LastSession,
  type SetEntry,
  type SetLog,
} from '@/lib/workout';
import { useDayChoice } from '@/hooks/useDayChoice';
import { useAuth } from '@/providers/AuthProvider';

/** What logging a set would mean: which reward it earns. */
export type LogPreview = {
  /** A new personal record for this exercise. */
  pr: boolean;
  /** The first set logged today. */
  firstOfDay: boolean;
  finishedExercise: boolean;
  /** Every planned set of the day is now done. */
  finishedDay: boolean;
};
export type LogResult = ({ ok: true } & LogPreview) | { ok: false; error: string };

const NOTHING: LogPreview = { pr: false, firstOfDay: false, finishedExercise: false, finishedDay: false };

function analyse(
  day: PlanDay,
  ex: PlanExercise,
  log: SetLog,
  current: SetLog[],
  completedAt: string | null,
  best: Best | undefined,
): LogPreview {
  const next = [...current, log];
  const planned = plannedSetsForDay(day);
  const exPlanned = plannedSetsFor(ex);
  const exDone = new Set(next.filter((s) => s.plan_exercise_id === ex.id && s.set_number <= exPlanned).map((s) => s.set_number));
  // A PR must beat the best from earlier days and anything logged today. A brand-new exercise has no PRs yet.
  let pr = false;
  if (best) {
    const top = current
      .filter((s) => s.exercise_name === ex.name && s.kind === ex.kind)
      .reduce<Best>((b, s) => (beats(ex.kind, s, b) ? s : b), best);
    pr = beats(ex.kind, log, top);
  }
  return {
    pr,
    firstOfDay: current.length === 0,
    finishedExercise: exDone.size >= exPlanned,
    finishedDay: planned > 0 && countDone(day, next) >= planned && !completedAt,
  };
}

const SAVE_ERROR = "Couldn't save that set. Check your connection and try again.";

/**
 * Today's logged sets. Logging and undoing update the screen instantly,
 * then save to the database; if saving fails the change is rolled back.
 *
 * The sets list lives in a ref as well as in state: two taps that arrive in the
 * same instant (before React re-renders) must still see each other's changes,
 * or the same set gets saved twice.
 */
export function useTodayWorkout(fullDay: PlanDay) {
  const { session } = useAuth();
  const userId = session?.user.id;

  const [date, setDate] = useState(localDate);
  // A new day started while the app stayed open (e.g. training past midnight): switch to it, so
  // sets never land in yesterday's workout. (Adjusting state while rendering is React's own pattern.)
  const nowDate = localDate();
  if (date !== nowDate) setDate(nowDate);
  const [sets, setSetsState] = useState<SetLog[]>([]);
  const [completedAt, setCompletedState] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fullDayRef = useRef(fullDay);
  useEffect(() => {
    fullDayRef.current = fullDay;
  });

  // ---- Alternating exercises (Week A / Week B) ----
  // Today's turn: whatever was already logged today, else the user's pick, else the one NOT done last time.
  const rotating = hasRotation(fullDay);
  const rotationKey = fullDay.exercises.map((ex) => `${ex.rotation ?? '-'}:${ex.name}`).join('|');
  const [lastRotation, setLastRotation] = useState<{ key: string; value: Rotation | null } | null>(null);
  const [choice, setChoice] = useDayChoice<Rotation>(`rotation-${fullDay.weekday}`, date);
  useEffect(() => {
    if (!userId || !rotating) return;
    let live = true;
    const key = `${date}|${rotationKey}`;
    fetchLastRotation(date, fullDayRef.current)
      .then((value) => live && setLastRotation({ key, value }))
      .catch((e) => {
        console.warn('[workout] loading last rotation failed', e);
        if (live) setLastRotation({ key, value: null });
      });
    return () => {
      live = false;
    };
  }, [userId, date, rotating, rotationKey]);
  const rotationReady = !rotating || lastRotation?.key === `${date}|${rotationKey}`;
  const logged = loggedRotation(fullDay, sets);
  const suggested: Rotation = lastRotation?.value === 'A' ? 'B' : 'A';
  const active: Rotation | null = rotating ? (logged ?? choice ?? suggested) : null;
  const day = useMemo(() => applyRotation(fullDay, active), [fullDay, active]);

  // ---- The note from the last time this workout was done, and what was lifted then ----
  const partsKey = fullDay.body_parts.join('|');
  const [lastNote, setLastNote] = useState<{ date: string; note: string } | null>(null);
  const [lastSessions, setLastSessions] = useState<Map<string, LastSession>>(new Map());

  const setsRef = useRef<SetLog[]>([]);
  const completedRef = useRef<string | null>(null);
  const writeSets = useCallback((fn: (s: SetLog[]) => SetLog[]) => {
    setsRef.current = fn(setsRef.current);
    setSetsState(setsRef.current);
  }, []);
  const writeCompleted = useCallback((v: string | null) => {
    completedRef.current = v;
    setCompletedState(v);
  }, []);

  const workoutId = useRef<string | null>(null);
  const ensuring = useRef<Promise<string> | null>(null);
  /** Saves still in flight; a background refresh waits for them so it can't undo what's on screen. */
  const inFlight = useRef(0);
  /** Bumped on every local change, so a fetch that started earlier doesn't overwrite newer taps. */
  const version = useRef(0);
  /** Inserts still being saved, by set id, so an undo waits for its insert to land first. */
  const inserting = useRef(new Map<string, Promise<unknown>>());
  const dayRef = useRef(day);
  useEffect(() => {
    dayRef.current = day;
  });

  // Best sets from earlier days, for spotting PRs. Missing (still loading or offline) just means no PR pop.
  const bests = useRef(new Map<string, Best>());
  const exercisesKey = fullDay.exercises.map(bestKey).join('|');

  /**
   * Re-check today's PR flags for some exercises (after an undo, or when the earlier bests arrive
   * after sets were already logged): walk today's sets in order against the best from earlier days.
   */
  const refreshPrs = useCallback(
    async (keys: string[]) => {
      const changes: { id: string; is_pr: boolean }[] = [];
      for (const key of new Set(keys)) {
        // Only exercises whose earlier best is known: once today is finished the screen moves on
        // to the next workout and loads ITS bests, and today's PRs must not be judged without theirs.
        const earlier = bests.current.get(key);
        if (!earlier) continue;
        let top: Best | null = earlier;
        const today = setsRef.current
          .filter((x) => bestKey({ name: x.exercise_name, kind: x.kind }) === key)
          .sort((a, b) => a.logged_at.localeCompare(b.logged_at));
        for (const x of today) {
          const pr = x.kind !== 'cardio' && top != null && beats(x.kind, x, top);
          if (pr) top = x;
          if (pr !== x.is_pr) changes.push({ id: x.id, is_pr: pr });
        }
      }
      if (!changes.length) return;
      const flags = new Map(changes.map((c) => [c.id, c.is_pr]));
      writeSets((list) => list.map((x) => (flags.has(x.id) ? { ...x, is_pr: flags.get(x.id)! } : x)));
      for (const c of changes) {
        await inserting.current.get(c.id); // let a set still being saved land first
        await setPrFlag(c.id, c.is_pr).catch((e) => console.warn('[workout] updating a PR flag failed', e));
      }
    },
    [writeSets],
  );
  useEffect(() => {
    if (!userId) return;
    let live = true;
    const exercises = fullDayRef.current.exercises;
    fetchBests(date, exercises)
      .then((b) => {
        if (!live) return;
        bests.current = b;
        // Sets logged before the bests arrived were saved without their PR flag.
        const logged = setsRef.current.map((x) => bestKey({ name: x.exercise_name, kind: x.kind }));
        if (logged.length) void refreshPrs(logged);
      })
      .catch((e) => console.warn('[workout] loading bests failed', e));
    fetchLastSessions(date, exercises)
      .then((m) => live && setLastSessions(m))
      .catch((e) => console.warn('[workout] loading last sessions failed', e));
    return () => {
      live = false;
    };
  }, [userId, date, exercisesKey, refreshPrs]);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    fetchLastNote(date, partsKey ? partsKey.split('|') : [])
      .then((n) => live && setLastNote(n))
      .catch((e) => console.warn('[workout] loading last note failed', e));
    return () => {
      live = false;
    };
  }, [userId, date, partsKey]);

  const load = useCallback(
    async (opts?: { silent?: boolean; force?: boolean }) => {
      if (!userId) return;
      if (opts?.silent && !opts.force && inFlight.current > 0) return;
      if (!opts?.silent) setLoading(true);
      const startedAt = version.current;
      try {
        const w = await fetchWorkout(date);
        if (version.current !== startedAt) return; // the user tapped meanwhile; keep their changes
        workoutId.current = w?.id ?? null;
        ensuring.current = null;
        writeSets(() => w?.sets ?? []);
        writeCompleted(w?.completed_at ?? null);
        setNote(w?.note ?? '');
        setError(null);
      } catch {
        if (!opts?.silent) setError("Couldn't load today's workout. Check your connection.");
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [userId, date, writeSets, writeCompleted],
  );

  // A new date: forget the old day's workout before loading the new one.
  const loadedDate = useRef(date);
  useEffect(() => {
    if (loadedDate.current === date) return;
    loadedDate.current = date;
    workoutId.current = null;
    ensuring.current = null;
    version.current++;
    writeSets(() => []);
    writeCompleted(null);
    setNote('');
  }, [date, writeSets, writeCompleted]);

  useEffect(() => {
    // Fetching is an external sync; its state updates happen after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Coming back to the app: start a new day after midnight, otherwise pick up
  // anything logged on another device.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      if (date !== localDate()) setDate(localDate());
      else load({ silent: true });
    });
    return () => sub.remove();
  }, [date, load]);

  /** The workout row is created on the first logged set (two quick taps share one request). */
  const getWorkoutId = useCallback(() => {
    if (workoutId.current) return Promise.resolve(workoutId.current);
    if (!ensuring.current) {
      ensuring.current = ensureWorkout(userId!, date, dayRef.current)
        .then((id) => (workoutId.current = id))
        .catch((e) => {
          ensuring.current = null;
          throw e;
        });
    }
    return ensuring.current;
  }, [userId, date]);

  const logSet = useCallback(
    async (ex: PlanExercise, setNumber: number, entry: SetEntry): Promise<LogResult> => {
      if (!userId) return { ok: false, error: SAVE_ERROR };
      // Midnight passed since the screen last drew: start the new day instead of adding to yesterday.
      if (date !== localDate()) {
        setDate(localDate());
        return { ok: false, error: "A new day has started. Loading today's workout…" };
      }
      // Already logged (a repeated tap): nothing to save.
      if (setsRef.current.some((s) => s.plan_exercise_id === ex.id && s.set_number === setNumber)) {
        return { ok: true, ...NOTHING };
      }

      const log = makeSetLog(ex, setNumber, entry);
      const result = analyse(dayRef.current, ex, log, setsRef.current, completedRef.current, bests.current.get(bestKey(ex)));
      log.is_pr = result.pr;
      const { finishedDay } = result;
      writeSets((s) => [...s, log]);
      version.current++;
      const doneAt = finishedDay ? new Date().toISOString() : null;
      if (finishedDay) writeCompleted(doneAt);

      inFlight.current++;
      const save = (async () => {
        const id = await getWorkoutId();
        await insertSetLog(userId, id, log);
        // The set is saved now; if marking the day finished fails, keep the set (Finish can be redone).
        if (finishedDay) {
          await setWorkoutCompleted(id, doneAt).catch((e) => {
            console.warn('[workout] marking the day finished failed', e);
            writeCompleted(null);
          });
        }
      })();
      inserting.current.set(log.id, save.catch(() => {}));
      try {
        await save;
        return { ok: true, ...result };
      } catch (e) {
        writeSets((s) => s.filter((x) => x.id !== log.id));
        if (finishedDay) writeCompleted(null);
        version.current++;
        if (isDuplicateError(e)) {
          // Another device already logged this set: show what the database has.
          void load({ silent: true, force: true });
          return { ok: true, ...NOTHING };
        }
        console.warn('[workout] log set failed', e);
        return { ok: false, error: SAVE_ERROR };
      } finally {
        inFlight.current--;
        inserting.current.delete(log.id);
      }
    },
    [userId, date, getWorkoutId, writeSets, writeCompleted, load],
  );

  const undoSet = useCallback(
    async (log: SetLog): Promise<{ ok: boolean; error?: string }> => {
      // Already undone (a repeated tap): nothing to delete.
      if (!setsRef.current.some((x) => x.id === log.id)) return { ok: true };
      const wasCompleted = completedRef.current;
      writeSets((s) => s.filter((x) => x.id !== log.id));
      if (wasCompleted) writeCompleted(null);
      version.current++;
      inFlight.current++;
      try {
        // If this set is still being saved, let that finish first, or the delete misses it.
        await inserting.current.get(log.id);
        await deleteSetLog(log.id);
        if (wasCompleted && workoutId.current) await setWorkoutCompleted(workoutId.current, null);
        // Removing a PR set can make a later set of the same exercise today the record.
        void refreshPrs([bestKey({ name: log.exercise_name, kind: log.kind })]);
        return { ok: true };
      } catch (e) {
        console.warn('[workout] undo set failed', e);
        writeSets((s) => (s.some((x) => x.id === log.id) ? s : [...s, log]));
        if (wasCompleted) writeCompleted(wasCompleted);
        version.current++;
        return { ok: false, error: "Couldn't undo that set. Check your connection and try again." };
      } finally {
        inFlight.current--;
      }
    },
    [writeSets, writeCompleted, refreshPrs],
  );

  /** What logging this set would earn (worked out before saving, so the reward shows instantly). */
  const preview = useCallback((ex: PlanExercise, setNumber: number, entry: SetEntry): LogPreview => {
    if (setsRef.current.some((s) => s.plan_exercise_id === ex.id && s.set_number === setNumber)) return NOTHING;
    const log = makeSetLog(ex, setNumber, entry);
    return analyse(dayRef.current, ex, log, setsRef.current, completedRef.current, bests.current.get(bestKey(ex)));
  }, []);

  /** Save the note for today (creates today's workout if nothing is logged yet). */
  const saveNote = useCallback(
    async (text: string): Promise<{ ok: boolean; error?: string }> => {
      if (!userId) return { ok: false, error: "Couldn't save the note." };
      const before = note;
      setNote(text);
      try {
        const id = await getWorkoutId();
        await saveWorkoutNote(id, text);
        return { ok: true };
      } catch (e) {
        console.warn('[workout] saving note failed', e);
        setNote(before);
        return { ok: false, error: "Couldn't save the note. Check your connection and try again." };
      }
    },
    [userId, note, getWorkoutId],
  );

  /**
   * Mark today's workout finished (or not). Used by "Finish workout" when some sets were skipped,
   * and by "Reopen" to carry on logging. Only works once a set is logged (the workout row exists).
   */
  const setFinished = useCallback(
    async (finished: boolean): Promise<{ ok: boolean; error?: string }> => {
      const id = workoutId.current;
      if (!id) return { ok: false, error: 'Log a set first.' };
      const before = completedRef.current;
      const at = finished ? (before ?? new Date().toISOString()) : null;
      writeCompleted(at);
      version.current++;
      try {
        await setWorkoutCompleted(id, at);
        return { ok: true };
      } catch (e) {
        console.warn('[workout] finishing failed', e);
        writeCompleted(before);
        return { ok: false, error: "Couldn't save that. Check your connection and try again." };
      }
    },
    [writeCompleted],
  );

  /** Swap today's turn (A ↔ B). Only allowed before anything of today's turn is logged. */
  const switchRotation = useCallback(() => {
    if (!active || logged) return;
    setChoice(active === 'A' ? 'B' : 'A');
  }, [active, logged, setChoice]);

  /** Quietly re-read the database (e.g. when the Today tab comes back into view). */
  const refresh = useCallback(() => load({ silent: true }), [load]);

  const planned = plannedSetsForDay(day);
  const done = countDone(day, sets);

  return {
    date,
    /** Today's exercises (only this turn's alternating ones). */
    day,
    sets,
    done,
    planned,
    completedAt,
    loading: loading || !rotationReady,
    error,
    reload: () => load(),
    refresh,
    preview,
    logSet,
    undoSet,
    note,
    saveNote,
    setFinished,
    lastNote,
    lastSessions,
    rotation: active,
    /** True when today's turn can still be swapped (nothing of it logged yet). */
    canSwitchRotation: !!active && !logged,
    switchRotation,
  };
}
