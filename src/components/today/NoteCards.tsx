import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { AppText, GlassCard } from '@/components/ui';
import { colors, space, themed } from '@/theme';

/** "Thu 12 Nov" for a YYYY-MM-DD date. */
function shortDate(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** The note written last time this workout was done, shown before starting. */
export function LastNoteCard({ note, date, workoutName }: { note: string; date: string; workoutName: string }) {
  return (
    <GlassCard padding={space.lg} glow={colors.warning}>
      <View style={styles.head}>
        <Ionicons name="document-text" size={18} color={colors.warning} />
        <AppText variant="label" style={{ color: colors.warning, flex: 1 }}>
          Note from your last {workoutName} day · {shortDate(date)}
        </AppText>
      </View>
      <AppText variant="bodyStrong" style={{ marginTop: space.sm }}>
        {note}
      </AppText>
    </GlassCard>
  );
}

const styles = themed(() => ({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
}));
