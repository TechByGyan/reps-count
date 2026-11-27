import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View, type ScrollViewInstance } from 'react-native';

import { AppText, Button, NumberField, Sheet } from '@/components/ui';
import { cleanEntry, deleteWorkout, entryProblem, saveWorkoutEdits } from '@/lib/edit';
import { haptics } from '@/lib/haptics';
import { shortDay } from '@/lib/history';
import {
  formatDistance,
  formatDuration,
  fromKg,
  fromMeters,
  toKg,
  toMeters,
  trimNumber,
  type DistanceUnit,
  type WeightUnit,
} from '@/lib/units';
import type { SetEntry, SetLog, Workout } from '@/lib/workout';
import { colors, fonts, radius, space, themed } from '@/theme';

const MAX_NOTE = 2000;

function describe(s: Pick<SetLog, 'kind' | 'reps' | 'weight_kg' | 'seconds' | 'meters'>, unit: WeightUnit, dist: DistanceUnit) {
  if (s.kind === 'weight_reps') return s.weight_kg != null ? `${trimNumber(fromKg(s.weight_kg, unit))} ${unit} × ${s.reps ?? '–'}` : `${s.reps ?? '–'} reps`;
  if (s.kind === 'bodyweight') return `${s.reps ?? '–'} reps`;
  if (s.kind === 'cardio') return [formatDuration(s.seconds), formatDistance(s.meters, dist)].filter(Boolean).join(' · ') || '–';
  return formatDuration(s.seconds) || '–';
}

/** The exercises of a workout, in the order they were done, each with its sets. */
export function groupByExercise(sets: SetLog[]) {
  const groups: { name: string; sets: SetLog[] }[] = [];
  for (const s of sets) {
    const g = groups.find((x) => x.name === s.exercise_name);
    if (g) g.sets.push(s);
    else groups.push({ name: s.exercise_name, sets: [s] });
  }
  for (const g of groups) g.sets.sort((a, b) => a.set_number - b.set_number);
  return groups;
}

const toEntry = (s: SetLog): SetEntry => ({ reps: s.reps, weight_kg: s.weight_kg, seconds: s.seconds, meters: s.meters });
const same = (s: SetLog, e: SetEntry) => {
  const c = cleanEntry(s.kind, e);
  return c.reps === s.reps && c.weight_kg === s.weight_kg && c.seconds === s.seconds && c.meters === s.meters;
};

/**
 * One past workout: its note, then every exercise and set.
 * "Edit" lets the user fix numbers, remove sets, change the note or delete the whole workout.
 */
