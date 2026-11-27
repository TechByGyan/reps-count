import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { GorillaPop, burstDuration, type Burst } from '@/components/reward/GorillaPop';
import { Sticker, type StickerName } from '@/components/reward/Sticker';
import { AppText, Button, NumberField, Sheet } from '@/components/ui';
import type { LogPreview, LogResult } from '@/hooks/useTodayWorkout';
import { useRewards } from '@/hooks/useRewards';
import { normalizeSets, type PlanExercise } from '@/lib/plan';
import {
  formatDistance,
  formatDuration,
  formatWeight,
  fromKg,
  fromMeters,
  toKg,
  toMeters,
  type DistanceUnit,
} from '@/lib/units';
import { localDate, plannedSetsFor, type LastSession, type SetEntry, type SetLog } from '@/lib/workout';
import { colors, radius, space, themed } from '@/theme';

const CHEERS = ['Strong!', 'Beast mode!', 'Nice work!', 'Keep going!', 'Solid!', "That's it!"];
const SET_STICKERS: StickerName[] = ['flex', 'thumbs', 'squat', 'deadlift'];
const EXERCISE_STICKERS: StickerName[] = ['roar', 'proud'];
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

/** The plan's targets for each set (cardio is one session). */
function targetsFor(ex: PlanExercise): SetEntry[] {
  if (ex.kind === 'cardio') return [{ reps: null, weight_kg: null, seconds: ex.target_seconds, meters: ex.target_meters }];
  const targets = ex.set_targets ?? normalizeSets(ex) ?? [];
  return targets.map((t) => ({ ...t, meters: null }));
}

