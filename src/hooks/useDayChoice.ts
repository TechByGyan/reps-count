import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/providers/AuthProvider';

/**
 * A choice that lasts for one day on this device (e.g. "train Back today instead", "Week B today"),
 * so it survives closing or reloading the app. It's forgotten the next day.
 */
export function useDayChoice<T extends string | number>(name: string, date: string): [T | null, (value: T) => void] {
  const { session } = useAuth();
  const key = session ? `reps-count:${name}:${session.user.id}` : null;
  const [stored, setStored] = useState<{ key: string; date: string; value: T } | null>(null);

  useEffect(() => {
    if (!key) return;
    let live = true;
    AsyncStorage.getItem(key)
      .then((raw) => {
        if (!live || !raw) return;
        const saved = JSON.parse(raw) as { date: string; value: T };
        setStored({ key, ...saved });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key]);

  const set = useCallback(
    (value: T) => {
      if (!key) return;
      setStored({ key, date, value });
      AsyncStorage.setItem(key, JSON.stringify({ date, value })).catch(() => {});
    },
    [key, date],
  );

  const value = stored && stored.key === key && stored.date === date ? stored.value : null;
  return [value, set];
}
