import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, AuroraBackground, Button } from '@/components/ui';
import { useRewards } from '@/hooks/useRewards';
import { fromKg, trimNumber, type WeightUnit } from '@/lib/units';
import type { SetLog } from '@/lib/workout';
import { colors, fonts, radius, space, themed } from '@/theme';

import { Sticker } from './Sticker';

const MAX_NOTE = 2000;
/** Read at render time, so the confetti matches the theme. */
const confettiColors = () => [colors.accent, colors.cyan, colors.violet, colors.pink, colors.gold, colors.warning];

/** Same "random" confetti every time (no Math.random during render). */
const seeded = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const PIECES = Array.from({ length: 34 }, (_, i) => ({
  x: seeded(i, 1),
  delay: seeded(i, 2) * 900,
  fall: 2300 + seeded(i, 3) * 1600,
  sway: 12 + seeded(i, 4) * 26,
  spin: (seeded(i, 5) > 0.5 ? 1 : -1) * (360 + seeded(i, 6) * 540),
  w: 6 + seeded(i, 7) * 6,
  h: 10 + seeded(i, 8) * 8,
  round: seeded(i, 9) > 0.7,
  colorIndex: i % 6,
}));

export function Confetti() {
  const { width, height } = useWindowDimensions();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {PIECES.map((p, i) => (
        <Piece key={i} piece={p} width={width} height={height} />
      ))}
    </View>
  );
}

function Piece({ piece: p, width, height }: { piece: (typeof PIECES)[number]; width: number; height: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    // Two showers: the first right away, the second a little lighter, then it stops.
    t.set(
      withDelay(
        p.delay,
        withSequence(
          withTiming(1, { duration: p.fall, easing: Easing.in(Easing.quad) }),
          withTiming(0, { duration: 0 }),
          withTiming(1, { duration: p.fall * 1.1, easing: Easing.in(Easing.quad) }),
        ),
      ),
    );
  }, [t, p]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value > 0 && t.value < 0.97 ? 1 : 0,
    transform: [
      { translateX: p.x * width + Math.sin(t.value * Math.PI * 3) * p.sway },
      { translateY: -30 + t.value * (height + 60) },
      { rotate: `${t.value * p.spin}deg` },
    ],
  }));
  return (
    <Animated.View
      style={[
        { position: 'absolute', left: 0, top: 0, width: p.w, height: p.round ? p.w : p.h, borderRadius: p.round ? p.w : 2, backgroundColor: confettiColors()[p.colorIndex] },
        style,
      ]}
    />
  );
}

/** Totals for the celebration: sets, weight lifted, PRs and how long it took. */
export function summarise(sets: SetLog[]) {
  let volume = 0;
  for (const s of sets) if (s.kind === 'weight_reps') volume += (s.weight_kg ?? 0) * (s.reps ?? 0);
  const times = sets.map((s) => new Date(s.logged_at).getTime()).sort((a, b) => a - b);
  const minutes = times.length > 1 ? Math.round((times[times.length - 1] - times[0]) / 60000) : 0;
  // Each PR beats the one before it, so the latest PR per exercise is today's record.
  const byExercise = new Map<string, SetLog>();
  for (const s of [...sets].sort((a, b) => a.logged_at.localeCompare(b.logged_at))) {
    if (s.is_pr) byExercise.set(`${s.kind}:${s.exercise_name}`, s);
  }
  return { sets: sets.length, volume, prs: [...byExercise.values()], prCount: sets.filter((s) => s.is_pr).length, minutes };
}

function prText(s: SetLog, unit: WeightUnit) {
  if (s.kind === 'weight_reps' && s.weight_kg != null) return `${trimNumber(fromKg(s.weight_kg, unit))} ${unit} × ${s.reps}`;
  if (s.kind === 'time') return `${s.seconds} sec`;
  return `${s.reps} reps`;
}

/**
 * The big reward for finishing the day: confetti, the gorilla, today's totals and PRs,
 * and an optional note for next time. "Continue" saves the note (if any) and closes.
 */
