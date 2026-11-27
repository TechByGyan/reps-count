import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { colors, theme } from '@/theme';

/**
 * The deep, softly glowing backdrop behind every screen.
 * Coloured light behind the glass is what makes the frosted cards read as "glass".
 */
export function AuroraBackground({ dim = false }: { dim?: boolean }) {
  // Each screen has its own copy, so gradient ids must be unique (web shares one id namespace).
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const id = (name: string) => `${name}-${uid}`;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id('violet')} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={theme.aurora.a} stopOpacity={theme.aurora.aOpacity} />
            <Stop offset="1" stopColor={theme.aurora.a} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={id('cyan')} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={theme.aurora.b} stopOpacity={theme.aurora.bOpacity} />
            <Stop offset="1" stopColor={theme.aurora.b} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={id('lime')} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={theme.aurora.c} stopOpacity={theme.aurora.cOpacity} />
            <Stop offset="1" stopColor={theme.aurora.c} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx="8" cy="4" rx="70" ry="38" fill={`url(#${id('violet')})`} />
        <Ellipse cx="102" cy="42" rx="55" ry="30" fill={`url(#${id('cyan')})`} />
        <Ellipse cx="20" cy="100" rx="65" ry="30" fill={`url(#${id('lime')})`} />
      </Svg>
      {dim && <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} />}
    </View>
  );
}
