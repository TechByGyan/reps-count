import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { haptics } from '@/lib/haptics';
import { trimNumber } from '@/lib/units';
import { colors, fonts, radius, space, themed } from '@/theme';

import { AppText } from './AppText';

/** Number input with − / + buttons. Empty = null. */
export function NumberField({
  label,
  value,
  onChange,
  step = 1,
  min = 0,
  max = 9999,
  decimals = 0,
  suffix,
  hideLabel,
  testID,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  step?: number;
  min?: number;
  max?: number;
  decimals?: number;
  suffix?: string;
  /** Don't draw the label (it's still read by screen readers). */
  hideLabel?: boolean;
  testID?: string;
}) {
  // Keep the raw text while typing so "62." isn't instantly rewritten to "62".
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value == null ? '' : trimNumber(value, decimals));

  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const bump = (dir: 1 | -1) => {
    haptics.tap();
    setText(null);
    // Empty field: + starts at the first useful value (one step, or the minimum), − at the minimum.
    if (value == null) return onChange(dir === 1 ? clamp(min > 0 ? min : step) : min);
    onChange(clamp(Number(trimNumber(value + dir * step, decimals))));
  };

  return (
    <View style={{ gap: space.xs, flex: 1, minWidth: 0 }}>
      {!hideLabel && (
        <AppText variant="label" tone="muted" numberOfLines={1}>
          {label}
        </AppText>
      )}
      <View style={styles.box}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${label}`} onPress={() => bump(-1)} hitSlop={6} style={styles.btn}>
          <Ionicons name="remove" size={18} color={colors.textSecondary} />
        </Pressable>
        <TextInput
          testID={testID}
          accessibilityLabel={label}
          value={shown}
          onChangeText={(t) => {
            const clean = t.replace(',', '.').replace(/[^0-9.]/g, '');
            // Keep what was typed (dot included) on screen while typing, so typing
            // 7 . 5 on a whole-number field reads 7 (not 75); it tidies up on blur.
            const numeric = decimals ? clean : clean.split('.')[0];
            setText(clean);
            if (numeric === '' || numeric === '.') onChange(null);
            else if (!Number.isNaN(Number(numeric))) onChange(clamp(Number(numeric)));
          }}
          onBlur={() => setText(null)}
          keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
          selectTextOnFocus
          placeholder="–"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          maxLength={7}
        />
        {suffix && (
          <AppText variant="caption" tone="muted" style={{ marginRight: space.xs }}>
            {suffix}
          </AppText>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${label}`} onPress={() => bump(1)} hitSlop={6} style={styles.btn}>
          <Ionicons name="add" size={18} color={colors.accent} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.sunken,
    borderWidth: 1,
    borderColor: colors.glassStroke,
    paddingHorizontal: space.xs,
  },
  btn: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
  input: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    textAlign: 'center',
    color: colors.text,
    fontFamily: fonts.displaySemi,
    fontSize: 17,
    outlineStyle: 'none',
  } as object,
}));
