import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { friendlyAuthError, normaliseUsername, usernameToEmail } from '@/lib/auth';
import { cancelReminders } from '@/lib/reminders';
import { supabase, supabaseConfigured } from '@/lib/supabase';

export type Profile = {
  id: string;
  username: string;
  weight_unit: 'kg' | 'lbs';
  distance_unit: 'km' | 'mi';
  sound_on: boolean;
  haptics_on: boolean;
  reminders_on: boolean;
  morning_time: string;
  evening_time: string;
  onboarded_at: string | null;
};

type AuthState = {
  /** True until we know whether someone is logged in. */
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  configured: boolean;
  signIn: (username: string, password: string) => Promise<string | undefined>;
  signUp: (username: string, password: string) => Promise<string | undefined>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  /** Change settings on the profile: shown at once, saved in the background, undone if saving fails. */
  updateProfile: (patch: ProfilePatch) => Promise<boolean>;
};

export type ProfilePatch = Partial<
  Pick<Profile, 'weight_unit' | 'distance_unit' | 'sound_on' | 'haptics_on' | 'reminders_on' | 'morning_time' | 'evening_time'>
>;

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // Nothing to wait for if the database isn't configured yet.
  const [loading, setLoading] = useState(supabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null);
      return;
    }
    // A network blip must not look like "no plan yet": retry, and keep what's on screen if it fails.
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
      if (!error) {
        setProfile((data as Profile | null) ?? null);
        return;
      }
      console.warn('[auth] loading the profile failed', error.message);
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }, []);

  useEffect(() => {
    if (!supabaseConfigured) return;
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session?.user.id);
      if (active) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      // Don't await Supabase calls inside this callback (can deadlock) — run after it returns.
      setTimeout(() => loadProfile(next?.user.id), 0);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(async (username: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password });
    return error ? friendlyAuthError(error.message, 'signin') : undefined;
  }, []);

  const signUp = useCallback(async (username: string, password: string) => {
    const { data, error } = await supabase.auth.signUp({
      email: usernameToEmail(username),
      password,
      options: { data: { username: normaliseUsername(username) } },
    });
    if (error) return friendlyAuthError(error.message, 'signup');
    // With "Confirm email" on, Supabase returns no session (and fakes success for taken names).
    if (!data.session) return friendlyAuthError('email not confirmed', 'signup');
    return undefined;
  }, []);

  const signOut = useCallback(async () => {
    // The next person on this phone shouldn't get this account's reminders.
    await cancelReminders().catch(() => {});
    await supabase.auth.signOut();
  }, []);

  const refreshProfile = useCallback(() => loadProfile(session?.user.id), [loadProfile, session?.user.id]);

  const updateProfile = useCallback(
    async (patch: ProfilePatch) => {
      const id = session?.user.id;
      if (!id) return false;
      let before: Profile | null = null;
      setProfile((p) => {
        before = p;
        return p ? { ...p, ...patch } : p;
      });
      const { error } = await supabase.from('profiles').update(patch).eq('id', id);
      if (error) {
        console.warn('[auth] saving settings failed', error);
        // Undo only what this save changed (another setting may have been saved meanwhile).
        const old = before as Profile | null;
        if (old) {
          const undo = Object.fromEntries(Object.keys(patch).map((k) => [k, old[k as keyof Profile]]));
          setProfile((p) => (p ? { ...p, ...undo } : p));
        }
        return false;
      }
      return true;
    },
    [session?.user.id],
  );

  const value = useMemo<AuthState>(
    () => ({ loading, session, profile, configured: supabaseConfigured, signIn, signUp, signOut, refreshProfile, updateProfile }),
    [loading, session, profile, signIn, signUp, signOut, refreshProfile, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
