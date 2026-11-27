import Ionicons from '@expo/vector-icons/Ionicons';
import { router, usePreventRemove } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { DayEditorSheet } from '@/components/plan/DayEditorSheet';
import { ExerciseEditorSheet } from '@/components/plan/ExerciseEditorSheet';
import { AppText, Button, EmptyState, GlassCard, IconButton, Screen, Sheet } from '@/components/ui';
import { KIND_ICON, WEEKDAYS } from '@/data/library';
import { haptics } from '@/lib/haptics';
import { isDaySet, type PlanDay, type PlanExercise } from '@/lib/plan';
import { exerciseSummary } from '@/lib/units';
import { useAuth } from '@/providers/AuthProvider';
import { usePlan } from '@/providers/PlanProvider';
import { colors, radius, space, themed } from '@/theme';

/** Plan setup & editing: Step A = body parts per day, Step B = exercises per day. */
export default function PlanScreen() {
  const { week, loading, error, reload } = usePlan();

  if (loading) {
    return (
      <Screen withTabBar={false} title="Weekly plan">
        <ActivityIndicator color={colors.accent} style={{ marginTop: space.huge }} />
      </Screen>
    );
  }
  if (error) {
    return (
      <Screen withTabBar={false} title="Weekly plan">
        <GlassCard>
          <EmptyState icon="cloud-offline-outline" title="Couldn't load your plan" body={error} />
          <Button title="Try again" variant="glass" onPress={reload} />
        </GlassCard>
      </Screen>
    );
  }
  // Editor starts from a copy of the saved plan; nothing is saved until "Save plan".
  return <PlanEditor initial={week} />;
}

