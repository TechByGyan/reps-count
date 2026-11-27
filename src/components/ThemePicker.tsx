import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import { useAppTheme } from '@/providers/ThemeProvider';
import { THEMES, colors, radius, space, themeLabel, themePreview, themed, type ThemeName } from '@/theme';

const DESCRIPTIONS: Record<ThemeName, string> = {
  original: 'Lime, dark glass',
  iosDark: 'Black, iOS blue',
  iosLight: 'White, iOS blue',
};

/** Three theme cards, each drawn in its own colours so you can see it before picking. */
export function ThemePicker() {
  const { name, setTheme } = useAppTheme();
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="App theme">
      {THEMES.map((t) => {
        const p = themePreview(t);
        const on = t === name;
        return (
          <Pressable
            key={t}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${themeLabel(t)} theme`}
            onPress={() => {
              if (on) return;
              haptics.tap();
              setTheme(t);
            }}
            style={({ pressed }) => [styles.option, on && styles.optionOn, pressed && { opacity: 0.75 }]}
            testID={`theme-${t}`}>
            {/* A tiny phone screen in the theme's colours */}
            <View style={[styles.preview, { backgroundColor: p.bg, borderColor: p.stroke }]}>
              <View style={[styles.previewCard, { backgroundColor: p.card }]}>
                <View style={[styles.previewLine, { backgroundColor: p.text, width: '70%' }]} />
                <View style={[styles.previewLine, { backgroundColor: p.muted, width: '45%' }]} />
              </View>
              <View style={[styles.previewButton, { backgroundColor: p.accent }]} />
            </View>
            <View style={styles.labelRow}>
              <Ionicons
                name={on ? 'checkmark-circle' : 'ellipse-outline'}
                size={16}
                color={on ? colors.accent : colors.textMuted}
              />
              <AppText variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
                {themeLabel(t)}
              </AppText>
            </View>
            <AppText variant="caption" tone="muted" numberOfLines={2}>
              {DESCRIPTIONS[t]}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themed(() => ({
  row: { flexDirection: 'row', gap: space.sm },
  option: {
    flex: 1,
    minWidth: 0,
    gap: space.xs,
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  optionOn: { borderColor: colors.accent, backgroundColor: colors.accentFaint },
  preview: {
    height: 74,
    borderRadius: radius.sm,
    borderWidth: 1,
    padding: 6,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  previewCard: { borderRadius: 6, padding: 6, gap: 4 },
  previewLine: { height: 4, borderRadius: 2 },
  previewButton: { height: 12, borderRadius: 6 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
}));
