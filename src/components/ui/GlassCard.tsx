import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius as radii, space, theme, themed } from '@/theme';

const liquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();

export type GlassCardProps = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Inner padding. Defaults to 20. */
  padding?: number;
  radius?: number;
  /** A slightly brighter fill, for elements that sit on top of other glass. */
  strong?: boolean;
  /** Optional coloured tint glow along the top edge. */
  glow?: string;
};

/**
 * Frosted-glass surface.
 * - iOS 26+: Apple's native Liquid Glass.
 * - iOS (older) & web: real background blur.
 * - Android: translucent fill (real blur is slow on many Android phones).
 */
export function GlassCard({ children, style, padding = space.xl, radius = radii.lg, strong, glow }: GlassCardProps) {
  const shape = { borderRadius: radius };

  if (liquidGlass) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme={theme.dark ? 'dark' : 'light'} style={[shape, { padding }, style]}>
        {children}
      </GlassView>
    );
  }

  return (
    <View style={[styles.shell, shape, style]}>
      {Platform.OS === 'android' ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.glassAndroid }]} />
      ) : (
        <BlurView intensity={40} tint={theme.blur} style={StyleSheet.absoluteFill} />
      )}
      <View
        style={[StyleSheet.absoluteFill, { backgroundColor: strong ? colors.glassFillStrong : colors.glassFill }]}
      />
      {/* Light catching the top edge of the glass */}
      <LinearGradient
        colors={[glow ?? colors.glassHighlight, 'transparent']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 0.6 }}
        style={[StyleSheet.absoluteFill, { opacity: glow ? 0.35 : 0.5 }]}
        pointerEvents="none"
      />
      <View style={{ padding }}>{children}</View>
    </View>
  );
}

const styles = themed(() => ({
  shell: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.glassStroke,
  },
}));
