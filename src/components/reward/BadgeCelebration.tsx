import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, AuroraBackground, Button } from '@/components/ui';
import { useRewards } from '@/hooks/useRewards';
import { CHALLENGES, type Earned } from '@/lib/challenges';
import { dayMonth } from '@/lib/history';
import { colors, gradients, radius, space, themed } from '@/theme';

import { Confetti } from './Celebration';
import { Sticker } from './Sticker';

const ordinal = (n: number) => (n === 2 ? 'twice' : `${n} times`);

/**
 * Full-screen reward for finishing a challenge: a gold badge, the gorilla, confetti,
 * its own fanfare and a long buzz.
 */
export function BadgeCelebration({
  earned,
  times,
  more,
  onClose,
}: {
  earned: Earned;
  /** Times this badge has been earned, counting this one. */
  times: number;
  /** Other badges waiting after this one. */
  more: number;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const info = CHALLENGES[earned.code];
  const tone = colors[info.tone];
  const { badge } = useRewards();
  useEffect(() => {
    badge();
  }, [badge]);

  // The badge spins in and lands, then a halo pulses behind it.
  const pop = useSharedValue(0);
  const pulse = useSharedValue(0);
  const fade = useSharedValue(0);
  useEffect(() => {
    pop.set(withTiming(1, { duration: 700, easing: Easing.out(Easing.back(1.8)) }));
    pulse.set(withDelay(700, withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.sin) }), -1, true)));
    fade.set(withDelay(350, withTiming(1, { duration: 450, easing: Easing.out(Easing.cubic) })));
  }, [pop, pulse, fade]);
  const badgeStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, pop.value * 1.6),
    transform: [{ scale: 0.3 + 0.7 * pop.value }, { rotateY: `${(1 - pop.value) * 360}deg` }],
  }));
  const haloStyle = useAnimatedStyle(() => ({
    opacity: 0.45 + 0.35 * pulse.value,
    transform: [{ scale: 0.92 + 0.14 * pulse.value }],
  }));
  const contentStyle = useAnimatedStyle(() => ({ opacity: fade.value, transform: [{ translateY: (1 - fade.value) * 16 }] }));

  const isStarter = earned.code === 'starter_3';
  const line = isStarter
    ? 'Your first badge! New challenges are now unlocked.'
    : times > 1
      ? `Earned ${ordinal(times)} now. Unstoppable!`
      : 'A brand-new badge for your trophy case.';

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root} testID="badge-celebration">
        <AuroraBackground />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdropDim }]} />
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom + space.xxl }]}
          showsVerticalScrollIndicator={false}>
          <View style={styles.hero} focusable accessibilityLabel={`Badge unlocked: ${info.title}`}>
            <Animated.View style={[styles.halo, { borderColor: tone }, haloStyle]} />
            <Animated.View style={badgeStyle}>
              <LinearGradient colors={gradients.gold} style={[styles.medal, { borderColor: tone }]}>
                <Ionicons name={info.icon} size={64} color={colors.onGold} />
              </LinearGradient>
            </Animated.View>
            <View style={styles.sticker}>
              <Sticker name={info.sticker} size={104} />
            </View>
          </View>

          <Animated.View style={[styles.content, contentStyle]}>
            <View style={{ alignItems: 'center', gap: space.xs }}>
              <AppText variant="label" style={{ color: colors.gold }}>
                Badge unlocked
              </AppText>
              <AppText variant="hero" center accessibilityRole="header">
                {info.title}
              </AppText>
              <AppText variant="body" tone="secondary" center>
                {info.body}
              </AppText>
            </View>
            <View style={styles.pill}>
              <Ionicons name="ribbon" size={16} color={colors.gold} />
              <AppText variant="bodyStrong" style={{ flexShrink: 1 }}>
                {line}
              </AppText>
            </View>
            <AppText variant="caption" tone="muted" center>
              Won on {dayMonth(earned.on)}
            </AppText>
            <Button
              title={more > 0 ? `Next badge (${more} more)` : 'Awesome!'}
              iconRight={more > 0 ? 'arrow-forward' : 'checkmark'}
              onPress={onClose}
              testID="badge-continue"
            />
          </Animated.View>
        </ScrollView>
        <Confetti />
      </View>
    </Modal>
  );
}

const styles = themed(() => ({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: space.xl },
  hero: { width: 260, height: 250, alignItems: 'center', justifyContent: 'center' },
  halo: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 105,
    borderWidth: 2,
    backgroundColor: colors.goldHalo,
  },
  medal: {
    width: 148,
    height: 148,
    borderRadius: 74,
    borderWidth: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sticker: { position: 'absolute', right: -6, bottom: -4 },
  content: { width: '100%', maxWidth: 460, gap: space.xl },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    backgroundColor: colors.goldSoft,
  },
}));
