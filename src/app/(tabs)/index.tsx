import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { WorkoutSheet } from '@/components/progress/WorkoutSheet';
import { ChallengeCard } from '@/components/challenges/ChallengeCard';
import { BadgeCelebration } from '@/components/reward/BadgeCelebration';
import { Celebration } from '@/components/reward/Celebration';
import { Sticker, preloadStickers } from '@/components/reward/Sticker';
import { LogSetsSheet } from '@/components/today/LogSetsSheet';
import { LastNoteCard } from '@/components/today/NoteCards';
import { AppText, Button, GlassCard, IconButton, ProgressRing, Screen, SectionHeader, Sheet } from '@/components/ui';
import { KIND_ICON, WEEKDAYS, isoWeekday } from '@/data/library';
import { useChallenges } from '@/hooks/useChallenges';
import { challengeLine, useReminders } from '@/hooks/useReminders';
import { focusChallenge } from '@/lib/challenges';
import { useTodayWorkout } from '@/hooks/useTodayWorkout';
import { useTodaysPlanDay } from '@/hooks/useTodaysPlanDay';
import { haptics } from '@/lib/haptics';
import { exerciseSummary } from '@/lib/units';
import { bestKey, fetchWorkout, plannedSetsFor, type Workout } from '@/lib/workout';
import { useAuth } from '@/providers/AuthProvider';
import { usePlan } from '@/providers/PlanProvider';
import { colors, radius, space, themed } from '@/theme';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function todayLabel() {
  return new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
}

