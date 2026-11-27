import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { colors, space, themed } from '@/theme';

import { AppText } from './AppText';
import type { IconName } from './IconButton';

export function EmptyState({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  return (
    <View style={styles.wrap}>
      <View style={styles.badge}>
        <Ionicons name={icon} size={26} color={colors.accent} />
      </View>
      <AppText variant="headline" center>
        {title}
      </AppText>
      <AppText variant="caption" tone="muted" center style={{ maxWidth: 280 }}>
        {body}
      </AppText>
    </View>
  );
}

const styles = themed(() => ({
  wrap: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
    marginBottom: space.xs,
  },
}));
