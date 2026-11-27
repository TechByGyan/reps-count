import { Pressable, View } from 'react-native';

import { space, themed } from '@/theme';

import { AppText } from './AppText';

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.row}>
      <AppText variant="label" tone="muted">
        {title}
      </AppText>
      {action && (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8}>
          <AppText variant="caption" tone="accent">
            {action}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

const styles = themed(() => ({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: space.sm,
    paddingHorizontal: space.xs,
  },
}));
