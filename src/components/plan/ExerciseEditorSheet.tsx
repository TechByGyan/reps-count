import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import { Pressable, View, type ScrollViewInstance } from 'react-native';

import { AppText, Button, Chip, NumberField, SegmentedControl, Sheet, TextField } from '@/components/ui';
import { KIND_ICON, KIND_LABEL, suggestionsFor, type ExerciseKind } from '@/data/library';
import { haptics } from '@/lib/haptics';
import { MAX_SETS, newId, normalizeSets, type PlanExercise, type Rotation, type SetTarget } from '@/lib/plan';
import { fromKg, fromMeters, toKg, toMeters, type DistanceUnit, type WeightUnit } from '@/lib/units';
import { useAuth } from '@/providers/AuthProvider';
import { colors, radius, space, themed } from '@/theme';

const KINDS: ExerciseKind[] = ['weight_reps', 'bodyweight', 'time', 'cardio'];

/** A set row in the editor; `key` keeps rows stable when one in the middle is removed. */
type SetRow = SetTarget & { key: string };

const toRows = (sets: SetTarget[]): SetRow[] => sets.map((s) => ({ ...s, key: newId() }));

function initialRows(initial?: PlanExercise): SetRow[] {
  // Cardio has no sets, so expand its (empty) targets as if it were a set-based exercise.
  const sets = initial ? (initial.set_targets ?? normalizeSets({ ...initial, kind: 'weight_reps' })) : null;
  if (sets?.length) return toRows(sets);
  return toRows(Array.from({ length: 3 }, () => ({ reps: 10, weight_kg: null, seconds: 60 })));
}

