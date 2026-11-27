import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ExerciseChart, TrendChart, describeBest, metric, metricLabel } from '@/components/progress/ExerciseChart';
import { PickerButton, ProgressPicker, type ProgressPick } from '@/components/progress/ProgressPicker';
import { WeeklyChart } from '@/components/progress/WeeklyChart';
import { WorkoutSheet, groupByExercise } from '@/components/progress/WorkoutSheet';
import { AppText, Button, EmptyState, GlassCard, Screen, SectionHeader, SegmentedControl } from '@/components/ui';
import {
  bodyPartGroups,
  exerciseSeries,
  fetchHistory,
  shortDay,
  trained,
  dayMonth,
  weeklyTotals,
  type BodyPartGroup,
  type WeekTotals,
  type ExerciseSeries,
} from '@/lib/history';
import { haptics } from '@/lib/haptics';
import { fromKg, trimNumber, type WeightUnit } from '@/lib/units';
import type { Workout } from '@/lib/workout';
import { useAuth } from '@/providers/AuthProvider';
import { colors, radius, space, themed } from '@/theme';

type Tab = 'charts' | 'history';


const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export default function ProgressScreen() {
  const { profile } = useAuth();
  const unit = profile?.weight_unit ?? 'kg';
  const [tab, setTab] = useState<Tab>('charts');
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [error, setError] = useState(false);
  const [pick, setPick] = useState<ProgressPick | null>(null);
  const [picking, setPicking] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setWorkouts((await fetchHistory()).filter(trained));
      setError(false);
    } catch (e) {
      console.warn('[progress] loading history failed', e);
      setError(true);
    }
  }, []);

  // Reload every time the tab comes into view, so today's sets show up.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const weeks = useMemo(() => weeklyTotals(workouts ?? []), [workouts]);
  const [weekMetric, setWeekMetric] = useState<WeekMetric>('volume');
  const series = useMemo(() => exerciseSeries(workouts ?? []), [workouts]);
  const groups = useMemo(() => bodyPartGroups(workouts ?? [], series), [workouts, series]);
  // Default: the Legs overview if there is one, else the first body part.
  const group = groups.find((g) => g.part === pick?.part) ?? groups.find((g) => g.part === 'Legs') ?? groups[0];
  const current = pick?.key ? group?.exercises.find((s) => s.key === pick.key) : undefined;
  const totals = useMemo(() => {
    const all = workouts ?? [];
    return {
      workouts: all.length,
      sets: all.reduce((n, w) => n + w.sets.length, 0),
      prs: all.reduce((n, w) => n + w.sets.filter((s) => s.is_pr).length, 0),
    };
  }, [workouts]);
  const open = workouts?.find((w) => w.id === openId);

  const body = () => {
    if (error && !workouts)
      return (
        <GlassCard>
          <AppText variant="caption" tone="danger">
            Couldn&apos;t load your workouts. Check your connection.
          </AppText>
          <Button title="Try again" variant="glass" size="md" onPress={load} style={{ marginTop: space.md }} />
        </GlassCard>
      );
    if (!workouts)
      return (
        <View style={{ paddingVertical: space.huge }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      );
    if (!workouts.length)
      return (
        <GlassCard>
          <EmptyState
            icon="time-outline"
            title="No workouts yet"
            body="Every workout you log and every note you write will be saved here, with charts of your progress."
          />
        </GlassCard>
      );

    if (tab === 'history')
      return (
        <View style={{ gap: space.md }}>
          {workouts.map((w) => {
            const exercises = groupByExercise(w.sets).length;
            const prs = w.sets.filter((s) => s.is_pr).length;
            return (
              <Pressable
                key={w.id}
                accessibilityRole="button"
                accessibilityLabel={`${shortDay(w.workout_date)}, ${w.body_parts.join(' and ')}`}
                onPress={() => {
                  haptics.tap();
                  setOpenId(w.id);
                }}
                style={({ pressed }) => pressed && { opacity: 0.7 }}
                testID={`history-${w.workout_date}`}>
                <GlassCard padding={space.lg}>
                  <View style={styles.histTop}>
                    <View style={{ flex: 1 }}>
                      <AppText variant="label" tone="accent">
                        {shortDay(w.workout_date)}
                      </AppText>
                      <AppText variant="headline" style={{ marginTop: 2 }}>
                        {w.body_parts.join(' + ') || 'Workout'}
                      </AppText>
                      <AppText variant="caption" tone="muted">
                        {exercises} exercise{exercises === 1 ? '' : 's'} · {w.sets.length} set{w.sets.length === 1 ? '' : 's'}
                      </AppText>
                    </View>
                    {prs > 0 && (
                      <View style={styles.prBadge}>
                        <Ionicons name="trophy" size={13} color={colors.gold} />
                        <AppText variant="caption" tone="primary">
                          {prs} PR{prs === 1 ? '' : 's'}
                        </AppText>
                      </View>
                    )}
                    <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                  </View>
                  {!!w.note && (
                    <View style={styles.histNote}>
                      <Ionicons name="document-text-outline" size={14} color={colors.warning} />
                      <AppText variant="caption" tone="secondary" numberOfLines={2} style={{ flex: 1 }}>
                        {w.note}
                      </AppText>
                    </View>
                  )}
                </GlassCard>
              </Pressable>
            );
          })}
        </View>
      );

    return (
      <>
        <View style={styles.stats}>
          {[
            { label: 'Workouts', value: totals.workouts, icon: 'calendar' as const, color: colors.cyan },
            { label: 'Sets logged', value: totals.sets, icon: 'barbell' as const, color: colors.accent },
            { label: 'Personal records', value: totals.prs, icon: 'trophy' as const, color: colors.gold },
          ].map((s) => (
            <GlassCard key={s.label} style={{ flex: 1 }} padding={space.md}>
              <Ionicons name={s.icon} size={18} color={s.color} />
              <AppText variant="numberSm" style={{ marginTop: space.xs }}>
                {s.value.toLocaleString()}
              </AppText>
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {s.label}
              </AppText>
            </GlassCard>
          ))}
        </View>

        <SectionHeader title="Weekly progress" />
        <GlassCard>
          <AppText variant="headline">{WEEK_METRICS[weekMetric].title(unit)}</AppText>
          <AppText variant="caption" tone="muted">
            Whole workout, every exercise · last 8 weeks · tap a week
          </AppText>
          <View style={{ marginTop: space.md }}>
            <SegmentedControl
              value={weekMetric}
              onChange={setWeekMetric}
              options={[
                { value: 'volume', label: 'Weight lifted' },
                { value: 'sets', label: 'Sets' },
                { value: 'prs', label: 'PRs' },
              ]}
            />
          </View>
          <WeeklyChart
            id={`week-${weekMetric}`}
            weeks={weeks.map((w) => ({ start: w.start, value: WEEK_METRICS[weekMetric].value(w, unit) }))}
            readout={(i) => <WeekReadout weeks={weeks} i={i} metric={weekMetric} unit={unit} />}
          />
        </GlassCard>

        <SectionHeader title="Exercise progress" />
        {group && (
          <PickerButton
            label={current ? `${group.part} › ${current.name}` : `${group.part} · overall`}
            sub={current ? 'One exercise · tap to change' : `${plural(group.exercises.length, 'exercise')} · tap to change`}
            onPress={() => setPicking(true)}
          />
        )}
        {group && !current && (
          <>
            <GlassCard>
              <AppText variant="headline">All {group.part}</AppText>
              <AppText variant="caption" tone="muted">
                {group.weighted ? `Total weight lifted per session (${unit})` : 'Total reps per session'} ·{' '}
                {plural(group.sessions.length, 'session')} · tap a point
              </AppText>
              <OverallSummary group={group} unit={unit} />
              <TrendChart
                id={`part:${group.part}`}
                title={`All ${group.part}`}
                points={group.sessions.map((s) => ({
                  date: s.date,
                  value: group.weighted ? fromKg(s.volume, unit) : s.reps,
                  readout: group.weighted
                    ? `${Math.round(fromKg(s.volume, unit)).toLocaleString()} ${unit} lifted · ${s.sets} set${s.sets === 1 ? '' : 's'}`
                    : `${s.reps} rep${s.reps === 1 ? '' : 's'} · ${s.sets} set${s.sets === 1 ? '' : 's'}`,
                }))}
              />
            </GlassCard>
            <SectionHeader title={`${group.part} exercises`} />
            <GlassCard padding={space.lg} style={{ paddingVertical: 0 }}>
              {group.exercises.map((ex, i) => (
                <ExerciseRow
                  key={ex.key}
                  ex={ex}
                  unit={unit}
                  last={i === group.exercises.length - 1}
                  onPress={() => {
                    haptics.tap();
                    setPick({ part: group.part, key: ex.key });
                  }}
                />
              ))}
            </GlassCard>
          </>
        )}
        {group && current && (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => setPick({ part: group.part, key: null })}
              hitSlop={8}
              style={styles.back}
              testID="progress-back">
              <Ionicons name="chevron-back" size={16} color={colors.accent} />
              <AppText variant="caption" tone="accent">
                All {group.part}
              </AppText>
            </Pressable>
            <GlassCard>
              <AppText variant="headline">{current.name}</AppText>
              <AppText variant="caption" tone="muted">
                {metricLabel(current.kind, unit)} · {plural(current.sessions.length, 'session')} · tap a point
              </AppText>
              <ExerciseSummary ex={current} unit={unit} />
              <ExerciseChart series={current} unit={unit} />
            </GlassCard>
          </>
        )}

        <SectionHeader title="Consistency" />
        <GlassCard>
          <AppText variant="headline">Workouts per week</AppText>
          <AppText variant="caption" tone="muted">
            Last 8 weeks · tap a week
          </AppText>
          <WeeklyChart
            id="consistency"
            weeks={weeks.map((w) => ({ start: w.start, value: w.workouts }))}
            readout={(i) => (
              <>
                Week of {dayMonth(weeks[i].start)}:{' '}
                <AppText variant="bodyStrong">
                  {weeks[i].workouts} workout{weeks[i].workouts === 1 ? '' : 's'}
                </AppText>
              </>
            )}
          />
        </GlassCard>
      </>
    );
  };

  return (
    <Screen eyebrow="Your journey" title="Progress">
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { value: 'charts', label: 'Charts' },
          { value: 'history', label: `History${workouts?.length ? ` (${workouts.length})` : ''}` },
        ]}
      />
      {body()}
      {open && (
        <WorkoutSheet
          key={open.id}
          workout={open}
          unit={unit}
          distanceUnit={profile?.distance_unit ?? 'km'}
          onClose={() => setOpenId(null)}
          onChanged={load}
        />
      )}
      {picking && group && (
        <ProgressPicker
          groups={groups}
          value={{ part: group.part, key: current?.key ?? null }}
          onChange={setPick}
          onClose={() => setPicking(false)}
        />
      )}
    </Screen>
  );
}