export default function TodayScreen() {
  const { profile } = useAuth();
  const { week } = usePlan();
  const hasPlan = !!profile?.onboarded_at;
  const weekday = isoWeekday();
  const distanceUnit = profile?.distance_unit ?? 'km';
  // Today's workout follows the plan's ORDER (the one after the last workout done), not the weekday.
  const plan = useTodaysPlanDay(week);
  const workout = useTodayWorkout(plan.day);
  // Today's exercises: alternating ones (Week A / Week B) are already narrowed down to today's turn.
  const today = workout.day;
  const dayName = plan.position ? `Workout ${plan.position} of ${plan.total}` : WEEKDAYS[weekday - 1].long;
  const [choosing, setChoosing] = useState(false);
  const canChange = plan.ready && plan.total > 1 && workout.sets.length === 0 && !workout.loading;
  const workoutName = today.body_parts.join(' + ');
  const turnNames = today.exercises.filter((e) => e.rotation).map((e) => e.name);
  const { refresh } = workout;
  useEffect(() => {
    preloadStickers();
  }, []);
  // Coming back to this tab: quietly pick up sets logged elsewhere (the first visit loads already).
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else refresh();
    }, [refresh]),
  );
  const { done, planned: plannedSets } = workout;
  // Re-count the streak whenever today's logged sets change (first set logged, or all undone).
  // What's on screen for today (trained or not, PRs) beats the database, which can lag a moment.
  const prsLive = workout.sets.filter((s) => s.is_pr).length;
  const hasSets = workout.sets.length > 0;
  const liveReady = !workout.loading;
  const todayLive = useMemo(
    () => (liveReady ? { date: workout.date, prs: prsLive, trained: hasSets } : null),
    [liveReady, hasSets, workout.date, prsLive],
  );
  const { summary: stats, pending, acknowledge } = useChallenges(
    week,
    `${workout.sets.length > 0}|${plan.finished?.weekday ?? ''}`,
    todayLive,
  );
  const focus = stats ? focusChallenge(stats) : null;

  // Morning / evening reminders on the phone, re-planned whenever any of this changes.
  const turnText = workout.rotation && turnNames.length ? `Week ${workout.rotation}: ${turnNames.join(' + ')}` : null;
  const afterToday = plan.finished
    ? plan.day
    : plan.total && plan.position
      ? plan.days[plan.position % plan.total]
      : null;
  const afterPos = afterToday ? plan.days.indexOf(afterToday) + 1 : 0;
  useReminders({
    profile,
    ready: hasPlan && plan.ready && !workout.loading && !!stats,
    week,
    trainedToday: hasSets,
    lastTrained: stats?.lastTrained ?? null,
    today: {
      name: workoutName,
      position: plan.position ? `Workout ${plan.position} of ${plan.total}` : dayName,
      turn: turnText,
      note: workout.lastNote?.note ?? null,
    },
    nextDay: afterToday,
    // Once today is finished, the screen already shows the next workout with its turn and note.
    nextKnown: plan.finished ? { turn: turnText, note: workout.lastNote?.note ?? null } : null,
    nextPosition: afterPos ? `Workout ${afterPos} of ${plan.total}` : '',
    challenge: challengeLine(focus, stats),
  });
  const trainingDays = plan.total;
  const progress = plannedSets ? Math.min(1, done / plannedSets) : 0;
  const complete = plannedSets > 0 && done >= plannedSets;
  const [loggingId, setLoggingId] = useState<string | null>(null);
  const logging = today.exercises.find((e) => e.id === loggingId);

  // ---- Finishing the day ----
  // Once today's workout is finished, `plan.day` is the NEXT workout ("Up next") and
  // `plan.finished` is the one done today.
  const finished = plan.finished;
  const upNext = !!finished;
  const nextDay = plan.total > 1 && plan.position ? plan.days[plan.position % plan.total] : undefined;
  const [celebrating, setCelebrating] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [viewing, setViewing] = useState<Workout | null>(null);
  const { setFinished } = workout;
  const unit = profile?.weight_unit ?? 'kg';
  const prsToday = prsLive;

  const finishEarly = async () => {
    setFinishing(true);
    setFinishError(null);
    const res = await setFinished(true);
    setFinishing(false);
    if (!res.ok) return setFinishError(res.error ?? null);
    setConfirmFinish(false);
    setCelebrating(true);
  };
  const closeCelebration = () => {
    setCelebrating(false);
    plan.reload(); // switches Home to the next workout
  };
  const reopen = async () => {
    haptics.tap();
    const res = await setFinished(false);
    if (res.ok) plan.reload();
  };
  const openToday = async () => {
    haptics.tap();
    try {
      const w = await fetchWorkout(workout.date);
      if (w) setViewing(w);
    } catch (e) {
      console.warn('[today] loading workout failed', e);
    }
  };

  const doneFor = (exId: string, total: number) =>
    new Set(workout.sets.filter((s) => s.plan_exercise_id === exId && s.set_number <= total).map((s) => s.set_number)).size;

  if (hasPlan && !plan.ready) {
    return (
      <Screen eyebrow={todayLabel()} title="Today">
        <GlassCard glow={colors.accent}>
          <View style={{ paddingVertical: space.huge, alignItems: 'center', gap: space.md }}>
            <ActivityIndicator color={colors.accent} />
            <AppText variant="caption" tone="muted">
              Finding your next workout…
            </AppText>
          </View>
        </GlassCard>
      </Screen>
    );
  }

  return (
    <Screen
      eyebrow={todayLabel()}
      title="Today"
      right={<IconButton icon="person-outline" label="Account" onPress={() => router.push('/settings')} />}>
      {/* Hero: today's progress */}
      <GlassCard glow={colors.accent}>
        <View style={styles.hero}>
          <ProgressRing progress={plan.finished ? 1 : progress}>
            {!hasPlan ? (
              <Sticker name="deadlift" size={96} />
            ) : finished ? (
              <Sticker name="proud" size={92} label="Today's workout done" />
            ) : today.is_rest ? (
              <Sticker name="rest" size={96} label="Rest day" />
            ) : complete ? (
              <Sticker name="proud" size={92} label="Workout complete" />
            ) : (
              <>
                <AppText variant="numberSm" testID="today-percent">
                  {Math.round(progress * 100)}%
                </AppText>
                <AppText variant="caption" tone="muted" testID="today-sets">
                  {done} / {plural(plannedSets, 'set')}
                </AppText>
              </>
            )}
          </ProgressRing>
          <View style={{ flex: 1, gap: space.xs }}>
            {finished ? (
              <>
                <AppText variant="label" tone="accent">
                  Today · done
                </AppText>
                <AppText variant="title">{finished.body_parts.join(' + ')}</AppText>
                <View style={styles.doneRow}>
                  <Ionicons
                    name={prsToday ? 'trophy' : 'checkmark-circle'}
                    size={15}
                    color={prsToday ? colors.gold : colors.accent}
                  />
                  <AppText variant="caption" tone="secondary" testID="today-finished">
                    {plural(workout.sets.length, 'set')}
                    {prsToday ? ` · ${plural(prsToday, 'PR')}` : ''}
                  </AppText>
                </View>
                <View style={styles.links}>
                  <Pressable accessibilityRole="button" onPress={openToday} hitSlop={8} testID="today-view">
                    <AppText variant="caption" tone="accent">
                      View / edit
                    </AppText>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={reopen} hitSlop={8} testID="today-reopen">
                    <AppText variant="caption" tone="muted">
                      Reopen
                    </AppText>
                  </Pressable>
                </View>
              </>
            ) : !hasPlan ? (
              <>
                <AppText variant="headline">No plan yet</AppText>
                <AppText variant="caption" tone="secondary">
                  Build your weekly plan and today&apos;s workout will show up here.
                </AppText>
              </>
            ) : today.is_rest ? (
              <>
                <AppText variant="label" tone="accent">
                  {dayName}
                </AppText>
                <AppText variant="title">Rest day</AppText>
                <AppText variant="caption" tone="secondary">
                  Recover well. Your streak is safe today.
                </AppText>
                <Pressable accessibilityRole="button" onPress={() => router.push('/plan')} hitSlop={8} testID="rest-edit-plan">
                  <AppText variant="caption" tone="accent">
                    Edit plan
                  </AppText>
                </Pressable>
              </>
            ) : (
              <>
                <AppText variant="label" tone="accent">
                  {dayName}
                </AppText>
                <AppText variant="title">{today.body_parts.join(' + ')}</AppText>
                {complete ? (
                  <View style={styles.doneRow}>
                    <Ionicons name="trophy" size={15} color={colors.gold} />
                    <AppText variant="caption" tone="accent" testID="today-complete">
                      Workout complete. Great job!
                    </AppText>
                  </View>
                ) : (
                  <AppText variant="caption" tone="secondary">
                    {plural(today.exercises.length, 'exercise')} · {plural(plannedSets - done, 'set')} to go
                  </AppText>
                )}
                {canChange && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Do a different workout today"
                    onPress={() => {
                      haptics.tap();
                      setChoosing(true);
                    }}
                    hitSlop={8}
                    style={styles.change}
                    testID="change-workout">
                    <Ionicons name="swap-horizontal" size={14} color={colors.accent} />
                    <AppText variant="caption" tone="accent">
                      Change workout
                    </AppText>
                  </Pressable>
                )}
              </>
            )}
          </View>
        </View>
        {!hasPlan && (
          <Button
            title="Build my plan"
            iconRight="arrow-forward"
            onPress={() => router.push('/plan')}
            style={{ marginTop: space.xl }}
            testID="build-plan"
          />
        )}
      </GlassCard>

      {hasPlan && !today.is_rest && finished && <SectionHeader title={`Up next · ${dayName}`} />}

      {hasPlan && !today.is_rest && workout.lastNote && (
        <LastNoteCard note={workout.lastNote.note} date={workout.lastNote.date} workoutName={workoutName} />
      )}

      {hasPlan && !today.is_rest && (
        <>
          {finished ? (
            <View style={styles.nextHead}>
              <AppText variant="title">{today.body_parts.join(' + ')}</AppText>
              <AppText variant="caption" tone="muted">
                Your next workout. It opens for logging on your next training day.
              </AppText>
            </View>
          ) : (
            <SectionHeader title="Today's exercises" action="Edit plan" onAction={() => router.push('/plan')} />
          )}
          {workout.rotation && !workout.loading && (
            <View style={styles.turn} testID="rotation-banner">
              <Ionicons name="swap-horizontal" size={16} color={colors.cyan} />
              <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
                Week {workout.rotation}: {turnNames.join(' + ')}
              </AppText>
              {workout.canSwitchRotation && !finished && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    haptics.tap();
                    workout.switchRotation();
                  }}
                  hitSlop={8}
                  testID="rotation-switch">
                  <AppText variant="caption" tone="accent">
                    Switch to Week {workout.rotation === 'A' ? 'B' : 'A'}
                  </AppText>
                </Pressable>
              )}
            </View>
          )}
          {workout.error && (
            <GlassCard padding={space.lg}>
              <AppText variant="caption" tone="danger">
                {workout.error}
              </AppText>
              <Button title="Try again" variant="glass" size="md" onPress={workout.reload} style={{ marginTop: space.md }} />
            </GlassCard>
          )}
          <GlassCard padding={space.lg} style={{ paddingVertical: 0 }}>
            {today.exercises.map((ex, i) => {
              const total = plannedSetsFor(ex);
              const exDone = upNext ? 0 : doneFor(ex.id, total);
              const exFinished = total > 0 && exDone >= total;
              return (
                <Pressable
                  key={ex.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Log ${ex.name}, ${exDone} of ${plural(total, 'set')} done`}
                  disabled={workout.loading || upNext}
                  onPress={() => {
                    haptics.tap();
                    setLoggingId(ex.id);
                  }}
                  style={({ pressed }) => [
                    styles.exRow,
                    i < today.exercises.length - 1 && styles.divider,
                    pressed && { opacity: 0.6 },
                  ]}
                  testID={`today-ex-${i}`}>
                  <View style={[styles.exIcon, exFinished && { backgroundColor: colors.accent }]}>
                    <Ionicons
                      name={exFinished ? 'checkmark' : KIND_ICON[ex.kind]}
                      size={17}
                      color={exFinished ? colors.onAccent : colors.accent}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {ex.name}
                    </AppText>
                    <AppText variant="caption" tone="muted" numberOfLines={1}>
                      {exerciseSummary(ex, distanceUnit)}
                    </AppText>
                  </View>
                  {!upNext && (
                    <>
                      <AppText variant="caption" tone={exFinished ? 'accent' : 'secondary'}>
                        {ex.kind === 'cardio' ? (exFinished ? 'Done' : '') : `${exDone}/${total}`}
                      </AppText>
                      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                    </>
                  )}
                </Pressable>
              );
            })}
          </GlassCard>
          {done === 0 && !workout.loading && !upNext && (
            <AppText variant="caption" tone="muted" center>
              Tap an exercise to log your sets.
            </AppText>
          )}
          {/* Also after Reopen with every set done: the day isn't marked finished until this is tapped. */}
          {!upNext && done > 0 && (!complete || !workout.completedAt) && !workout.loading && (
            <Button
              title="Finish workout"
              icon="flag-outline"
              variant="glass"
              onPress={() => {
                haptics.tap();
                setFinishError(null);
                setConfirmFinish(true);
              }}
              testID="finish-workout"
            />
          )}
        </>
      )}

      {/* The challenge closest to done (the starter first), so there's always something unfinished. */}
      <SectionHeader
        title={focus?.info.code === 'starter_3' ? 'Starter challenge' : 'Next challenge'}
        action="See all"
        onAction={() => router.push('/challenges')}
      />
      {stats && focus ? (
        <ChallengeCard progress={focus} summary={stats} featured={focus.info.code === 'starter_3'} />
      ) : (
        <GlassCard>
          <ActivityIndicator color={colors.accent} />
        </GlassCard>
      )}

      {/* Quick stats */}
      <View style={styles.stats}>
        <GlassCard style={{ flex: 1 }} padding={space.lg}>
          <Ionicons name="flame" size={20} color={colors.warning} />
          <AppText variant="numberSm" style={{ marginTop: space.sm }} testID="streak">
            {stats ? stats.streak : '–'}
          </AppText>
          <AppText variant="caption" tone="muted">
            Day streak
          </AppText>
        </GlassCard>
        <GlassCard style={{ flex: 1 }} padding={space.lg}>
          <Ionicons name="calendar" size={20} color={colors.cyan} />
          <AppText variant="numberSm" style={{ marginTop: space.sm }}>
            {stats ? stats.thisWeek : '–'}/{trainingDays}
          </AppText>
          <AppText variant="caption" tone="muted">
            This week
          </AppText>
        </GlassCard>
      </View>

      {choosing && (
        <Sheet visible onClose={() => setChoosing(false)} title="Change workout" subtitle="Pick what you're training today">
          {plan.days.map((d, i) => {
            const on = d.weekday === plan.day.weekday;
            return (
              <Pressable
                key={d.weekday}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptics.tap();
                  plan.choose(d.weekday);
                  setChoosing(false);
                }}
                style={({ pressed }) => [styles.choice, on && styles.choiceOn, pressed && { opacity: 0.7 }]}
                testID={`choose-${i + 1}`}>
                <AppText variant="caption" tone="muted" style={{ width: 22 }}>
                  {i + 1}
                </AppText>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong">{d.body_parts.join(' + ')}</AppText>
                  <AppText variant="caption" tone="muted">
                    {plural(d.exercises.filter((e) => e.rotation !== 'B').length, 'exercise')}
                  </AppText>
                </View>
                {on && (
                  <AppText variant="caption" tone="accent">
                    Today
                  </AppText>
                )}
              </Pressable>
            );
          })}
          <AppText variant="caption" tone="muted">
            Your plan goes in this order. After today, the app suggests the workout that comes next.
          </AppText>
        </Sheet>
      )}

      {confirmFinish && (
        <Sheet
          visible
          onClose={() => setConfirmFinish(false)}
          title="Finish workout?"
          subtitle={`${done} of ${plural(plannedSets, 'set')} done`}
          footer={
            <View style={{ gap: space.sm }}>
              {finishError && (
                <AppText variant="caption" tone="danger" accessibilityRole="alert" center>
                  {finishError}
                </AppText>
              )}
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <Button title="Keep going" variant="glass" onPress={() => setConfirmFinish(false)} style={{ flex: 1 }} />
                <Button title="Finish" icon="flag" onPress={finishEarly} loading={finishing} style={{ flex: 1 }} testID="finish-confirm" />
              </View>
            </View>
          }>
          <AppText variant="body" tone="secondary">
            {done < plannedSets ? 'The sets you skipped stay empty. ' : ''}You can fix anything later from Progress → History, or
            tap Reopen to carry on today.
          </AppText>
        </Sheet>
      )}

      {celebrating && workout.completedAt && (
        <Celebration
          title={workoutName}
          sets={workout.sets}
          unit={unit}
          nextName={nextDay?.body_parts.join(' + ')}
          note={workout.note}
          onSaveNote={workout.saveNote}
          onClose={closeCelebration}
        />
      )}

      {/* A badge just won: shown once nothing else is open (e.g. after the log sheet or celebration). */}
      {pending.length > 0 && !logging && !celebrating && !viewing && !choosing && !confirmFinish && (
        <BadgeCelebration
          key={`${pending[0].code}|${pending[0].period}`}
          earned={pending[0]}
          times={stats?.challenges[pending[0].code].times ?? 1}
          more={pending.length - 1}
          onClose={() => acknowledge(pending[0])}
        />
      )}

      {viewing && (
        <WorkoutSheet
          key={viewing.id}
          workout={viewing}
          unit={unit}
          distanceUnit={distanceUnit}
          onClose={() => setViewing(null)}
          onChanged={() => {
            workout.refresh();
            plan.reload();
            return fetchWorkout(workout.date)
              .then((w) => setViewing(w && w.sets.length ? w : null))
              .catch(() => setViewing(null));
          }}
        />
      )}

      {logging && (
        <LogSetsSheet
          key={logging.id}
          exercise={logging}
          logs={workout.sets.filter((s) => s.plan_exercise_id === logging.id)}
          distanceUnit={distanceUnit}
          last={workout.lastSessions.get(bestKey(logging))}
          preview={(n, entry) => workout.preview(logging, n, entry)}
          onLog={(n, entry) => workout.logSet(logging, n, entry)}
          onUndo={workout.undoSet}
          onClose={() => setLoggingId(null)}
          onDayComplete={() => {
            setLoggingId(null);
            setCelebrating(true);
          }}
        />
      )}
    </Screen>
  );
}

const styles = themed(() => ({
  hero: { flexDirection: 'row', alignItems: 'center', gap: space.xl },
  stats: { flexDirection: 'row', gap: space.md },
  turn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.cyanSoft,
  },
  change: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: space.xs },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 56,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  choiceOn: { backgroundColor: colors.accentSoft },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  links: { flexDirection: 'row', gap: space.lg, marginTop: space.xs },
  nextHead: { gap: space.xs, marginTop: space.sm },
  exRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.divider },
  exIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
}));
