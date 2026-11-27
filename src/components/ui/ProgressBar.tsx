import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { colors, gradients, radius, themed } from '@/theme';

export function ProgressBar({
  progress,
  height = 10,
  colorsOverride,
}: {
  progress: number;
  height?: number;
  colorsOverride?: readonly [string, string];
}) {
  const value = useSharedValue(0);

  useEffect(() => {
    value.set(withTiming(Math.max(0, Math.min(1, progress)), {
      duration: 800,
      easing: Easing.out(Easing.cubic),
    }));
  }, [progress, value]);

  const fill = useAnimatedStyle(() => ({ width: `${value.value * 100}%` }));

  return (
    <View
      style={[styles.track, { height, borderRadius: radius.pill }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
      <Animated.View style={[styles.fill, { borderRadius: radius.pill }, fill]}>
        <LinearGradient
          colors={colorsOverride ?? gradients.ring}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

const styles = themed(() => ({
  track: { width: '100%', backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: '100%', overflow: 'hidden' },
}));