type WeekMetric = 'volume' | 'sets' | 'prs';

const WEEK_METRICS: Record<
  WeekMetric,
  { title: (unit: WeightUnit) => string; value: (w: WeekTotals, unit: WeightUnit) => number; words: (v: number, unit: WeightUnit) => string }
> = {
  volume: {
    title: (unit) => `Total weight lifted per week (${unit})`,
    value: (w, unit) => fromKg(w.volume, unit),
    words: (v, unit) => `${Math.round(v).toLocaleString()} ${unit} lifted`,
  },
  sets: {
    title: () => 'Sets per week',
    value: (w) => w.sets,
    words: (v) => `${v} set${v === 1 ? '' : 's'}`,
  },
  prs: {
    title: () => 'Personal records per week',
    value: (w) => w.prs,
    words: (v) => `${v} PR${v === 1 ? '' : 's'}`,
  },
};

/** "Week of 16 Nov: 38,240 lbs lifted · 5 workouts  ↑ 12% vs week before" */
function WeekReadout({ weeks, i, metric, unit }: { weeks: WeekTotals[]; i: number; metric: WeekMetric; unit: WeightUnit }) {
  const m = WEEK_METRICS[metric];
  const v = m.value(weeks[i], unit);
  // The current week isn't over yet, so comparing it with a full week would always look like a drop.
  const inProgress = i === weeks.length - 1;
  const prev = i > 0 && !inProgress ? m.value(weeks[i - 1], unit) : null;
  const pct = prev ? Math.round(((v - prev) / prev) * 100) : null;
  return (
    <>
      {inProgress ? 'This week so far' : `Week of ${dayMonth(weeks[i].start)}`}:{' '}
      <AppText variant="bodyStrong">{m.words(v, unit)}</AppText>
      {` · ${weeks[i].workouts} workout${weeks[i].workouts === 1 ? '' : 's'}`}
      {pct != null && (
        <AppText variant="caption" style={{ color: pct > 0 ? colors.success : pct < 0 ? colors.danger : colors.textMuted }}>
          {`  ${pct > 0 ? '▲' : pct < 0 ? '▼' : '='} ${Math.abs(pct)}% vs week before`}
        </AppText>
      )}
      {prev === 0 && v > 0 && (
        <AppText variant="caption" tone="muted">
          {'  (nothing the week before)'}
        </AppText>
      )}
    </>
  );
}