/** Add or edit one exercise: name, type, and each set's weight × reps (or time / distance). */
export function ExerciseEditorSheet({
  dayLabel,
  bodyParts,
  initial,
  defaultUnit,
  existingNames,
  onClose,
  onSave,
  onDelete,
}: {
  dayLabel: string;
  bodyParts: string[];
  initial?: PlanExercise;
  defaultUnit: WeightUnit;
  existingNames: string[];
  onClose: () => void;
  onSave: (ex: PlanExercise) => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [kind, setKind] = useState<ExerciseKind>(initial?.kind ?? 'weight_reps');
  const [rows, setRows] = useState<SetRow[]>(() => initialRows(initial));
  const [unit, setUnit] = useState<WeightUnit>(initial?.weight_unit ?? defaultUnit);
  // Cardio is one session (minutes + distance), not sets.
  const [seconds, setSeconds] = useState<number | null>(initial?.kind === 'cardio' ? initial.target_seconds : 20 * 60);
  const [meters, setMeters] = useState<number | null>(initial?.target_meters ?? null);
  // Distances are stored in metres; km / mi is the account's display setting (also used on Today).
  const { profile, updateProfile } = useAuth();
  const [distUnit, setDistUnitState] = useState<DistanceUnit>(profile?.distance_unit ?? 'km');
  const setDistUnit = (u: DistanceUnit) => {
    setDistUnitState(u);
    if (u !== profile?.distance_unit) void updateProfile({ distance_unit: u });
  };
  const [rotation, setRotation] = useState<Rotation | 'every'>(initial?.rotation ?? 'every');
  const [showErrors, setShowErrors] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const suggestions = suggestionsFor(bodyParts).filter(
    (s) => !existingNames.some((n) => n.toLowerCase() === s.name.toLowerCase()),
  );

  const updateRow = (key: string, patch: Partial<SetTarget>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  // A new set starts as a copy of the last one, which is usually the easiest starting point.
  const addSet = () => {
    setRows((rs) => (rs.length >= MAX_SETS ? rs : [...rs, { ...rs[rs.length - 1], key: newId() }]));
    // Wait for the new set to render, then bring it (and the Add set button) into view.
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
  };

  const removeSet = (key: string) => {
    haptics.tap();
    setRows((rs) => (rs.length <= 1 ? rs : rs.filter((r) => r.key !== key)));
  };

  const changeKind = (k: ExerciseKind) => {
    setKind(k);
    // Time defaults to 60 s per set; cardio to a 20-minute session.
    if (k === 'time') setRows((rs) => rs.map((r) => (!r.seconds || r.seconds > 10 * 60 ? { ...r, seconds: 60 } : r)));
    if (k === 'cardio' && (!seconds || seconds < 5 * 60)) setSeconds(20 * 60);
  };

  const pick = (s: { name: string; kind: ExerciseKind }) => {
    setName(s.name);
    setKind(s.kind);
    if (s.kind === 'time') {
      const secs = s.name === 'Plank' || s.name === 'Dead Hang' ? 60 : 30;
      setRows((rs) => rs.map((r) => ({ ...r, seconds: secs })));
    }
    if (s.kind === 'cardio') setSeconds(20 * 60);
  };

  const usesReps = kind === 'weight_reps' || kind === 'bodyweight';

  const problem = (() => {
    if (!name.trim()) return 'Give the exercise a name';
    if (usesReps) {
      const i = rows.findIndex((r) => !r.reps);
      if (i >= 0) return `Add reps for set ${i + 1}`;
    }
    if (kind === 'time') {
      const i = rows.findIndex((r) => !r.seconds);
      if (i >= 0) return `Add the time for set ${i + 1}`;
    }
    if (kind === 'cardio' && !seconds && !meters) return 'Add a time or a distance';
    return undefined;
  })();

  const save = () => {
    if (problem) {
      setShowErrors(true);
      return;
    }
    // Keep only the fields this kind of exercise uses.
    const setTargets: SetTarget[] | null =
      kind === 'cardio'
        ? null
        : rows.map((r) => ({
            reps: usesReps ? r.reps : null,
            weight_kg: kind === 'weight_reps' && r.weight_kg != null ? Math.round(r.weight_kg * 100) / 100 : null,
            seconds: kind === 'time' ? r.seconds : null,
          }));
    const first = setTargets?.[0];
    onSave({
      id: initial?.id ?? newId(),
      name: name.trim().replace(/\s+/g, ' '),
      kind,
      // The set count and first set's values are kept as a simple summary next to the full list.
      target_sets: setTargets ? setTargets.length : null,
      target_reps: first?.reps ?? null,
      target_weight_kg: first?.weight_kg ?? null,
      weight_unit: unit,
      target_seconds: kind === 'cardio' ? seconds : (first?.seconds ?? null),
      target_meters: kind === 'cardio' && meters ? Math.round(meters * 10) / 10 : null,
      set_targets: setTargets,
      rotation: rotation === 'every' ? null : rotation,
    });
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      scrollRef={scrollRef}
      title={initial ? 'Edit exercise' : 'Add exercise'}
      subtitle={`${dayLabel}${bodyParts.length ? ` · ${bodyParts.join(' + ')}` : ''}`}
      footer={
        <View style={{ gap: space.sm }}>
          {showErrors && problem && name.trim() !== '' && (
            <AppText variant="caption" tone="danger" center accessibilityRole="alert">
              {problem}
            </AppText>
          )}
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            {onDelete && (
              <Button title="Delete" variant="danger" icon="trash-outline" onPress={onDelete} style={{ flex: 1 }} />
            )}
            <Button
              title={initial ? 'Save' : 'Add exercise'}
              icon={initial ? 'checkmark' : 'add'}
              onPress={save}
              style={{ flex: 2 }}
              testID="save-exercise"
            />
          </View>
        </View>
      }>
      {!initial && suggestions.length > 0 && (
        <View style={{ gap: space.sm }}>
          <AppText variant="label" tone="muted">
            Suggestions
          </AppText>
          <View style={styles.chips}>
            {suggestions.slice(0, 20).map((s) => (
              <Chip key={s.name} label={s.name} selected={name === s.name} onPress={() => pick(s)} />
            ))}
          </View>
        </View>
      )}

      <TextField
        label="Exercise name"
        icon={KIND_ICON[kind]}
        placeholder="e.g. Lat Pulldown"
        value={name}
        onChangeText={setName}
        maxLength={60}
        autoCapitalize="words"
        error={showErrors && !name.trim() ? 'Give the exercise a name' : undefined}
        testID="exercise-name"
      />

      <View style={{ gap: space.sm }}>
        <AppText variant="label" tone="muted">
          How is it logged?
        </AppText>
        <View style={styles.chips}>
          {KINDS.map((k) => (
            <Chip key={k} label={KIND_LABEL[k]} icon={KIND_ICON[k]} selected={kind === k} onPress={() => changeKind(k)} />
          ))}
        </View>
      </View>

      <View style={{ gap: space.sm }}>
        <AppText variant="label" tone="muted">
          How often?
        </AppText>
        <SegmentedControl
          value={rotation}
          onChange={setRotation}
          options={[
            { value: 'every', label: 'Every time' },
            { value: 'A', label: 'Week A' },
            { value: 'B', label: 'Week B' },
          ]}
        />
        {rotation !== 'every' && (
          <AppText variant="caption" tone="muted">
            Week A and Week B exercises take turns on this day. Example: Deadlift in Week A, Bent Over Row in Week B.
            The app picks the one you didn&apos;t do last time.
          </AppText>
        )}
      </View>

      {kind === 'weight_reps' && (
        <View style={{ gap: space.sm }}>
          <AppText variant="label" tone="muted">
            Weight unit
          </AppText>
          <SegmentedControl
            value={unit}
            onChange={setUnit}
            options={[
              { value: 'kg', label: 'kg' },
              { value: 'lbs', label: 'lbs' },
            ]}
          />
        </View>
      )}

      {kind !== 'cardio' && (
        <View style={{ gap: space.sm }}>
          <View style={styles.setsHeader}>
            <AppText variant="label" tone="muted">
              Sets
            </AppText>
            <AppText variant="caption" tone="muted">
              {rows.length} {rows.length === 1 ? 'set' : 'sets'}
            </AppText>
          </View>

          {rows.map((r, i) => (
            <View key={r.key} style={styles.setCard} testID={`set-${i + 1}`}>
              <View style={styles.setTop}>
                <AppText variant="bodyStrong" tone="accent">
                  Set {i + 1}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove set ${i + 1}`}
                  accessibilityState={{ disabled: rows.length <= 1 }}
                  disabled={rows.length <= 1}
                  onPress={() => removeSet(r.key)}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.removeBtn,
                    rows.length <= 1 && { opacity: 0.25 },
                    pressed && { opacity: 0.5 },
                  ]}
                  testID={`remove-set-${i + 1}`}>
                  <Ionicons name="trash-outline" size={16} color={colors.danger} />
                </Pressable>
              </View>
              <View style={styles.row}>
                {kind === 'weight_reps' && (
                  <NumberField
                    label={`Set ${i + 1} weight (${unit})`}
                    hideLabel
                    suffix={unit}
                    value={r.weight_kg == null ? null : fromKg(r.weight_kg, unit)}
                    onChange={(v) => updateRow(r.key, { weight_kg: v == null ? null : toKg(v, unit) })}
                    step={unit === 'kg' ? 2.5 : 5}
                    decimals={1}
                    max={unit === 'kg' ? 1000 : 2200}
                    testID={`weight-${i + 1}`}
                  />
                )}
                {usesReps && (
                  <NumberField
                    label={`Set ${i + 1} reps`}
                    hideLabel
                    suffix="reps"
                    value={r.reps}
                    onChange={(v) => updateRow(r.key, { reps: v })}
                    min={1}
                    max={200}
                    testID={`reps-${i + 1}`}
                  />
                )}
                {kind === 'time' && (
                  <NumberField
                    label={`Set ${i + 1} seconds`}
                    hideLabel
                    suffix="sec"
                    value={r.seconds}
                    onChange={(v) => updateRow(r.key, { seconds: v })}
                    min={5}
                    max={3600}
                    step={5}
                    testID={`seconds-${i + 1}`}
                  />
                )}
              </View>
            </View>
          ))}

          <Button
            title={rows.length >= MAX_SETS ? `Max ${MAX_SETS} sets` : 'Add set'}
            icon="add"
            variant="glass"
            size="md"
            disabled={rows.length >= MAX_SETS}
            onPress={addSet}
            testID="add-set"
          />
          {kind === 'weight_reps' && (
            <AppText variant="caption" tone="muted">
              Each set can have its own weight and reps. Leave a weight empty if you&apos;re not sure yet. Switching kg ↔
              lbs converts the numbers.
            </AppText>
          )}
        </View>
      )}

      {kind === 'bodyweight' && (
        <AppText variant="caption" tone="muted">
          Bodyweight moves are logged by reps only, like pull-ups or push-ups.
        </AppText>
      )}

      {kind === 'cardio' && (
        <View style={{ gap: space.sm }}>
          <View style={styles.row}>
            <NumberField
              label="Minutes"
              value={seconds == null ? null : Math.round(seconds / 60)}
              onChange={(v) => setSeconds(v == null ? null : v * 60)}
              min={1}
              max={600}
            />
            <NumberField
              label={`Distance (${distUnit})`}
              value={meters == null ? null : fromMeters(meters, distUnit)}
              onChange={(v) => setMeters(v == null ? null : toMeters(v, distUnit))}
              step={0.5}
              decimals={2}
              max={500}
            />
          </View>
          <SegmentedControl
            value={distUnit}
            onChange={setDistUnit}
            options={[
              { value: 'km', label: 'km' },
              { value: 'mi', label: 'miles' },
            ]}
          />
          <AppText variant="caption" tone="muted">
            Fill in time, distance, or both.
          </AppText>
        </View>
      )}
    </Sheet>
  );
}

const styles = themed(() => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', gap: space.md },
  setsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  setCard: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.glassStroke,
  },
  setTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  removeBtn: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dangerSoft,
  },
}));