export function WorkoutSheet({
  workout,
  unit,
  distanceUnit = 'km',
  onClose,
  onChanged,
}: {
  workout: Workout;
  unit: WeightUnit;
  distanceUnit?: DistanceUnit;
  onClose: () => void;
  /** Called after a change is saved (or the workout deleted), to reload the list. Awaited before the sheet updates. */
  onChanged?: () => Promise<unknown> | void;
}) {
  const [editing, setEditing] = useState(false);
  const [entries, setEntries] = useState<Map<string, SetEntry>>(new Map());
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [note, setNote] = useState(workout.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [noteFocused, setNoteFocused] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const groups = groupByExercise(workout.sets);
  const prs = workout.sets.filter((s) => s.is_pr).length;
  const valueOf = (s: SetLog) => entries.get(s.id) ?? toEntry(s);
  const update = (s: SetLog, patch: Partial<SetEntry>) => {
    setError(null);
    setEntries((m) => new Map(m).set(s.id, { ...valueOf(s), ...patch }));
  };
  const toggleRemove = (s: SetLog) => {
    haptics.tap();
    setError(null);
    setRemoved((r) => {
      const next = new Set(r);
      if (next.has(s.id)) next.delete(s.id);
      else next.add(s.id);
      return next;
    });
  };

  const startEditing = () => {
    haptics.tap();
    setEntries(new Map());
    setRemoved(new Set());
    setNote(workout.note ?? '');
    setError(null);
    setConfirmDelete(false);
    setEditing(true);
  };

  const changed = new Map([...entries].filter(([id, e]) => {
    const s = workout.sets.find((x) => x.id === id);
    return s && !removed.has(id) && !same(s, e);
  }));
  const noteChanged = note.trim() !== (workout.note ?? '').trim();
  const dirty = changed.size > 0 || removed.size > 0 || noteChanged;

  const save = async () => {
    for (const [id, e] of changed) {
      const s = workout.sets.find((x) => x.id === id)!;
      const problem = entryProblem(s.kind, e);
      if (problem) return setError(`${s.exercise_name}, set ${s.set_number}: ${problem.toLowerCase()}.`);
    }
    setBusy(true);
    setError(null);
    try {
      await saveWorkoutEdits(workout, { changed, removed, note: noteChanged ? note : null });
      haptics.success();
      // Show the saved values straight away: wait for the fresh copy before leaving edit mode.
      await Promise.resolve(onChanged?.()).catch(() => {});
      setEditing(false);
    } catch (e) {
      console.warn('[history] saving edits failed', e);
      setError("Couldn't save your changes. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteWorkout(workout);
      haptics.success();
      await Promise.resolve(onChanged?.()).catch(() => {});
      onClose();
    } catch (e) {
      console.warn('[history] deleting workout failed', e);
      setError("Couldn't delete this workout. Check your connection and try again.");
      setBusy(false);
    }
  };

  const title = workout.body_parts.join(' + ') || 'Workout';

  return (
    <Sheet
      visible
      onClose={onClose}
      scrollRef={scrollRef}
      title={title}
      subtitle={`${shortDay(workout.workout_date)} · ${groups.length} exercise${groups.length === 1 ? '' : 's'} · ${workout.sets.length} set${workout.sets.length === 1 ? '' : 's'}${prs ? ` · ${prs} PR${prs === 1 ? '' : 's'}` : ''}`}
      footer={
        <View style={{ gap: space.sm }}>
          {error && (
            <AppText variant="caption" tone="danger" accessibilityRole="alert" center>
              {error}
            </AppText>
          )}
          {editing ? (
            <View style={styles.footerRow}>
              <Button
                title="Cancel"
                variant="glass"
                onPress={() => {
                  setEditing(false);
                  setError(null);
                }}
                disabled={busy}
                style={{ flex: 1 }}
                testID="history-cancel"
              />
              <Button
                title="Save changes"
                icon="checkmark"
                onPress={save}
                loading={busy}
                disabled={!dirty}
                style={{ flex: 1.4 }}
                testID="history-save"
              />
            </View>
          ) : (
            onChanged && <Button title="Edit workout" icon="create-outline" variant="glass" onPress={startEditing} testID="history-edit" />
          )}
        </View>
      }>
      {editing ? (
        <View style={styles.noteEdit}>
          <AppText variant="label" tone="muted">
            Note
          </AppText>
          <TextInput
            value={note}
            onChangeText={(t) => {
              setNote(t);
              setError(null);
            }}
            placeholder="Add your note"
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.accent}
            multiline
            maxLength={MAX_NOTE}
            accessibilityLabel="Note"
            onFocus={() => setNoteFocused(true)}
            onBlur={() => setNoteFocused(false)}
            style={[styles.input, noteFocused && { borderColor: colors.accentFocus }]}
            testID="history-note"
          />
        </View>
      ) : (
        !!workout.note && (
          <View style={styles.note}>
            <Ionicons name="document-text" size={16} color={colors.warning} />
            <AppText variant="bodyStrong" style={{ flex: 1 }}>
              {workout.note}
            </AppText>
          </View>
        )
      )}

      {groups.map((g) => (
        <View key={g.name} style={styles.card}>
          <AppText variant="bodyStrong">{g.name}</AppText>
          {g.sets.map((s) =>
            editing ? (
              <EditRow
                key={s.id}
                set={s}
                value={valueOf(s)}
                removed={removed.has(s.id)}
                unit={unit}
                distanceUnit={distanceUnit}
                onChange={(patch) => update(s, patch)}
                onToggleRemove={() => toggleRemove(s)}
              />
            ) : (
              <View key={s.id} style={styles.setRow}>
                <AppText variant="caption" tone="muted" style={{ width: 48 }}>
                  {s.kind === 'cardio' ? 'Session' : `Set ${s.set_number}`}
                </AppText>
                <AppText variant="caption" tone="primary" style={{ flex: 1 }}>
                  {describe(s, unit, distanceUnit)}
                </AppText>
                {s.is_pr && (
                  <View style={styles.pr}>
                    <Ionicons name="trophy" size={11} color={colors.gold} />
                    <AppText variant="caption" tone="secondary" style={{ fontSize: 11 }}>
                      PR
                    </AppText>
                  </View>
                )}
              </View>
            ),
          )}
        </View>
      ))}

      {editing && (
        <View style={styles.deleteBox}>
          {confirmDelete ? (
            <>
              <AppText variant="caption" tone="secondary" center>
                Delete {title} on {shortDay(workout.workout_date)}? All its sets and the note go too. This can&apos;t be undone.
              </AppText>
              <View style={styles.footerRow}>
                <Button title="Keep it" variant="glass" size="md" onPress={() => setConfirmDelete(false)} disabled={busy} style={{ flex: 1 }} />
                <Button
                  title="Delete"
                  icon="trash-outline"
                  variant="danger"
                  size="md"
                  onPress={remove}
                  loading={busy}
                  style={{ flex: 1 }}
                  testID="history-delete-confirm"
                />
              </View>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                haptics.tap();
                setConfirmDelete(true);
                setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
              }}
              hitSlop={8}
              style={styles.deleteLink}
              testID="history-delete">
              <Ionicons name="trash-outline" size={16} color={colors.danger} />
              <AppText variant="caption" tone="danger">
                Delete this whole workout
              </AppText>
            </Pressable>
          )}
        </View>
      )}
    </Sheet>
  );
}

