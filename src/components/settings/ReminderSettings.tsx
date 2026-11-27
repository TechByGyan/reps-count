import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { Pressable, View } from 'react-native';

import { AppText, Button, Chip, GlassCard, ListRow, Sheet, Toggle } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import {
  openPhoneSettings,
  permission,
  plannedReminders,
  sendTest,
  subscribePlanned,
  supported,
  type Permission,
  type Reminder,
} from '@/lib/reminders';
import { useAuth, type ProfilePatch } from '@/providers/AuthProvider';
import { colors, radius, space, themed } from '@/theme';

/** "07:30:00" → "7:30 AM" */
export function timeLabel(t: string) {
  const [h, m] = t.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
const hhmm = (t: string) => t.slice(0, 5);
/** Every 15 minutes from `from` to `to` hours (to excluded). */
const slots = (from: number, to: number) =>
  Array.from({ length: (to - from) * 4 }, (_, i) => {
    const mins = from * 60 + i * 15;
    return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  });
const PICKERS = {
  morning: { title: 'Morning reminder', subtitle: "Today's workout and your last note", times: slots(4, 12) },
  evening: { title: 'Evening reminder', subtitle: 'Only if nothing is logged that day', times: slots(12, 24) },
} as const;

const whenLabel = (d: Date) => {
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const day = same(d, today) ? 'Today' : same(d, tomorrow) ? 'Tomorrow' : d.toLocaleDateString('en-GB', { weekday: 'long' });
  return `${day}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
};

export function ReminderSettings({ save }: { save: (patch: ProfilePatch) => Promise<void> }) {
  const { profile } = useAuth();
  const on = profile?.reminders_on ?? true;
  const morning = profile?.morning_time ?? '07:30';
  const evening = profile?.evening_time ?? '19:00';
  const [picking, setPicking] = useState<'morning' | 'evening' | null>(null);
  const [perm, setPerm] = useState<Permission | null>(null);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const planned = useSyncExternalStore(subscribePlanned, plannedReminders, plannedReminders);

  useFocusEffect(
    useCallback(() => {
      permission().then(setPerm).catch(() => setPerm(null));
    }, []),
  );

  // The very next reminder, plus the next morning one when that's a different one.
  const next = planned[0];
  const nextMorning = planned.find((r) => r.kind === 'morning');
  const previews = next ? (nextMorning && nextMorning !== next ? [next, nextMorning] : [next]) : [];
  const test = async () => {
    haptics.tap();
    const sample: Pick<Reminder, 'title' | 'body'> = nextMorning ?? next ?? {
      title: 'Reps Count reminder 💪',
      body: 'This is what a workout reminder looks like.',
    };
    setTestMsg('Sending…');
    try {
      const p = await sendTest(sample);
      setPerm(p);
      setTestMsg(
        p === 'granted'
          ? 'Sent! It arrives in about 5 seconds. Lock your phone to see it.'
          : p === 'denied'
            ? null // the "switched off in phone settings" card explains it
            : "Permission wasn't given. Tap again and choose Allow.",
      );
    } catch (e) {
      console.warn('[reminders] test failed', e);
      setTestMsg(`Couldn't send the test: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <>
      <GlassCard padding={space.lg} style={{ paddingVertical: 0 }}>
        <ListRow
          icon="notifications"
          iconColor={colors.warning}
          title="Workout reminders"
          subtitle="Never on rest days"
          right={<Toggle label="Workout reminders" value={on} onChange={(v) => save({ reminders_on: v })} />}
          last={!on}
        />
        {on && (
          <>
            <ListRow
              icon="sunny"
              iconColor={colors.warning}
              title="Morning"
              subtitle="Today's workout + your last note"
              value={timeLabel(morning)}
              onPress={() => setPicking('morning')}
            />
            <ListRow
              icon="moon"
              iconColor={colors.cyan}
              title="Evening"
              subtitle="Only if you haven't logged yet"
              value={timeLabel(evening)}
              onPress={() => setPicking('evening')}
              last
            />
          </>
        )}
      </GlassCard>

      {on && !supported && (
        <AppText variant="caption" tone="muted" style={styles.note}>
          Reminders arrive on your phone (in the Expo Go app), not in the browser.
        </AppText>
      )}
      {on && supported && perm === 'denied' && (
        <GlassCard padding={space.lg}>
          <View style={styles.warnRow}>
            <Ionicons name="notifications-off" size={18} color={colors.warning} />
            <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
              Notifications are switched off for this app in your phone settings, so reminders can&apos;t arrive.
            </AppText>
          </View>
          <Button title="Open phone settings" variant="glass" size="md" onPress={openPhoneSettings} style={{ marginTop: space.md }} />
        </GlassCard>
      )}

      {on && next && (
        <View style={{ gap: space.sm }} testID="reminder-preview">
          {previews.map((r, i) => (
            <View key={r.id} style={{ gap: space.sm }}>
              <AppText variant="label" tone="muted" style={styles.note}>
                {i === 0 ? 'Next reminder' : 'Next morning reminder'} · {whenLabel(r.at)}
              </AppText>
              <View style={styles.bubble}>
                <View style={styles.appIcon}>
                  <Ionicons name={r.kind === 'morning' ? 'sunny' : 'moon'} size={16} color={colors.onAccent} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="bodyStrong" testID={`reminder-preview-title-${i}`}>
                    {r.title}
                  </AppText>
                  <AppText variant="caption" tone="secondary" testID={`reminder-preview-body-${i}`}>
                    {r.body}
                  </AppText>
                </View>
              </View>
            </View>
          ))}
          {supported && (
            <Pressable accessibilityRole="button" onPress={test} hitSlop={8} style={styles.testLink} testID="reminder-test">
              <Ionicons name="paper-plane-outline" size={14} color={colors.accent} />
              <AppText variant="caption" tone="accent">
                Send me a test now
              </AppText>
            </Pressable>
          )}
          {testMsg && (
            <AppText variant="caption" tone="muted" style={styles.note}>
              {testMsg}
            </AppText>
          )}
        </View>
      )}
      {on && !next && profile && (
        <AppText variant="caption" tone="muted" style={styles.note}>
          Open the Today tab once and your reminders for the week are set up.
        </AppText>
      )}

      {picking && (
        <Sheet visible onClose={() => setPicking(null)} title={PICKERS[picking].title} subtitle={PICKERS[picking].subtitle}>
          <View style={styles.grid}>
            {PICKERS[picking].times.map((t) => (
              <View key={t} style={styles.slot}>
                <Chip
                  compact
                  label={timeLabel(t)}
                  selected={hhmm(picking === 'morning' ? morning : evening) === t}
                  onPress={() => {
                    save(picking === 'morning' ? { morning_time: t } : { evening_time: t });
                    setPicking(null);
                  }}
                />
              </View>
            ))}
          </View>
        </Sheet>
      )}
    </>
  );
}

const styles = themed(() => ({
  note: { paddingHorizontal: space.xs },
  warnRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bubble: {
    flexDirection: 'row',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.glassStroke,
    backgroundColor: colors.glassFillStrong,
  },
  appIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  testLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: space.xs },
  // Four equal columns (every hour on one row: :00 :15 :30 :45).
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.sm, justifyContent: 'space-between' },
  slot: { width: '23.5%' },
}));
