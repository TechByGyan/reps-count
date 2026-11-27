import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Sticker } from '@/components/reward/Sticker';
import { AppText, AuroraBackground, Button, GlassCard, SegmentedControl, TextField } from '@/components/ui';
import { PASSWORD_MIN, USERNAME_RULE, displayUsername, normaliseUsername, passwordError, usernameError } from '@/lib/auth';
import { haptics } from '@/lib/haptics';
import { useAuth } from '@/providers/AuthProvider';
import { APP_NAME, colors, fonts, radius, space, theme, themed } from '@/theme';

type Mode = 'signin' | 'signup';
type Errors = { username?: string; password?: string; confirm?: string; form?: string };

/** Login / sign-up pop-up. Shown whenever nobody is logged in. */
export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { signIn, signUp, configured } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  const switchMode = (m: Mode) => {
    setMode(m);
    setErrors({});
    setConfirm('');
  };

  const submit = async () => {
    const next: Errors = {
      username: usernameError(username),
      password: mode === 'signup' ? passwordError(password) : password ? undefined : 'Enter your password',
      confirm: mode === 'signup' && confirm !== password ? 'Passwords don’t match' : undefined,
    };
    if (next.username || next.password || next.confirm) {
      haptics.medium();
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    const name = normaliseUsername(username);
    setUsername(displayUsername(name));
    const error = mode === 'signin' ? await signIn(name, password) : await signUp(name, password);
    setBusy(false);
    if (error) {
      haptics.medium();
      setErrors({ form: error });
    } else {
      haptics.success();
      // Don't leave the password in the form (it would still be there after signing out).
      setPassword('');
      setConfirm('');
      // The root layout notices the new session and opens the app automatically.
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <AuroraBackground />
      {Platform.OS !== 'android' && <BlurView intensity={20} tint={theme.blur} style={StyleSheet.absoluteFill} />}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdropDim }]} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.center, { paddingTop: insets.top + space.huge, paddingBottom: insets.bottom + space.xl }]}
          keyboardShouldPersistTaps="handled">
          <GlassCard style={styles.card} padding={space.xxl} radius={radius.xl} glow="#8F7FFF" strong>
            <View style={styles.brand}>
              <Sticker name={mode === 'signin' ? 'thumbs' : 'flex'} size={112} style={styles.logo} />
              <AppText variant="title" center>
                {mode === 'signin' ? 'Welcome back' : `Join ${APP_NAME}`}
              </AppText>
              <AppText variant="caption" tone="secondary" center>
                {mode === 'signin'
                  ? 'Sign in to pick up where you left off.'
                  : 'Create an account to build your weekly plan.'}
              </AppText>
            </View>

            <SegmentedControl
              value={mode}
              onChange={switchMode}
              options={[
                { value: 'signin', label: 'Sign in' },
                { value: 'signup', label: 'Create account' },
              ]}
            />

            {!configured && (
              <View style={[styles.banner, { marginTop: space.lg }]}>
                <Ionicons name="construct-outline" size={16} color={colors.warning} />
                <AppText variant="caption" style={{ color: colors.warning, flex: 1 }}>
                  Database not connected yet. Fill in .env.local (see supabase/SETUP.md).
                </AppText>
              </View>
            )}

            <View style={{ gap: space.lg, marginTop: space.xl }}>
              <TextField
                label="Username"
                icon="person-outline"
                placeholder={mode === 'signup' ? 'e.g. IRON MIKE' : 'YOUR USERNAME'}
                // Usernames are typed and shown in CAPITALS (capitals don't matter when logging in).
                autoCapitalize="characters"
                autoCorrect={false}
                spellCheck={false}
                // No word suggestions (they garble text on many Android keyboards) and no autofill.
                keyboardType={Platform.OS === 'android' ? 'visible-password' : 'ascii-capable'}
                autoComplete="off"
                importantForAutofill="no"
                textContentType="none"
                maxLength={20}
                value={username}
                onChangeText={(t) => {
                  // Shown in capitals as you type; spaces are tidied up only when submitting.
                  setUsername(displayUsername(t));
                  setErrors((e) => ({ ...e, username: undefined, form: undefined }));
                }}
                error={errors.username}
                testID="username"
              />
              <TextField
                label="Password"
                icon="lock-closed-outline"
                placeholder={mode === 'signup' ? `At least ${PASSWORD_MIN} characters` : 'Your password'}
                secure
                // Stop the phone filling in a random "suggested strong password".
                autoComplete="off"
                importantForAutofill="no"
                textContentType="none"
                autoCorrect={false}
                value={password}
                onChangeText={(t) => {
                  setPassword(t);
                  setErrors((e) => ({ ...e, password: undefined, form: undefined }));
                }}
                error={errors.password}
                onSubmitEditing={mode === 'signin' ? submit : undefined}
                testID="password"
              />
              {mode === 'signup' && (
                <TextField
                  label="Confirm password"
                  icon="lock-closed-outline"
                  placeholder="Type it again"
                  secure
                  autoComplete="off"
                  importantForAutofill="no"
                  textContentType="none"
                  autoCorrect={false}
                  value={confirm}
                  onChangeText={(t) => {
                    setConfirm(t);
                    setErrors((e) => ({ ...e, confirm: undefined }));
                  }}
                  error={errors.confirm}
                  onSubmitEditing={submit}
                  testID="confirm"
                />
              )}
              {mode === 'signup' && !errors.username && (
                <AppText variant="caption" tone="muted">
                  Username: {USERNAME_RULE}. It can’t be changed later.
                </AppText>
              )}
            </View>

            {!!errors.form && (
              <View style={[styles.banner, styles.errorBanner]} accessibilityRole="alert">
                <Ionicons name="alert-circle" size={16} color={colors.danger} />
                <AppText variant="caption" tone="danger" style={{ flex: 1 }}>
                  {errors.form}
                </AppText>
              </View>
            )}

            <View style={styles.remember} accessibilityRole="alert" testID="remember-warning">
              <Ionicons name="warning" size={22} color={colors.warning} />
              <AppText variant="bodyStrong" style={styles.rememberText}>
                Please remember your username and password. They cannot be recovered if you forget them.
              </AppText>
            </View>

            <Button
              title={mode === 'signin' ? 'Sign in' : 'Create account'}
              style={{ marginTop: space.lg }}
              onPress={submit}
              loading={busy}
              disabled={!configured}
              testID="auth-submit"
            />

            <View style={styles.privacy}>
              <Ionicons name="shield-checkmark-outline" size={14} color={colors.textMuted} />
              <AppText variant="caption" tone="muted">
                Your workouts are private to your account.
              </AppText>
            </View>
          </GlassCard>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = themed(() => ({
  // Anchored to the top (not centred) so switching modes doesn't make the card jump.
  center: { flexGrow: 1, alignItems: 'center', paddingHorizontal: space.xl },
  card: { width: '100%', maxWidth: 420, backgroundColor: colors.loginCard },
  brand: { alignItems: 'center', gap: space.sm, marginBottom: space.xl },
  logo: { marginBottom: space.xs },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft,
  },
  errorBanner: { backgroundColor: colors.dangerSoft, marginTop: space.lg },
  remember: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.xl,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    backgroundColor: colors.warningSoft,
  },
  rememberText: { flex: 1, color: colors.warning, fontFamily: fonts.bodyBold, fontWeight: '700', fontSize: 15, lineHeight: 21 },
  privacy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, marginTop: space.lg },
}));