function PlanEditor({ initial }: { initial: PlanDay[] }) {
  const { profile, signOut } = useAuth();
  const { save } = usePlan();
  const onboarding = !profile?.onboarded_at;

  const [draft, setDraft] = useState<PlanDay[]>(() => structuredClone(initial));
  const [stage, setStage] = useState<'days' | 'exercises'>('days');
  const [editingDay, setEditingDay] = useState<number | null>(null);
  const [activeDay, setActiveDay] = useState<number>(() => initial.find((d) => !d.is_rest)?.weekday ?? 1);
  const [editingExercise, setEditingExercise] = useState<{ weekday: number; index: number | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Leaving with unsaved changes (Back, the browser/phone back button) asks first.
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(initial), [draft, initial]);
  const [discardAsk, setDiscardAsk] = useState<(() => void) | null>(null);
  const allowLeave = usePreventRemove(dirty && !saving, ({ repeat }) => setDiscardAsk(() => repeat));
  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const updateDay = (weekday: number, fn: (d: PlanDay) => PlanDay) =>
    setDraft((w) => w.map((d) => (d.weekday === weekday ? fn(d) : d)));

  const setCount = draft.filter(isDaySet).length;
  const allSet = setCount === 7;
  const trainingDays = draft.filter((d) => !d.is_rest);
  const emptyDays = trainingDays.filter((d) => d.exercises.length === 0);
  const current = draft[activeDay - 1];

  const goBack = () => {
    if (stage === 'exercises') return setStage('days');
    leave(); // asks "Discard changes?" first when something changed
  };

  const continueToExercises = () => {
    const firstTraining = draft.find((d) => !d.is_rest);
    if (firstTraining && draft[activeDay - 1].is_rest) setActiveDay(firstTraining.weekday);
    setStage('exercises');
  };

  const moveExercise = (index: number, dir: -1 | 1) => {
    haptics.tap();
    updateDay(activeDay, (d) => {
      const ex = [...d.exercises];
      const j = index + dir;
      if (j < 0 || j >= ex.length) return d;
      [ex[index], ex[j]] = [ex[j], ex[index]];
      return { ...d, exercises: ex };
    });
  };

  const doSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await save(draft);
    } catch (e) {
      console.warn('[plan] save failed', e);
      setSaveError('Could not save your plan. Check your connection and try again.');
      setSaving(false);
      return;
    }
    // Saved. Anything that goes wrong from here is navigation, not saving,
    // so never report it as "could not save".
    haptics.success();
    allowLeave();
    try {
      if (onboarding || !router.canGoBack()) router.replace('/');
      else router.back();
    } catch (e) {
      console.warn('[plan] navigation after save failed', e);
      router.replace('/');
    }
  };

  const showBack = !(onboarding && stage === 'days');

  return (
    <>
      <Screen
        withTabBar={false}
        eyebrow={stage === 'days' ? 'Step 1 of 2 · Body parts' : 'Step 2 of 2 · Exercises'}
        title={stage === 'days' ? 'Weekly plan' : 'Exercises'}
        left={showBack ? <IconButton icon="chevron-back" label="Back" onPress={goBack} /> : undefined}
        right={
          onboarding ? (
            // First-time setup has no Back: let someone on the wrong account get out.
            <IconButton icon="log-out-outline" label="Sign out" onPress={() => void signOut()} />
          ) : undefined
        }>
        {stage === 'days' ? (
          <>
            <AppText variant="body" tone="secondary">
              What do you train on each day? Tap a day to pick body parts, or mark it as a rest day.
            </AppText>

            <GlassCard padding={space.sm}>
              {draft.map((day, i) => {
                const set = isDaySet(day);
                const wd = WEEKDAYS[day.weekday - 1];
                return (
                  <Pressable
                    key={day.weekday}
                    accessibilityRole="button"
                    accessibilityLabel={`${wd.long}: ${day.is_rest ? 'Rest day' : day.body_parts.join(' and ') || 'not set'}`}
                    onPress={() => {
                      haptics.tap();
                      setEditingDay(day.weekday);
                    }}
                    style={({ pressed }) => [styles.dayRow, i < 6 && styles.divider, pressed && { opacity: 0.6 }]}
                    testID={`day-${wd.short}`}>
                    <View style={[styles.dayBadge, day.is_rest && styles.dayBadgeRest]}>
                      <AppText variant="bodyStrong" style={{ color: day.is_rest ? colors.cyan : colors.accent }}>
                        {wd.short}
                      </AppText>
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText variant="bodyStrong">{wd.long}</AppText>
                      <AppText variant="caption" tone={set ? 'secondary' : 'muted'} numberOfLines={1}>
                        {day.is_rest ? 'Rest day' : day.body_parts.length ? day.body_parts.join(' + ') : 'Tap to choose body parts'}
                      </AppText>
                    </View>
                    <Ionicons
                      name={set ? 'checkmark-circle' : 'add-circle-outline'}
                      size={22}
                      color={set ? colors.accent : colors.textMuted}
                    />
                  </Pressable>
                );
              })}
            </GlassCard>

            <Button
              title={allSet ? 'Continue to exercises' : `${setCount} of 7 days set`}
              iconRight={allSet ? 'arrow-forward' : undefined}
              disabled={!allSet}
              onPress={continueToExercises}
              testID="continue"
            />
            {!allSet && (
              <AppText variant="caption" tone="muted" center>
                Set every day (body parts or rest) to continue.
              </AppText>
            )}
          </>
        ) : (
          <>
            {trainingDays.length === 0 ? (
              <GlassCard>
                <EmptyState icon="bed-outline" title="Every day is a rest day" body="Go back and pick body parts for at least one day, or save as is." />
              </GlassCard>
            ) : (
              <>
                {/* Day picker */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                  {trainingDays.map((d) => {
                    const active = d.weekday === activeDay;
                    const empty = d.exercises.length === 0;
                    return (
                      <Pressable
                        key={d.weekday}
                        accessibilityRole="tab"
                        aria-selected={active}
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          haptics.tap();
                          setActiveDay(d.weekday);
                        }}
                        style={[styles.pill, active && styles.pillActive]}
                        testID={`pill-${WEEKDAYS[d.weekday - 1].short}`}>
                        <AppText variant="bodyStrong" style={{ color: active ? colors.onAccent : colors.text }}>
                          {WEEKDAYS[d.weekday - 1].short}
                        </AppText>
                        <View style={[styles.countDot, empty && { backgroundColor: colors.warning }, active && !empty && { backgroundColor: colors.onAccent }]}>
                          <AppText variant="caption" style={{ fontSize: 11, lineHeight: 14, color: active && !empty ? colors.accent : colors.onAccent }}>
                            {d.exercises.length}
                          </AppText>
                        </View>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {current && !current.is_rest && (
                  <GlassCard padding={space.lg}>
                    <View style={styles.dayHeader}>
                      <View style={{ flex: 1 }}>
                        <AppText variant="headline">{WEEKDAYS[current.weekday - 1].long}</AppText>
                        <AppText variant="caption" tone="accent">
                          {current.body_parts.join(' + ')}
                        </AppText>
                      </View>
                      <Pressable accessibilityRole="button" onPress={() => setEditingDay(current.weekday)} hitSlop={8}>
                        <AppText variant="caption" tone="muted">
                          Edit body parts
                        </AppText>
                      </Pressable>
                    </View>

                    {current.exercises.length === 0 ? (
                      <AppText variant="caption" tone="muted" style={{ paddingVertical: space.lg }} center>
                        No exercises yet. Add the ones you do on this day.
                      </AppText>
                    ) : (
                      current.exercises.map((ex, index) => (
                        <ExerciseRow
                          key={ex.id}
                          ex={ex}
                          first={index === 0}
                          last={index === current.exercises.length - 1}
                          onPress={() => setEditingExercise({ weekday: current.weekday, index })}
                          onUp={() => moveExercise(index, -1)}
                          onDown={() => moveExercise(index, 1)}
                        />
                      ))
                    )}

                    <Button
                      title="Add exercise"
                      icon="add"
                      variant="glass"
                      size="md"
                      onPress={() => setEditingExercise({ weekday: current.weekday, index: null })}
                      style={{ marginTop: space.md }}
                      testID="add-exercise"
                    />
                  </GlassCard>
                )}
              </>
            )}

            {saveError && (
              <AppText variant="caption" tone="danger" center accessibilityRole="alert">
                {saveError}
              </AppText>
            )}
            <Button
              title={emptyDays.length ? 'Add exercises to every day' : 'Save plan'}
              icon={emptyDays.length ? undefined : 'checkmark'}
              disabled={emptyDays.length > 0}
              loading={saving}
              onPress={doSave}
              testID="save-plan"
            />
            {emptyDays.length > 0 && (
              <AppText variant="caption" tone="muted" center>
                Still empty: {emptyDays.map((d) => WEEKDAYS[d.weekday - 1].short).join(', ')}
              </AppText>
            )}
          </>
        )}
      </Screen>

      {editingDay != null && (
        <DayEditorSheet
          key={`day-${editingDay}`}
          day={draft[editingDay - 1]}
          onClose={() => setEditingDay(null)}
          onSave={(patch) => {
            updateDay(editingDay, (d) => ({ ...d, ...patch }));
            haptics.light();
            setEditingDay(null);
          }}
        />
      )}

      {editingExercise && (
        <ExerciseEditorSheet
          key={`ex-${editingExercise.weekday}-${editingExercise.index ?? 'new'}`}
          dayLabel={WEEKDAYS[editingExercise.weekday - 1].long}
          bodyParts={draft[editingExercise.weekday - 1].body_parts}
          initial={editingExercise.index != null ? draft[editingExercise.weekday - 1].exercises[editingExercise.index] : undefined}
          defaultUnit={profile?.weight_unit ?? 'kg'}
          existingNames={draft[editingExercise.weekday - 1].exercises.map((e) => e.name)}
          onClose={() => setEditingExercise(null)}
          onSave={(ex) => {
            const { weekday, index } = editingExercise;
            updateDay(weekday, (d) => ({
              ...d,
              exercises: index == null ? [...d.exercises, ex] : d.exercises.map((e, i) => (i === index ? ex : e)),
            }));
            haptics.light();
            setEditingExercise(null);
          }}
          onDelete={
            editingExercise.index != null
              ? () => {
                  const { weekday, index } = editingExercise;
                  updateDay(weekday, (d) => ({ ...d, exercises: d.exercises.filter((_, i) => i !== index) }));
                  haptics.medium();
                  setEditingExercise(null);
                }
              : undefined
          }
        />
      )}

      {discardAsk && (
        <Sheet
          visible
          onClose={() => setDiscardAsk(null)}
          title="Discard changes?"
          subtitle="Your plan changes haven't been saved."
          footer={
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Button title="Keep editing" variant="glass" onPress={() => setDiscardAsk(null)} style={{ flex: 1 }} />
              <Button
                title="Discard"
                icon="trash-outline"
                onPress={() => {
                  const repeat = discardAsk;
                  setDiscardAsk(null);
                  allowLeave();
                  repeat();
                }}
                style={{ flex: 1 }}
                testID="discard-confirm"
              />
            </View>
          }>
          <AppText variant="body" tone="secondary">
            Leaving now throws away what you changed. Tap Save plan to keep it.
          </AppText>
        </Sheet>
      )}
    </>
  );
}

function ExerciseRow({
  ex,
  first,
  last,
  onPress,
  onUp,
  onDown,
}: {
  ex: PlanExercise;
  first: boolean;
  last: boolean;
  onPress: () => void;
  onUp: () => void;
  onDown: () => void;
}) {
  const { profile } = useAuth();
  return (
    <View style={[styles.exRow, !last && styles.divider]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Edit ${ex.name}`}
        onPress={onPress}
        style={({ pressed }) => [styles.exMain, pressed && { opacity: 0.6 }]}>
        <View style={styles.exIcon}>
          <Ionicons name={KIND_ICON[ex.kind]} size={17} color={colors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {ex.name}
          </AppText>
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {ex.rotation ? `Week ${ex.rotation} · ` : ''}
            {exerciseSummary(ex, profile?.distance_unit ?? 'km')}
          </AppText>
        </View>
      </Pressable>
      <View style={styles.reorder}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Move ${ex.name} up`} disabled={first} onPress={onUp} hitSlop={4} style={[styles.arrow, first && { opacity: 0.25 }]}>
          <Ionicons name="chevron-up" size={18} color={colors.textSecondary} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Move ${ex.name} down`} disabled={last} onPress={onDown} hitSlop={4} style={[styles.arrow, last && { opacity: 0.25 }]}>
          <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
  },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.divider },
  dayBadge: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  dayBadgeRest: { backgroundColor: colors.cyanSoft },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: 42,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.glassFillStrong,
    borderWidth: 1,
    borderColor: colors.glassStroke,
  },
  pillActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  countDot: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.sm },
  exRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.md },
  exMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  exIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  reorder: { flexDirection: 'row', gap: 2 },
  arrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.glassFill,
  },
}));