function EditRow({
  set: s,
  value,
  removed,
  unit,
  distanceUnit,
  onChange,
  onToggleRemove,
}: {
  set: SetLog;
  value: SetEntry;
  removed: boolean;
  unit: WeightUnit;
  distanceUnit: DistanceUnit;
  onChange: (patch: Partial<SetEntry>) => void;
  onToggleRemove: () => void;
}) {
  const n = s.set_number;
  const name = `${s.exercise_name} set ${n}`;
  return (
    <View style={styles.editRow} testID={`edit-${s.exercise_name}-${n}`}>
      <AppText variant="caption" tone="muted" style={{ width: 40 }}>
        {s.kind === 'cardio' ? 'Sess.' : `Set ${n}`}
      </AppText>
      {removed ? (
        <AppText variant="caption" tone="danger" style={{ flex: 1, textDecorationLine: 'line-through' }}>
          {describe(s, unit, distanceUnit)} · will be removed
        </AppText>
      ) : (
        <View style={styles.fields}>
          {s.kind === 'weight_reps' && (
            <NumberField
              label={`${name} weight (${unit})`}
              hideLabel
              suffix={unit}
              value={value.weight_kg == null ? null : fromKg(value.weight_kg, unit)}
              onChange={(v) => onChange({ weight_kg: v == null ? null : toKg(v, unit) })}
              step={unit === 'kg' ? 2.5 : 5}
              decimals={1}
              max={unit === 'kg' ? 1000 : 2200}
            />
          )}
          {(s.kind === 'weight_reps' || s.kind === 'bodyweight') && (
            <NumberField label={`${name} reps`} hideLabel suffix="reps" value={value.reps} onChange={(v) => onChange({ reps: v })} max={200} />
          )}
          {s.kind === 'time' && (
            <NumberField
              label={`${name} seconds`}
              hideLabel
              suffix="sec"
              value={value.seconds}
              onChange={(v) => onChange({ seconds: v })}
              step={5}
              max={3600}
            />
          )}
          {s.kind === 'cardio' && (
            <>
              <NumberField
                label="Minutes"
                hideLabel
                suffix="min"
                value={value.seconds == null ? null : Math.round(value.seconds / 60)}
                onChange={(v) => onChange({ seconds: v == null ? null : v * 60 })}
                max={600}
              />
              <NumberField
                label={`Distance (${distanceUnit})`}
                hideLabel
                suffix={distanceUnit}
                value={value.meters == null ? null : fromMeters(value.meters, distanceUnit)}
                onChange={(v) => onChange({ meters: v == null ? null : toMeters(v, distanceUnit) })}
                step={0.5}
                decimals={2}
                max={500}
              />
            </>
          )}
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={removed ? `Keep ${name}` : `Remove ${name}`}
        onPress={onToggleRemove}
        hitSlop={6}
        style={({ pressed }) => [styles.trash, pressed && { opacity: 0.6 }]}
        testID={`edit-remove-${s.exercise_name}-${n}`}>
        <Ionicons name={removed ? 'arrow-undo' : 'trash-outline'} size={17} color={removed ? colors.textSecondary : colors.danger} />
      </Pressable>
    </View>
  );
}

const styles = themed(() => ({
  note: {
    flexDirection: 'row',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft,
  },
  noteEdit: { gap: space.xs },
  input: {
    minHeight: 72,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.glassStroke,
    backgroundColor: colors.surfaceStrong,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 15,
    textAlignVertical: 'top',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  card: {
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.glassStroke,
  },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52 },
  fields: { flex: 1, flexDirection: 'row', gap: space.sm },
  trash: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceStrong,
  },
  pr: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.pill,
    backgroundColor: colors.goldSoft,
  },
  footerRow: { flexDirection: 'row', gap: space.sm },
  deleteBox: { gap: space.md, paddingTop: space.sm },
  deleteLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingVertical: space.sm },
}));
