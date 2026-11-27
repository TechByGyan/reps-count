import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ReminderSettings } from '@/components/settings/ReminderSettings';
import { ThemePicker } from '@/components/ThemePicker';
import { useAuth, type ProfilePatch } from '@/providers/AuthProvider';
import { AppText, GlassCard, ListRow, Screen, SectionHeader, SegmentedControl, Toggle } from '@/components/ui';
import { displayUsername } from '@/lib/auth';
import { APP_NAME, colors, space } from '@/theme';

/** Settings are saved to the account straight away (the theme is saved on this device). */
export default function SettingsScreen() {
  const { profile, signOut, updateProfile } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const unit = profile?.weight_unit ?? 'kg';
  const sound = profile?.sound_on ?? true;
  const haptic = profile?.haptics_on ?? true;
  const save = async (patch: ProfilePatch) => {
    setSaveError(!(await updateProfile(patch)));
  };
  const setUnit = (v: 'kg' | 'lbs') => save({ weight_unit: v });
  const setSound = (v: boolean) => save({ sound_on: v });
  const setHaptic = (v: boolean) => save({ haptics_on: v });

  return (
    <Screen eyebrow="Make it yours" title="Settings">
      {saveError && (
        <AppText variant="caption" tone="danger" accessibilityRole="alert">
          Couldn&apos;t save that setting. Check your connection and try again.
        </AppText>
      )}
      <SectionHeader title="Appearance" />
      <GlassCard padding={space.lg}>
        <ThemePicker />
        <AppText variant="caption" tone="muted" style={{ marginTop: space.md }}>
          Saved on this device.
        </AppText>
      </GlassCard>

      <SectionHeader title="Units" />
      <GlassCard padding={space.lg}>
        <AppText variant="caption" tone="muted" style={{ marginBottom: space.md }}>
          Weight unit for Progress and new exercises. Each exercise in your plan keeps its own unit.
        </AppText>
        <SegmentedControl
          value={unit}
          onChange={setUnit}
          options={[
            { value: 'kg', label: 'Kilograms (kg)' },
            { value: 'lbs', label: 'Pounds (lbs)' },
          ]}
        />
      </GlassCard>

      <SectionHeader title="Feedback" />
      <GlassCard padding={space.lg} style={{ paddingVertical: 0 }}>
        <ListRow
          icon="musical-notes"
          iconColor={colors.violet}
          title="Sounds"
          subtitle="Chime on every logged set"
          right={<Toggle label="Sounds" value={sound} onChange={setSound} />}
        />
        <ListRow
          icon="pulse"
          iconColor={colors.pink}
          title="Haptics"
          subtitle="Vibration on every logged set"
          right={<Toggle label="Haptics" value={haptic} onChange={setHaptic} />}
          last
        />
      </GlassCard>

      <SectionHeader title="Reminders" />
      <ReminderSettings save={save} />

      <SectionHeader title="Plan" />
      <GlassCard padding={space.lg}>
        <ListRow
          icon="barbell"
          title="Edit weekly plan"
          subtitle="Days, body parts, exercises"
          onPress={() => router.push('/plan')}
          last
        />
      </GlassCard>

      <SectionHeader title="Account" />
      <GlassCard padding={space.lg}>
        <ListRow
          icon="person-circle"
          iconColor={colors.cyan}
          title={profile ? displayUsername(profile.username) : 'Your account'}
          subtitle="Signed in"
        />
        <ListRow
          icon="log-out-outline"
          title={signingOut ? 'Signing out…' : 'Sign out'}
          destructive
          disabled={signingOut}
          last
          onPress={async () => {
            setSigningOut(true);
            await signOut();
          }}
        />
      </GlassCard>

      <View style={{ alignItems: 'center', marginTop: space.md }}>
        <AppText variant="caption" tone="muted">
          {APP_NAME} · v1.0.0
        </AppText>
      </View>
    </Screen>
  );
}
