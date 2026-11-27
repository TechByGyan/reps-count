import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { THEMES, applyTheme, type ThemeName } from '@/theme';

const STORAGE_KEY = 'repscount.theme';

type ThemeContextValue = {
  /** The active theme. */
  name: ThemeName;
  /** Switch theme: every screen is rebuilt with the new colours, and the choice is remembered on this device. */
  setTheme: (name: ThemeName) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const isTheme = (v: unknown): v is ThemeName => typeof v === 'string' && (THEMES as string[]).includes(v);

/**
 * Loads the saved theme (this device only) before anything is drawn, so the app never flashes
 * the wrong colours. Renders nothing until then (the splash screen is still up).
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [name, setName] = useState<ThemeName | null>(null);

  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .catch(() => null)
      .then((saved) => {
        if (!live) return;
        const initial = isTheme(saved) ? saved : 'original';
        applyTheme(initial);
        setName(initial);
      });
    return () => {
      live = false;
    };
  }, []);

  const setTheme = useCallback((next: ThemeName) => {
    applyTheme(next);
    setName(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch((e) => console.warn('[theme] saving failed', e));
  }, []);

  const value = useMemo(() => (name ? { name, setTheme } : null), [name, setTheme]);
  if (!value) return null;
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useAppTheme() {
  const ctx = use(ThemeContext);
  if (!ctx) throw new Error('useAppTheme must be used inside ThemeProvider');
  return ctx;
}
