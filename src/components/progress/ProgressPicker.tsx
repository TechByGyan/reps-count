import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';

import { AppText, Sheet } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import type { BodyPartGroup } from '@/lib/history';
import { colors, radius, space, themed } from '@/theme';

/** What the progress card shows: a whole body part, or one exercise inside it. */
export type ProgressPick = { part: string; key: string | null };

/** The button that opens the list ("Legs · Overall ▾"). */
export function PickerButton({ label, sub, onPress }: { label: string; sub: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Showing ${label}. Change`}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }]}
      testID="progress-picker">
      <Ionicons name="body-outline" size={18} color={colors.accent} />
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {label}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {sub}
        </AppText>
      </View>
      <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
    </Pressable>
  );
}

/** Pop-up list, one section per body part: its overall progress first, then each exercise. */
export function ProgressPicker({
  groups,
  value,
  onChange,
  onClose,
}: {
  groups: BodyPartGroup[];
  value: ProgressPick;
  onChange: (p: ProgressPick) => void;
  onClose: () => void;
}) {
  const choose = (p: ProgressPick) => {
    haptics.tap();
    onChange(p);
    onClose();
  };
  return (
    <Sheet visible onClose={onClose} title="Exercise progress" subtitle="Pick a body part or one exercise">
      {groups.map((g) => {
        const overall = value.part === g.part && value.key === null;
        return (
          <View key={g.part} style={styles.section}>
            <AppText variant="label" tone="muted" style={styles.sectionTitle}>
              {g.part}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: overall }}
              onPress={() => choose({ part: g.part, key: null })}
              style={({ pressed }) => [styles.row, styles.overallRow, overall && styles.rowOn, pressed && { opacity: 0.7 }]}
              testID={`pick-${g.part}`}>
              <Ionicons name="stats-chart" size={16} color={colors.accent} />
              <AppText variant="bodyStrong" style={{ flex: 1 }}>
                All {g.part} · overall
              </AppText>
              {overall && <Ionicons name="checkmark" size={18} color={colors.accent} />}
            </Pressable>
            {g.exercises.map((ex) => {
              const on = value.key === ex.key;
              return (
                <Pressable
                  key={ex.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => choose({ part: g.part, key: ex.key })}
                  style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && { opacity: 0.7 }]}
                  testID={`pick-${ex.name}`}>
                  <AppText variant="body" style={{ flex: 1 }} numberOfLines={1}>
                    {ex.name}
                  </AppText>
                  <AppText variant="caption" tone="muted">
                    {ex.sessions.length} {ex.sessions.length === 1 ? 'session' : 'sessions'}
                  </AppText>
                  {on && <Ionicons name="checkmark" size={18} color={colors.accent} />}
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </Sheet>
  );
}

const styles = themed(() => ({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    backgroundColor: colors.accentFaint,
  },
  section: { gap: 2 },
  sectionTitle: { marginBottom: space.xs, marginTop: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.md,
    paddingLeft: space.xxl,
    borderRadius: radius.md,
  },
  overallRow: { paddingLeft: space.md, backgroundColor: colors.surfaceStrong },
  rowOn: { backgroundColor: colors.accentSoft },
}));
