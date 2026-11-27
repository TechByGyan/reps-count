import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';

import { AppText, GlassCard, ProgressBar } from '@/components/ui';
import type { ChallengeProgress, ChallengeSummary } from '@/lib/challenges';
import { dayMonth } from '@/lib/history';
import { colors, gradients, space, themed } from '@/theme';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** One line under the bar: what's left, or what was won. */
export function challengeStatus(p: ChallengeProgress, s: ChallengeSummary): string {
  const left = p.target - p.value;
  switch (p.info.code) {
    case 'starter_3':
      return p.done ? `Completed${p.lastOn ? ` on ${dayMonth(p.lastOn)}` : ''}` : `${left} to go`;
    case 'perfect_week':
      if (p.done) return 'Every planned workout done this week!';
      return p.outOfReach ? 'Out of reach this week. Fresh start on Monday!' : `${plural(left, 'workout')} left this week`;
    case 'pr_week':
      return p.done ? `${plural(s.prsThisWeek, 'new PR')} this week` : 'Beat any record by Sunday';
    default:
      return p.done ? `On a ${s.streak}-workout streak. Keep it alive!` : `${left} more in a row`;
  }
}

export function ChallengeCard({
  progress: p,
  summary,
  featured,
}: {
  progress: ChallengeProgress;
  summary: ChallengeSummary;
  /** Bigger badge and a gold glow (the starter, or the one on Today). */
  featured?: boolean;
}) {
  const tone = colors[p.info.tone];
  const status = p.locked ? 'Unlocks after the 3-Day Starter' : challengeStatus(p, summary);
  return (
    <GlassCard glow={featured ? colors.goldGlow : undefined} padding={featured ? space.xl : space.lg}>
      <View style={[styles.top, p.locked && { opacity: 0.5 }]} testID={`challenge-${p.info.code}`}>
        {featured ? (
          <LinearGradient colors={gradients.gold} style={styles.badgeBig}>
            <Ionicons name={p.info.icon} size={28} color={colors.onGold} />
          </LinearGradient>
        ) : (
          <View style={[styles.icon, { backgroundColor: colors.glassFillStrong, borderColor: tone }]}>
            <Ionicons name={p.info.icon} size={20} color={tone} />
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          {featured && (
            <AppText variant="label" tone="accent">
              {p.done ? 'Completed' : 'Active challenge'}
            </AppText>
          )}
          <AppText variant={featured ? 'title' : 'bodyStrong'}>{p.info.title}</AppText>
          <AppText variant="caption" tone="muted">
            {p.info.body}
          </AppText>
        </View>
        {p.locked ? (
          <Ionicons name="lock-closed" size={16} color={colors.textMuted} />
        ) : p.done ? (
          <Ionicons name="checkmark-circle" size={22} color={colors.gold} accessibilityLabel="Done" />
        ) : (
          <AppText variant="bodyStrong" style={{ color: tone }} testID={`challenge-${p.info.code}-count`}>
            {p.value}/{p.target}
          </AppText>
        )}
      </View>
      {!p.locked && (
        <View style={{ marginTop: space.md, gap: space.sm }}>
          <ProgressBar progress={p.value / p.target} colorsOverride={p.done ? gradients.gold : undefined} height={featured ? 12 : 8} />
          <View style={styles.foot}>
            <AppText variant="caption" tone={p.done ? 'secondary' : 'muted'} style={{ flex: 1 }}>
              {status}
            </AppText>
            {p.times > 0 && p.info.code !== 'starter_3' && (
              <View style={styles.times}>
                <Ionicons name="ribbon" size={12} color={colors.gold} />
                <AppText variant="caption" style={{ color: colors.gold }}>
                  {p.times}×
                </AppText>
              </View>
            )}
          </View>
        </View>
      )}
      {p.locked && (
        <AppText variant="caption" tone="muted" style={{ marginTop: space.sm }}>
          {status}
        </AppText>
      )}
    </GlassCard>
  );
}

const styles = themed(() => ({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  badgeBig: { width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  times: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.goldSoft,
  },
}));
