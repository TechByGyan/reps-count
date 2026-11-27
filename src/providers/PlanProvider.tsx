import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { emptyWeek, fetchPlan, markOnboarded, savePlan, type PlanDay } from '@/lib/plan';
import { useAuth } from '@/providers/AuthProvider';

type PlanState = {
  week: PlanDay[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  save: (week: PlanDay[]) => Promise<void>;
};

const PlanContext = createContext<PlanState | null>(null);

/** Holds the signed-in user's weekly plan so every screen sees the same copy. */
export function PlanProvider({ children }: { children: ReactNode }) {
  const { session, profile, refreshProfile } = useAuth();
  const userId = session?.user.id;
  const [week, setWeek] = useState<PlanDay[]>(emptyWeek);
  const [loading, setLoading] = useState(!!userId);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      setWeek(await fetchPlan());
      setError(null);
    } catch {
      setError('Could not load your plan. Check your connection.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  // Initial load (state starts as "loading", so nothing to set before fetching).
  useEffect(() => {
    if (!userId) return;
    let active = true;
    fetchPlan()
      .then((w) => active && setWeek(w))
      .catch(() => active && setError('Could not load your plan. Check your connection.'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [userId]);

  const save = useCallback(
    async (next: PlanDay[]) => {
      if (!userId) return;
      await savePlan(userId, next);
      setWeek(next);
      if (!profile?.onboarded_at) {
        await markOnboarded(userId);
        await refreshProfile();
      }
    },
    [userId, profile?.onboarded_at, refreshProfile],
  );

  const value = useMemo(() => ({ week, loading, error, reload, save }), [week, loading, error, reload, save]);
  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>;
}

export function usePlan() {
  const ctx = useContext(PlanContext);
  if (!ctx) throw new Error('usePlan must be used inside <PlanProvider>');
  return ctx;
}
