import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import type { TabListProps, TabTriggerSlotProps } from 'expo-router/ui';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, type IconName } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import { colors, MAX_WIDTH, radius, space, theme, themed } from '@/theme';

export const TABS: { name: string; href: '/' | '/progress' | '/challenges' | '/settings'; label: string; icon: IconName; iconActive: IconName }[] = [
  { name: 'index', href: '/', label: 'Today', icon: 'flash-outline', iconActive: 'flash' },
  { name: 'progress', href: '/progress', label: 'Progress', icon: 'stats-chart-outline', iconActive: 'stats-chart' },
  { name: 'challenges', href: '/challenges', label: 'Challenges', icon: 'trophy-outline', iconActive: 'trophy' },
  { name: 'settings', href: '/settings', label: 'Settings', icon: 'settings-outline', iconActive: 'settings' },
];

type TabButtonProps = TabTriggerSlotProps & { icon: IconName; iconActive: IconName; label: string };

export function TabButton({ isFocused, icon, iconActive, label, onPress, ref, ...props }: TabButtonProps) {
  return (
    <Pressable
      {...props}
      // expo-router's ref type uses View's *component* type; the runtime value is a View instance.
      ref={ref as never}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      aria-selected={!!isFocused}
      onPress={(e) => {
        if (!isFocused) haptics.tap();
        onPress?.(e);
      }}
      style={styles.tab}>
      <View style={[styles.iconWrap, isFocused && styles.iconWrapActive]}>
        <Ionicons name={isFocused ? iconActive : icon} size={21} color={isFocused ? colors.accent : colors.textMuted} />
      </View>
      <AppText variant="caption" style={[styles.label, { color: isFocused ? colors.text : colors.textMuted }]}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** Floating frosted-glass pill tab bar, the same on every platform. */
export function GlassTabBar(props: TabListProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      {...props}
      pointerEvents="box-none"
      style={[styles.dock, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
      <View style={styles.pill}>
        {Platform.OS === 'android' ? (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.glassAndroid }]} />
        ) : (
          <BlurView intensity={60} tint={theme.blur} style={StyleSheet.absoluteFill} />
        )}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.tabBarFill }]} />
        {props.children}
      </View>
    </View>
  );
}

const styles = themed(() => ({
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: space.xl,
  },
  pill: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: MAX_WIDTH,
    height: 68,
    borderRadius: radius.pill,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.glassStroke,
    paddingHorizontal: space.sm,
    alignItems: 'center',
    // Soft shadow so the bar floats above content.
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, height: '100%' },
  iconWrap: {
    width: 44,
    height: 28,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: { backgroundColor: colors.accentSoft },
  label: { fontSize: 11, lineHeight: 13 },
}));