/** "+12.5 lbs" with an up/down arrow. */
function Change({ value, suffix }: { value: number; suffix: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons
        name={value > 0 ? 'arrow-up' : value < 0 ? 'arrow-down' : 'remove'}
        size={14}
        color={value > 0 ? colors.success : value < 0 ? colors.danger : colors.textMuted}
      />
      <AppText variant="bodyStrong">
        {value > 0 ? '+' : ''}
        {Math.abs(value) >= 1000 ? Math.round(value).toLocaleString() : trimNumber(value)}
        {suffix}
      </AppText>
    </View>
  );
}

const suffixFor = (kind: ExerciseSeries['kind'], unit: WeightUnit) =>
  kind === 'weight_reps' ? ` ${unit}` : kind === 'bodyweight' ? ' reps' : 's';

function exerciseStats(ex: ExerciseSeries, unit: WeightUnit) {
  const vals = ex.sessions.map((s) => metric(ex.kind, s, unit));
  // Heaviest wins; at the same weight, more reps wins.
  const best = ex.sessions.reduce((b, s) => {
    const d = metric(ex.kind, s, unit) - metric(ex.kind, b, unit);
    return d > 0 || (d === 0 && (s.reps ?? 0) > (b.reps ?? 0)) ? s : b;
  });
  return { best, change: vals[vals.length - 1] - vals[0] };
}

