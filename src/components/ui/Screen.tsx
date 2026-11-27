import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MAX_WIDTH, space, TAB_BAR_SPACE, themed } from '@/theme';

import { AppText } from './AppText';
import { AuroraBackground } from './AuroraBackground';

/**
 * Standard page wrapper: glowing background, safe-area padding,
 * big title header and a scrollable, width-limited content column.
 */
export function Screen({
  title,
  eyebrow,
  right,
  left,
  children,
  withTabBar = true,
}: {
  title?: string;
  /** Small uppercase text above the title (e.g. the date). */
  eyebrow?: string;
  right?: ReactNode;
  left?: ReactNode;
  children: ReactNode;
  withTabBar?: boolean;
}) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.root}>
      <AuroraBackground />
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + space.xxxl,
          paddingBottom: (withTabBar ? TAB_BAR_SPACE : space.xxxl) + insets.bottom,
          paddingHorizontal: space.xl,
          alignItems: 'center',
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <View style={styles.column}>
          {(title || left || right) && (
            <View style={styles.header}>
              {left}
              <View style={{ flex: 1 }}>
                {eyebrow && (
                  <AppText variant="label" tone="accent">
                    {eyebrow}
                  </AppText>
                )}
                {title && (
                  <AppText variant="hero" accessibilityRole="header">
                    {title}
                  </AppText>
                )}
              </View>
              {right}
            </View>
          )}
          {children}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = themed(() => ({
  root: { flex: 1 },
  column: { width: '100%', maxWidth: MAX_WIDTH, gap: space.lg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.sm,
  },
}));
