import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/ui';
import { colors, gradients, radius, space, themed } from '@/theme';

import { Sticker, type StickerName } from './Sticker';

export type Burst = {
  id: number;
  text: string;
  sticker: StickerName;
  /** Big moments (first set, PR, workout complete) get a large sticker and stay up longer. */
  big?: boolean;
};

const HOLD = { small: 850, big: 1500 };
/** How long a burst stays on screen in total (ms). */
export const burstDuration = (b: Burst) => 300 + (b.big ? HOLD.big : HOLD.small) + 220;

/**
 * A gorilla sticker pops in over the top of the sheet with a short cheer each time a set
 * is logged, then slips away. The small pill sits over the title; the big one (first set,
 * PR, workout complete) briefly covers the top card too. It never blocks taps.
 * Passing `null` hides it straight away.
 */
export function GorillaPop({ burst }: { burst: Burst | null }) {
  const p = useSharedValue(0);
  const flex = useSharedValue(0);

  useEffect(() => {
    if (!burst) {
      p.set(withTiming(0, { duration: 120 }));
      return;
    }
    p.set(0);
    // Fixed-length timings (not a spring) so it lasts the same on every device.
    p.set(
      withSequence(
        withTiming(1, { duration: 300, easing: Easing.out(Easing.back(2)) }),
        withDelay(burst.big ? HOLD.big : HOLD.small, withTiming(0, { duration: 220, easing: Easing.in(Easing.quad) })),
      ),
    );
    flex.set(0);
    flex.set(
      withSequence(
        withTiming(1, { duration: 110 }),
        withTiming(-1, { duration: 130 }),
        withTiming(1, { duration: 130 }),
        withTiming(0, { duration: 110 }),
      ),
    );
  }, [burst, p, flex]);

  const pop = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, p.value) * 1.5),
    transform: [{ translateY: (1 - p.value) * -24 }, { scale: 0.8 + 0.2 * p.value }],
  }));
  const wiggle = useAnimatedStyle(() => ({ transform: [{ rotate: `${flex.value * 6}deg` }] }));

  if (!burst) return null;
  // A new PR gets the gold treatment, so it never looks like an ordinary set.
  const gold = burst.sticker === 'pr';

  return (
    <View pointerEvents="none" style={styles.layer}>
      {burst.big ? (
        <Animated.View style={[styles.big, pop]} accessibilityLiveRegion="polite">
          {gold && <View style={styles.halo} />}
          <Animated.View style={wiggle}>
            <Sticker name={burst.sticker} size={150} />
          </Animated.View>
          <View style={[styles.caption, gold && styles.gold]}>
            {gold && (
              <AppText variant="label" style={[styles.text, styles.onGold, { textAlign: 'center' }]}>
                New PR
              </AppText>
            )}
            <AppText variant="bodyStrong" style={[styles.text, gold && styles.onGold]} numberOfLines={2} center>
              {burst.text}
            </AppText>
          </View>
        </Animated.View>
      ) : (
        <Animated.View style={[styles.pill, pop]} accessibilityLiveRegion="polite">
          <Animated.View style={wiggle}>
            <Sticker name={burst.sticker} size={62} />
          </Animated.View>
          <AppText variant="bodyStrong" style={styles.text} numberOfLines={2}>
            {burst.text}
          </AppText>
        </Animated.View>
      )}
    </View>
  );
}

const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.35,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 },
  elevation: 8,
} as const;

const styles = themed(() => ({
  layer: { position: 'absolute', top: 14, left: 0, right: 0, alignItems: 'center', paddingHorizontal: space.lg },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    maxWidth: 360,
    paddingLeft: space.xs,
    paddingRight: space.lg,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    ...shadow,
  },
  big: { alignItems: 'center', maxWidth: 360 },
  caption: {
    marginTop: -space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    ...shadow,
  },
  text: { color: colors.onAccent, flexShrink: 1 },
  onGold: { color: colors.onGold },
  gold: { backgroundColor: gradients.gold[0], borderWidth: 2, borderColor: colors.goldPale },
  halo: {
    position: 'absolute',
    top: -6,
    width: 162,
    height: 162,
    borderRadius: 81,
    backgroundColor: colors.goldHalo,
    borderWidth: 2,
    borderColor: colors.goldHaloBorder,
  },
}));
