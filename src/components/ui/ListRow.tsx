import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptics } from '@/lib/haptics';
import { colors, radius, space, themed } from '@/theme';

import { AppText } from './AppText';
import type { IconName } from './IconButton';

/** A row inside a grouped glass card (settings-style). */
export function ListRow({
  icon,
  iconColor = colors.accent,
  title,
  subtitle,
  value,
  right,
  onPress,
  destructive,
  disabled,
  last,
}: {
  icon?: IconName;
  iconColor?: string;
  title: string;
  subtitle?: string;
  value?: string;
  right?: ReactNode;
  onPress?: () => void;
  destructive?: boolean;
  /** Greyed out and not tappable. */
  disabled?: boolean;
  last?: boolean;
}) {
  const content = (
    <View style={[styles.row, !last && styles.divider, disabled && { opacity: 0.6 }]}>
      {icon && (
        <View style={[styles.iconTile, { backgroundColor: `${destructive ? colors.danger : iconColor}22` }]}>
          <Ionicons name={icon} size={18} color={destructive ? colors.danger : iconColor} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyStrong" tone={destructive ? 'danger' : 'primary'}>
          {title}
        </AppText>
        {subtitle && (
          <AppText variant="caption" tone="muted">
            {subtitle}
          </AppText>
        )}
      </View>
      {value && (
        <AppText variant="caption" tone="secondary">
          {value}
        </AppText>
      )}
      {right}
      {onPress && !right && <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />}
    </View>
  );

  if (!onPress || disabled) return content;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => pressed && { opacity: 0.6 }}>
      {content}
    </Pressable>
  );
}

const styles = themed(() => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    minHeight: 56,
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    borderBottomColor: colors.divider,
  },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
