import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { colors, fonts, radius, space, themed } from '@/theme';

import { AppText } from './AppText';
import type { IconName } from './IconButton';

export function TextField({
  label,
  icon,
  secure,
  error,
  ...input
}: TextInputProps & { label: string; icon?: IconName; secure?: boolean; error?: string }) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);

  return (
    <View style={{ gap: space.xs }}>
      <AppText variant="label" tone="muted">
        {label}
      </AppText>
      <View
        style={[
          styles.box,
          focused && { borderColor: colors.accentFocus },
          !!error && { borderColor: colors.danger },
        ]}>
        {icon && <Ionicons name={icon} size={18} color={focused ? colors.accent : colors.textMuted} />}
        <TextInput
          // Passwords: never auto-capitalise or auto-correct (even while shown with the eye button).
          {...(secure ? { autoCapitalize: 'none' as const, autoCorrect: false, spellCheck: false } : null)}
          {...input}
          accessibilityLabel={label}
          secureTextEntry={secure && hidden}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.accent}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={styles.input}
        />
        {secure && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            hitSlop={10}
            onPress={() => setHidden((h) => !h)}>
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={18} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
      {!!error && (
        <AppText variant="caption" tone="danger">
          {error}
        </AppText>
      )}
    </View>
  );
}

const styles = themed(() => ({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: 52,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.sunken,
    borderWidth: 1,
    borderColor: colors.glassStroke,
  },
  input: {
    flex: 1,
    height: '100%',
    color: colors.text,
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    // Remove the browser focus outline on web; we draw our own border.
    outlineStyle: 'none',
  } as object,
}));
