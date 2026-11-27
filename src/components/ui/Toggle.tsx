import { useEffect } from 'react';
import { Pressable } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import { colors, themed } from '@/theme';

const W = 50;
const H = 30;
const KNOB = 24;

/** Custom switch so it looks identical on iOS, Android and web. */
export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const t = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    t.set(withSpring(value ? 1 : 0, { damping: 18, stiffness: 260 }));
  }, [value, t]);

  // Copy the colours out first: a worklet that reads `colors.x` captures (and on phones FREEZES)
  // the shared `colors` object, after which the theme can never change again.
  const trackColors = [colors.toggleOff, colors.toggleOn];
  const knobColors = [colors.toggleKnob, colors.toggleKnobOn];
  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(t.value, [0, 1], trackColors),
  }));
  const knob = useAnimatedStyle(() => ({
    transform: [{ translateX: t.value * (W - KNOB - 6) }],
    backgroundColor: interpolateColor(t.value, [0, 1], knobColors),
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      hitSlop={8}
      onPress={() => {
        haptics.tap();
        onChange(!value);
      }}>
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.knob, knob]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = themed(() => ({
  track: { width: W, height: H, borderRadius: H / 2, padding: 3, justifyContent: 'center' },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2 },
}));
