import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, View } from 'react-native';

import { ChallengeCard } from '@/components/challenges/ChallengeCard';
import { AppText, GlassCard, Screen, SectionHeader } from '@/components/ui';
import { useChallenges } from '@/hooks/useChallenges';
import { CHALLENGES, type ChallengeCode } from '@/lib/challenges';
import { usePlan } from '@/providers/PlanProvider';
import { colors, gradients, space, themed } from '@/theme';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const SHELF: ChallengeCode[] = ['starter_3', 'perfect_week', 'pr_week', 'streak_7', 'days_30'];

export default function ChallengesScreen() {
  const { week } = usePlan();
  const { summary: s } = useChallenges(week);

  if (!s) {
    return (
      <Screen eyebrow="Keep going" title="Challenges">
        <GlassCard>
          <View style={{ paddingVertical: space.huge, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        </GlassCard>
      </Screen>
    );
  }

  const c = s.challenges;
  const stats = [
    { icon: 'flame' as const, color: colors.warning, value: s.streak, label: 'Current streak', id: 'streak' },
    { icon: 'podium' as const, color: colors.violet, value: s.bestStreak, label: 'Best streak', id: 'best' },
    { icon: 'ribbon' as const, color: colors.gold, value: s.earned.length, label: 'Badges won', id: 'badges' },
  ];

  return (
    <Screen eyebrow="Keep going" title="Challenges">
      <View style={styles.stats}>
        {stats.map((t) => (
          <GlassCard key={t.id} style={{ flex: 1 }} padding={space.lg}>
            <Ionicons name={t.icon} size={20} color={t.color} />
            <AppText variant="numberSm" style={{ marginTop: space.sm }} testID={`ch-${t.id}`}>
              {t.value}
            </AppText>
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {t.label}
            </AppText>
          </GlassCard>
        ))}
      </View>

      {!c.starter_3.done && <ChallengeCard progress={c.starter_3} summary={s} featured />}

      <SectionHeader title="This week · resets Monday" />
      <ChallengeCard progress={c.perfect_week} summary={s} />
      <ChallengeCard progress={c.pr_week} summary={s} />

      <SectionHeader title="Streaks" />
      <ChallengeCard progress={c.streak_7} summary={s} />
      <ChallengeCard progress={c.days_30} summary={s} />
      <AppText variant="caption" tone="muted" style={styles.note}>
        A streak counts planned workouts in a row. Rest days never break it: up to {plural(s.restDays, 'day')} off in a
        row is fine, because your plan has {plural(s.restDays, 'rest day')} a week.
      </AppText>

      <SectionHeader title="Trophy case" />
      <GlassCard padding={space.lg}>
        <View style={styles.shelf}>
          {SHELF.map((code) => {
            const p = c[code];
            const info = CHALLENGES[code];
            const won = p.times > 0;
            return (
              <View
                key={code}
                style={styles.slot}
                accessible
                accessibilityLabel={`${info.title}: ${won ? `earned ${plural(p.times, 'time')}` : 'not earned yet'}`}
                testID={`trophy-${code}`}>
                {won ? (
                  <LinearGradient colors={gradients.gold} style={styles.medal}>
                    <Ionicons name={info.icon} size={22} color={colors.onGold} />
                  </LinearGradient>
                ) : (
                  <View style={[styles.medal, styles.medalEmpty]}>
                    <Ionicons name={p.locked ? 'lock-closed' : info.icon} size={18} color={colors.textMuted} />
                  </View>
                )}
                <AppText variant="caption" tone={won ? 'primary' : 'muted'} center numberOfLines={2} style={styles.slotLabel}>
                  {info.title}
                </AppText>
                {won && code !== 'starter_3' && (
                  <AppText variant="caption" style={{ color: colors.gold }}>
                    {p.times}×
                  </AppText>
                )}
              </View>
            );
          })}
        </View>
      </GlassCard>
    </Screen>
  );
}

const styles = themed(() => ({
  stats: { flexDirection: 'row', gap: space.md },
  note: { paddingHorizontal: space.xs },
  shelf: { flexDirection: 'row', justifyContent: 'space-between', gap: space.xs },
  slot: { flex: 1, alignItems: 'center', gap: space.xs, minWidth: 0 },
  slotLabel: { fontSize: 11, lineHeight: 14 },
  medal: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  medalEmpty: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.glassStroke, backgroundColor: colors.glassFill },
}));
