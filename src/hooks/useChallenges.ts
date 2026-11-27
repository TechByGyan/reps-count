import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  computeChallenges,
  earnedKey,
  fetchLedger,
  fetchTrainingDays,
  recordEarned,
  splitNew,
  type ChallengeSummary,
  type Earned,
  type TrainingDay,
} from '@/lib/challenges';
import type { PlanDay } from '@/lib/plan';
import { useAuth } from '@/providers/AuthProvider';

/**
 * Streak, weekly numbers, challenge progress and badges waiting to be celebrated.
 * Refreshed when the screen comes into view or `refreshKey` changes. `todayLive` (what's on screen
 * for today: trained or not, and its PRs) wins over the database, which can lag a moment behind a
 * set just logged or undone.
 */
export function useChallenges(
  week: PlanDay[],
  refreshKey?: unknown,
  todayLive?: (TrainingDay & { trained: boolean }) | null,
) {
  const { session } = useAuth();
  const [days, setDays] = useState<TrainingDay[] | null>(null);
  const [ledger, setLedger] = useState<Set<string> | null>(null);
  const loadId = useRef(0);

  const load = useCallback(() => {
    if (!session) return;
    const id = ++loadId.current;
    Promise.all([fetchTrainingDays(), fetchLedger()])
      .then(([d, l]) => {
        if (id !== loadId.current) return; // a newer load started
        setDays(d);
        setLedger(l);
      })
      .catch((e) => console.warn('[challenges] loading failed', e));
  }, [session]);

  useFocusEffect(load);
  useEffect(load, [load, refreshKey]);

  const summary: ChallengeSummary | null = useMemo(() => {
    if (!days) return null;
    if (!todayLive) return computeChallenges(days, week);
    const rest = days.filter((d) => d.date !== todayLive.date);
    const today = { date: todayLive.date, prs: todayLive.prs };
    return computeChallenges(todayLive.trained ? [...rest, today] : rest, week);
  }, [days, todayLive, week]);

  // History from before challenges existed is recorded quietly, once.
  const split = useMemo(() => (summary && ledger ? splitNew(summary.earned, ledger) : null), [summary, ledger]);
  const quietKey = split?.quiet.map(earnedKey).join(',') ?? '';
  useEffect(() => {
    if (!split?.quiet.length) return;
    const quiet = split.quiet;
    recordEarned(quiet)
      .then(() => setLedger((l) => new Set([...(l ?? []), ...quiet.map(earnedKey)])))
      .catch((e) => console.warn('[challenges] saving history failed', e));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per new set of quiet badges
  }, [quietKey]);

  /** Mark a badge as celebrated (removed from `pending` straight away; saved in the background). */
  const acknowledge = useCallback((e: Earned) => {
    setLedger((l) => new Set([...(l ?? []), earnedKey(e)]));
    recordEarned([e]).catch((err) => console.warn('[challenges] saving badge failed', err));
  }, []);

  return { summary, pending: split?.celebrate ?? [], acknowledge };
}