/** "Thu 12 Nov" for a YYYY-MM-DD date. */
function shortDate(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

const fromLog = (l: SetLog): SetEntry => ({ reps: l.reps, weight_kg: l.weight_kg, seconds: l.seconds, meters: l.meters });

/**
 * Numbers typed but not ticked yet, per exercise, so closing the sheet doesn't lose them.
 * Kept for today only, and dropped if the plan's targets change.
 */
const drafts = new Map<string, { date: string; plan: string; entries: SetEntry[] }>();
const planKey = (ex: PlanExercise) => JSON.stringify(targetsFor(ex));

/**
 * Starting values: what was already logged today, then any unsaved edits, otherwise the plan's
 * target. A weighted exercise with no weight in the plan starts from last time's weight.
 */
function initialEntries(ex: PlanExercise, logs: SetLog[], last?: LastSession): SetEntry[] {
  const draft = drafts.get(ex.id);
  const useDraft = draft && draft.date === localDate() && draft.plan === planKey(ex);
  return targetsFor(ex).map((t, i) => {
    const l = logs.find((x) => x.set_number === i + 1);
    if (l) return fromLog(l);
    if (useDraft) return draft.entries[i] ?? t;
    if (ex.kind === 'weight_reps' && t.weight_kg == null && last?.sets.length) {
      const prev = last.sets.find((x) => x.set_number === i + 1) ?? last.sets[last.sets.length - 1];
      if (prev.weight_kg != null) return { ...t, weight_kg: prev.weight_kg };
    }
    return t;
  });
}

function describe(kind: PlanExercise['kind'], v: SetEntry, unit: PlanExercise['weight_unit'], dist: DistanceUnit) {
  switch (kind) {
    case 'weight_reps':
      return v.weight_kg != null ? `${formatWeight(v.weight_kg, unit)} × ${v.reps ?? '–'}` : `${v.reps ?? '–'} reps`;
    case 'bodyweight':
      return `${v.reps ?? '–'} reps`;
    case 'time':
      return formatDuration(v.seconds) || '–';
    case 'cardio':
      return [formatDuration(v.seconds), formatDistance(v.meters, dist)].filter(Boolean).join(' · ') || '–';
  }
}

function missing(kind: PlanExercise['kind'], v: SetEntry) {
  if ((kind === 'weight_reps' || kind === 'bodyweight') && !v.reps) return 'Add your reps first';
  if (kind === 'time' && !v.seconds) return 'Add the time first';
  if (kind === 'cardio' && !v.seconds && !v.meters) return 'Add a time or a distance first';
  return undefined;
}

/** Log today's sets for one exercise: each set starts from the plan, tap ✓ when it's done. */
export function LogSetsSheet({
  exercise: ex,
  logs,
  distanceUnit,
  last,
  preview,
  onLog,
  onUndo,
  onClose,
  onDayComplete,
}: {
  exercise: PlanExercise;
  logs: SetLog[];
  distanceUnit: DistanceUnit;
  /** What was done the last time this exercise came up (before today). */
  last?: LastSession;
  /** What logging this set would earn (first set of the day, PR, exercise or day finished). */
  preview: (setNumber: number, entry: SetEntry) => LogPreview;
  onLog: (setNumber: number, entry: SetEntry) => Promise<LogResult>;
  onUndo: (log: SetLog) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
  /** The last set of the day was saved: time for the big celebration. */
  onDayComplete?: () => void;
}) {
  const rewards = useRewards();
  const [entries, setEntries] = useState<SetEntry[]>(() => initialEntries(ex, logs, last));
  const targets = targetsFor(ex);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<{ set: number; text: string } | null>(null);
  const [pending, setPending] = useState<number[]>([]);
  // State updates land on the next render; this ref blocks a second tap in the same instant.
  const busyRef = useRef(new Set<number>());
  const onDayCompleteRef = useRef(onDayComplete);
  useEffect(() => {
    onDayCompleteRef.current = onDayComplete;
  });

  useEffect(() => {
    drafts.set(ex.id, { date: localDate(), plan: planKey(ex), entries });
  }, [ex, entries]);

  // Clear the cheer once its animation is over, so screen readers don't find stale text.
  useEffect(() => {
    if (!burst) return;
    const t = setTimeout(() => setBurst((b) => (b?.id === burst.id ? null : b)), burstDuration(burst) + 100);
    return () => clearTimeout(t);
  }, [burst]);

  const total = plannedSetsFor(ex);
  const unit = ex.weight_unit;
  const logFor = (n: number) => logs.find((l) => l.set_number === n);
  const doneCount = Array.from({ length: total }, (_, i) => logFor(i + 1)).filter(Boolean).length;
  const cardio = ex.kind === 'cardio';

  const update = (i: number, patch: Partial<SetEntry>) => {
    setEntries((es) => es.map((e, j) => (j === i ? { ...e, ...patch } : e)));
    if (hint?.set === i + 1) setHint(null);
  };

  /** Pick the sticker and words for a logged set. Biggest moment wins. */
  const rewardFor = (m: LogPreview, n?: number): Omit<Burst, 'id'> => {
    const cheer = pick(m.finishedExercise ? CHEERS.filter((c) => c !== 'Keep going!') : CHEERS);
    if (m.finishedDay) return { sticker: 'complete', big: true, text: m.pr ? 'Done, with a new PR!' : 'Every set done today!' };
    if (m.pr) return { sticker: 'pr', big: true, text: `New ${ex.name} record!` };
    if (m.firstOfDay) return { sticker: 'letsgo', big: true, text: cardio ? 'Session logged' : 'First set done!' };
    if (cardio) return { sticker: 'hydrate', text: `Session logged · ${cheer}` };
    if (m.finishedExercise) return { sticker: pick(EXERCISE_STICKERS), text: `${ex.name} done · ${cheer}` };
    return { sticker: pick(SET_STICKERS), text: n ? `Set ${n} done · ${cheer}` : cheer };
  };

  const toggle = async (n: number) => {
    if (busyRef.current.has(n)) return;
    busyRef.current.add(n);
    setError(null);
    const existing = logFor(n);
    setPending((p) => [...p, n]);
    try {
      if (existing) {
        const res = await onUndo(existing);
        // Keep what was logged in the fields, so a quick fix is one tap away.
        if (res.ok) setEntries((es) => es.map((e, j) => (j === n - 1 ? fromLog(existing) : e)));
        else setError(res.error ?? null);
        return;
      }
      const entry = entries[n - 1];
      const problem = missing(ex.kind, entry);
      if (problem) {
        setHint({ set: n, text: problem });
        return;
      }
      setHint(null);
      // Sets with no planned weight pick up the weight just used, so it isn't typed again for every set.
      if (ex.kind === 'weight_reps' && entry.weight_kg != null) {
        setEntries((es) =>
          es.map((e, j) => (j > n - 1 && e.weight_kg == null && !logFor(j + 1) ? { ...e, weight_kg: entry.weight_kg } : e)),
        );
      }
      // Work out the reward now, so there's one pop with the right sticker and words.
      const moment = preview(n, entry);
      setBurst({ id: Date.now(), ...rewardFor(moment, n) });
      // Reward first so it feels instant; the save happens right after.
      if (moment.pr) rewards.newPr();
      else if (moment.finishedDay) rewards.dayFinished();
      else rewards.setLogged();
      const res = await onLog(n, entry);
      if (!res.ok) {
        setBurst(null); // don't keep celebrating a set that didn't save
        setError(res.error);
      } else if (res.finishedDay) {
        // Let the "every set done" pop play for a moment, then hand over to the full-screen celebration.
        setTimeout(() => onDayCompleteRef.current?.(), 1100);
      }
    } finally {
      busyRef.current.delete(n);
      setPending((p) => p.filter((x) => x !== n));
    }
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={ex.name}
      subtitle={
        (cardio ? (doneCount ? 'Session logged' : 'Log your session') : `${doneCount} of ${total} sets done`) +
        (last ? ` · last done ${shortDate(last.date)}` : '')
      }
      overlay={<GorillaPop burst={burst} />}
      footer={
        <View style={{ gap: space.sm }}>
          {error && (
            <View style={styles.error}>
              <View style={styles.errorSticker}>
                <Sticker name="tired" size={40} />
              </View>
              <AppText variant="caption" tone="danger" accessibilityRole="alert" style={{ flexShrink: 1 }}>
                {error}
              </AppText>
            </View>
          )}
          <Button title="Done" icon="checkmark" variant="glass" onPress={onClose} testID="log-done" />
        </View>
      }>
      {entries.slice(0, total).map((entry, i) => {
        const n = i + 1;
        const log = logFor(n);
        const logged = !!log;
        const busy = pending.includes(n);
        const target = describe(ex.kind, targets[i], unit, distanceUnit);
        const prev = last?.sets.find((s) => s.set_number === n);
        return (
          <View key={n} style={[styles.card, logged && styles.cardDone]} testID={`log-set-${n}`}>
            <View style={styles.top}>
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong" tone={logged ? 'accent' : 'primary'}>
                  {cardio ? 'Session' : `Set ${n}`}
                </AppText>
                <AppText variant="caption" tone="muted" numberOfLines={1}>
                  Target: {target}
                </AppText>
                {prev && (
                  <AppText variant="caption" tone="secondary" numberOfLines={1} testID={`last-${n}`}>
                    Last time: {describe(prev.kind, fromLog(prev), unit, distanceUnit)}
                  </AppText>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={logged ? `Undo ${cardio ? 'session' : `set ${n}`}` : `Log ${cardio ? 'session' : `set ${n}`}`}
                accessibilityState={{ disabled: busy, checked: logged }}
                disabled={busy}
                onPress={() => toggle(n)}
                hitSlop={6}
                style={({ pressed }) => [styles.check, logged && styles.checkOn, (pressed || busy) && { opacity: 0.6 }]}
                testID={`log-check-${n}`}>
                <Ionicons name={logged ? 'checkmark' : 'checkmark-outline'} size={24} color={logged ? colors.onAccent : colors.accent} />
              </Pressable>
            </View>

            {log ? (
              // Same height as the input row, so undoing doesn't make the sheet jump.
              <View style={styles.loggedBox} testID={`logged-${n}`}>
                <Ionicons name="checkmark-circle" size={18} color={colors.accent} />
                <AppText variant="headline" tone="accent" numberOfLines={1}>
                  Logged: {describe(ex.kind, fromLog(log), unit, distanceUnit)}
                </AppText>
              </View>
            ) : (
              <View style={styles.row}>
                {ex.kind === 'weight_reps' && (
                  <NumberField
                    label={`Set ${n} weight (${unit})`}
                    hideLabel
                    suffix={unit}
                    value={entry.weight_kg == null ? null : fromKg(entry.weight_kg, unit)}
                    onChange={(v) => update(i, { weight_kg: v == null ? null : toKg(v, unit) })}
                    step={unit === 'kg' ? 2.5 : 5}
                    decimals={1}
                    max={unit === 'kg' ? 1000 : 2200}
                    testID={`log-weight-${n}`}
                  />
                )}
                {(ex.kind === 'weight_reps' || ex.kind === 'bodyweight') && (
                  <NumberField
                    label={`Set ${n} reps`}
                    hideLabel
                    suffix="reps"
                    value={entry.reps}
                    onChange={(v) => update(i, { reps: v })}
                    min={0}
                    max={200}
                    testID={`log-reps-${n}`}
                  />
                )}
                {ex.kind === 'time' && (
                  <NumberField
                    label={`Set ${n} seconds`}
                    hideLabel
                    suffix="sec"
                    value={entry.seconds}
                    onChange={(v) => update(i, { seconds: v })}
                    min={0}
                    max={3600}
                    step={5}
                    testID={`log-seconds-${n}`}
                  />
                )}
                {cardio && (
                  <>
                    <NumberField
                      label="Minutes"
                      hideLabel
                      suffix="min"
                      value={entry.seconds == null ? null : Math.round(entry.seconds / 60)}
                      onChange={(v) => update(i, { seconds: v == null ? null : v * 60 })}
                      max={600}
                      testID="log-minutes"
                    />
                    <NumberField
                      label={`Distance (${distanceUnit})`}
                      hideLabel
                      suffix={distanceUnit}
                      value={entry.meters == null ? null : fromMeters(entry.meters, distanceUnit)}
                      onChange={(v) => update(i, { meters: v == null ? null : toMeters(v, distanceUnit) })}
                      step={0.5}
                      decimals={2}
                      max={500}
                      testID="log-distance"
                    />
                  </>
                )}
              </View>
            )}
            {hint?.set === n && (
              <AppText variant="caption" tone="danger" accessibilityRole="alert">
                {hint.text}
              </AppText>
            )}
          </View>
        );
      })}

      <AppText variant="caption" tone="muted">
        {cardio
          ? 'Change the numbers if today was different, then tap ✓.'
          : 'Each set starts from your plan. Change the numbers if today was different, then tap ✓. Tap ✓ again to undo.'}
      </AppText>
    </Sheet>
  );
}

const styles = themed(() => ({
  card: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.glassStroke,
  },
  cardDone: { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  row: { flexDirection: 'row', gap: space.md },
  check: {
    width: 46,
    height: 46,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.accent,
  },
  checkOn: { backgroundColor: colors.accent },
  error: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  // A light disc behind the dark gorilla so it stands out on the dark sheet.
  errorSticker: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.stickerDisc,
  },
  loggedBox: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.sunken,
  },
}));
