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

  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(t.value, [0, 1], [colors.toggleOff, colors.toggleOn]),
  }));
  const knob = useAnimatedStyle(() => ({
    transform: [{ translateX: t.value * (W - KNOB - 6) }],
    backgroundColor: interpolateColor(t.value, [0, 1], [colors.toggleKnob, colors.toggleKnobOn]),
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