export function Celebration({
  title,
  sets,
  unit,
  nextName,
  note: savedNote,
  onSaveNote,
  onClose,
}: {
  /** e.g. "Back + Biceps". */
  title: string;
  sets: SetLog[];
  unit: WeightUnit;
  /** The next workout in the plan, shown on the button. */
  nextName?: string;
  note: string;
  onSaveNote: (text: string) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const rewards = useRewards();
  const [note, setNote] = useState(savedNote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const sum = summarise(sets);

  const { celebrate } = rewards;
  useEffect(() => {
    celebrate();
  }, [celebrate]);

  // The gorilla bounces in, then keeps gently bobbing; a glow pulses behind it.
  const pop = useSharedValue(0);
  const bob = useSharedValue(0);
  useEffect(() => {
    pop.set(withTiming(1, { duration: 520, easing: Easing.out(Easing.back(2.2)) }));
    bob.set(withDelay(600, withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.sin) }), -1, true)));
  }, [pop, bob]);
  const stickerStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, pop.value * 2),
    transform: [{ scale: 0.4 + 0.6 * pop.value }, { translateY: -6 * bob.value }, { rotate: `${(1 - pop.value) * -12}deg` }],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.55 + 0.25 * bob.value,
    transform: [{ scale: 0.9 + 0.12 * bob.value }],
  }));
  const fadeUp = useSharedValue(0);
  useEffect(() => {
    fadeUp.set(withDelay(250, withTiming(1, { duration: 450, easing: Easing.out(Easing.cubic) })));
  }, [fadeUp]);
  const contentStyle = useAnimatedStyle(() => ({ opacity: fadeUp.value, transform: [{ translateY: (1 - fadeUp.value) * 18 }] }));

  const dirty = note.trim() !== savedNote.trim();
  const finish = async () => {
    if (dirty) {
      setBusy(true);
      setError(null);
      const res = await onSaveNote(note);
      setBusy(false);
      if (!res.ok) return setError(res.error ?? "Couldn't save the note.");
    }
    onClose();
  };

  const volume = trimNumber(fromKg(sum.volume, unit), 0);
  const tiles = [
    { icon: 'checkmark-done' as const, color: colors.accent, value: String(sum.sets), label: sum.sets === 1 ? 'Set' : 'Sets' },
    ...(sum.volume > 0
      ? [{ icon: 'barbell' as const, color: colors.cyan, value: Number(volume).toLocaleString('en-US'), label: `${unit} lifted` }]
      : []),
    { icon: 'trophy' as const, color: colors.gold, value: String(sum.prCount), label: sum.prCount === 1 ? 'New PR' : 'New PRs' },
    ...(sum.minutes > 0 ? [{ icon: 'time' as const, color: colors.violet, value: String(sum.minutes), label: 'Minutes' }] : []),
  ];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={finish} statusBarTranslucent>
      <View style={styles.root} testID="celebration">
        <AuroraBackground />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdropDim }]} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView
            contentContainerStyle={[styles.scroll, { paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom + space.xxl }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {/* Focusable first, so on web the modal's focus lands here and not in the note box. */}
            <View style={styles.hero} focusable accessibilityLabel={`${title} workout complete`}>
              <Animated.View style={[styles.glow, glowStyle]} />
              <Animated.View style={stickerStyle}>
                <Sticker name="complete" size={190} label="Workout complete" />
              </Animated.View>
            </View>

            <Animated.View style={[styles.content, contentStyle]}>
              <View style={{ alignItems: 'center', gap: space.xs }}>
                <AppText variant="label" tone="accent">
                  Workout complete
                </AppText>
                <AppText variant="hero" center accessibilityRole="header">
                  {title}
                </AppText>
                <AppText variant="body" tone="secondary" center>
                  {sum.prCount ? 'Stronger than last time. Beast mode!' : 'Every rep counts. Great work today!'}
                </AppText>
              </View>

              <View style={styles.tiles}>
                {tiles.map((t) => (
                  <View key={t.label} style={styles.tile}>
                    <Ionicons name={t.icon} size={18} color={t.color} />
                    <AppText variant="numberSm" numberOfLines={1} adjustsFontSizeToFit>
                      {t.value}
                    </AppText>
                    <AppText variant="caption" tone="muted" numberOfLines={1}>
                      {t.label}
                    </AppText>
                  </View>
                ))}
              </View>

              {sum.prs.length > 0 && (
                <View style={styles.prBox} testID="celebration-prs">
                  {sum.prs.slice(0, 5).map((s) => (
                    <View key={s.id} style={styles.prRow}>
                      <Ionicons name="trophy" size={15} color={colors.gold} />
                      <AppText variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
                        {s.exercise_name}
                      </AppText>
                      <AppText variant="bodyStrong" style={{ color: colors.gold }}>
                        {prText(s, unit)}
                      </AppText>
                    </View>
                  ))}
                  {sum.prs.length > 5 && (
                    <AppText variant="caption" tone="muted">
                      + {sum.prs.length - 5} more
                    </AppText>
                  )}
                </View>
              )}

              <View style={{ gap: space.xs }}>
                <AppText variant="label" tone="muted">
                  Note for next time · optional
                </AppText>
                <TextInput
                  value={note}
                  onChangeText={(t) => {
                    setNote(t);
                    setError(null);
                  }}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  placeholder="Add your note"
                  placeholderTextColor={colors.textMuted}
                  selectionColor={colors.accent}
                  multiline
                  maxLength={MAX_NOTE}
                  accessibilityLabel="Note for next time"
                  style={[styles.input, focused && { borderColor: colors.accentFocus }]}
                  testID="celebration-note"
                />
                <AppText variant="caption" tone="muted">
                  You&apos;ll see it before your next {title} workout.
                </AppText>
              </View>

              {error && (
                <AppText variant="caption" tone="danger" accessibilityRole="alert" center>
                  {error}
                </AppText>
              )}
              <Button
                title={dirty ? 'Save note & continue' : 'Continue'}
                iconRight="arrow-forward"
                onPress={finish}
                loading={busy}
                testID="celebration-continue"
              />
              {nextName && (
                <AppText variant="caption" tone="muted" center>
                  Up next: {nextName}
                </AppText>
              )}
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
        <Confetti />
      </View>
    </Modal>
  );
}

const styles = themed(() => ({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: space.xl },
  hero: { width: 240, height: 210, alignItems: 'center', justifyContent: 'center' },
  glow: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  content: { width: '100%', maxWidth: 460, gap: space.xl },
  tiles: { flexDirection: 'row', gap: space.sm },
  tile: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 2,
    paddingVertical: space.md,
    paddingHorizontal: space.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.glassStroke,
    backgroundColor: colors.glassFill,
  },
  prBox: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    backgroundColor: colors.goldSoft,
  },
  prRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  input: {
    minHeight: 84,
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
}));
