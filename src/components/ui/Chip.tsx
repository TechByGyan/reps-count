import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';

import { haptics } from '@/lib/haptics';
import { colors, radius, space, themed } from '@/theme';

import { AppText } from './AppText';
import type { IconName } from './IconButton';

/** Selectable pill — used for body parts, filters, etc. */
export function Chip({
  label,
  selected,
  onPress,
  icon,
  compact,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  /** Less side padding, for grids of equal-width chips. */
  compact?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={() => {
        haptics.tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.base,
        compact && { paddingHorizontal: space.xs },
        selected && styles.selected,
        pressed && { opacity: 0.7 },
      ]}>
      {icon && <Ionicons name={icon} size={15} color={selected ? colors.accent : colors.textSecondary} />}
      <AppText variant="caption" numberOfLines={1} style={{ color: selected ? colors.accent : colors.textSecondary }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = themed(() => ({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    paddingHorizontal: space.lg,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.glassFill,
    borderWidth: 1,
    borderColor: colors.glassStroke,
  },
  selected: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accentBorder,
  },
}));
