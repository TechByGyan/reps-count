import { Pressable, View } from 'react-native';

import { haptics } from '@/lib/haptics';
import { colors, radius, space, themed } from '@/theme';

import { AppText } from './AppText';

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            aria-selected={active}
            onPress={() => {
              if (!active) haptics.tap();
              onChange(o.value);
            }}
            style={[styles.segment, active && styles.active]}>
            <AppText variant="caption" style={{ color: active ? colors.text : colors.textMuted }}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themed(() => ({
  track: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.sunken,
    borderWidth: 1,
    borderColor: colors.glassStroke,
  },
  segment: {
    flex: 1,
    height: 34,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  active: {
    backgroundColor: colors.glassHighlight,
  },
}));
