import { Text, type TextProps } from 'react-native';

import { colors, type, type TypeVariant } from '@/theme';

type Tone = 'primary' | 'secondary' | 'muted' | 'accent' | 'danger' | 'onAccent';

/** Read at render time, so text follows the active theme. */
const toneColor = (tone: Tone): string =>
  ({
    primary: colors.text,
    secondary: colors.textSecondary,
    muted: colors.textMuted,
    accent: colors.accent,
    danger: colors.danger,
    onAccent: colors.onAccent,
  })[tone];

export type AppTextProps = TextProps & {
  variant?: TypeVariant;
  tone?: Tone;
  center?: boolean;
};

export function AppText({ variant = 'body', tone = 'primary', center, style, ...rest }: AppTextProps) {
  return (
    <Text
      {...rest}
      style={[type[variant], { color: toneColor(tone) }, center && { textAlign: 'center' }, style]}
    />
  );
}
