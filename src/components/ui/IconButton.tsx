import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';

import { haptics } from '@/lib/haptics';
import { colors, radius, themed } from '@/theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function IconButton({
  icon,
  onPress,
  label,
  size = 44,
  tint = colors.text,
}: {
  icon: IconName;
  onPress?: () => void;
  /** Read by screen readers. */
  label: string;
  size?: number;
  tint?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={() => {
        haptics.tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.base,
        { width: size, height: size, opacity: pressed ? 0.6 : 1 },
      ]}>
      <Ionicons name={icon} size={size * 0.45} color={tint} />
    </Pressable>
  );
}

const styles = themed(() => ({
  base: {
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.glassFillStrong,
    borderWidth: 1,
    borderColor: colors.glassStroke,
  },
}));