function ExerciseSummary({ ex, unit }: { ex: ExerciseSeries; unit: WeightUnit }) {
  const { best, change } = exerciseStats(ex, unit);
  return (
    <View style={styles.summary}>
      <View style={{ flex: 1 }}>
        <AppText variant="caption" tone="muted">
          Best
        </AppText>
        <AppText variant="bodyStrong">{describeBest(ex.kind, best, unit)}</AppText>
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="caption" tone="muted">
          Since first session
        </AppText>
        <Change value={change} suffix={suffixFor(ex.kind, unit)} />
      </View>
    </View>
  );
}

function OverallSummary({ group, unit }: { group: BodyPartGroup; unit: WeightUnit }) {
  const v = group.sessions.map((s) => (group.weighted ? fromKg(s.volume, unit) : s.reps));
  const bestI = v.indexOf(Math.max(...v));
  const suffix = group.weighted ? ` ${unit}` : ' reps';
  return (
    <View style={styles.summary}>
      <View style={{ flex: 1 }}>
        <AppText variant="caption" tone="muted">
          Best session
        </AppText>
        <AppText variant="bodyStrong">
          {Math.round(v[bestI]).toLocaleString()}
          {suffix}
        </AppText>
        <AppText variant="caption" tone="muted">
          {shortDay(group.sessions[bestI].date)}
        </AppText>
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="caption" tone="muted">
          Since first session
        </AppText>
        <Change value={v[v.length - 1] - v[0]} suffix={suffix} />
      </View>
    </View>
  );
}

/** One exercise in a body part's list: best set and change, tap for its chart. */
function ExerciseRow({
  ex,
  unit,
  last,
  onPress,
}: {
  ex: ExerciseSeries;
  unit: WeightUnit;
  last: boolean;
  onPress: () => void;
}) {
  const { best, change } = exerciseStats(ex, unit);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${ex.name} progress`}
      onPress={onPress}
      style={({ pressed }) => [styles.exRow, !last && styles.divider, pressed && { opacity: 0.6 }]}
      testID={`part-ex-${ex.name}`}>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {ex.name}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          Best {describeBest(ex.kind, best, unit)} · {plural(ex.sessions.length, 'session')}
        </AppText>
      </View>
      <Change value={change} suffix={suffixFor(ex.kind, unit)} />
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = themed(() => ({
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  exRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.divider },
  stats: { flexDirection: 'row', gap: space.sm },
  summary: { flexDirection: 'row', gap: space.md, marginTop: space.lg, marginBottom: space.md },
  histTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  prBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.goldSoft,
  },
  histNote: {
    flexDirection: 'row',
    gap: space.xs,
    marginTop: space.sm,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    borderTopColor: colors.divider,
  },
}));
