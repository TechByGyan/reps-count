import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { ChallengeProgress, ChallengeSummary } from '@/lib/challenges';
import { parseDate } from '@/lib/history';
import type { PlanDay } from '@/lib/plan';
import { askPermission, buildReminders, scheduleReminders, supported, type ReminderInput, type ReminderWorkout } from '@/lib/reminders';
import { fetchLastNote, localDate } from '@/lib/workout';
import type { Profile } from '@/providers/AuthProvider';

/** One line about the challenge the user is closest to, for the evening reminder. */
export function challengeLine(p: ChallengeProgress | null, s: ChallengeSummary | null): ReminderInput['challenge'] {
  if (!p || !s) return null;
  switch (p.info.code) {
    case 'starter_3':
      return { text: `You're ${p.value} of 3 on your 3-Day Starter challenge.`, kind: 'ever' };
    case 'perfect_week':
      return { text: `You're ${p.value} of ${p.target} for a Perfect Week.`, kind: 'weekly' };
    case 'pr_week':
      return { text: 'Beat one record this week to win PR Hunter.', kind: 'weekly' };
    default:
      return s.streak > 0
        ? { text: `You're on a ${s.streak}-workout streak. Keep it alive!`, kind: 'streak' }
        : { text: 'Start a new streak today.', kind: 'ever' };
  }
}

let asked = false;

/**
 * Keeps the phone's scheduled reminders in step with the plan: re-plans the next 7 days whenever
 * anything they mention changes, and when the app comes back to the foreground (e.g. a new day).
 */
export function useReminders(input: {
  profile: Profile | null;
  /** False until today's workout and history have loaded (nothing is scheduled before that). */
  ready: boolean;
  week: PlanDay[];
  trainedToday: boolean;
  lastTrained: string | null;
  today: ReminderWorkout;
  /** The workout after today's, when today is already trained. */
  nextDay: PlanDay | null;
  /** Known details of `nextDay` (e.g. when it's the "Up next" workout already loaded). */
  nextKnown?: Partial<ReminderWorkout> | null;
  nextPosition: string;
  challenge: ReminderInput['challenge'];
}) {
  const { profile, ready, week, trainedToday, lastTrained, today, nextDay, nextKnown, nextPosition, challenge } = input;
  const [nextNote, setNextNote] = useState<{ key: string; note: string | null } | null>(null);
  const [tick, setTick] = useState(0);
  const on = !!profile?.reminders_on;

  // Ask for permission once, the first time reminders are on and a plan exists.
  useEffect(() => {
    if (!supported || !on || !ready || asked || !week.some((d) => !d.is_rest && d.body_parts.length)) return;
    asked = true;
    askPermission().then(() => setTick((t) => t + 1)).catch(() => {});
  }, [on, ready, week]);

  // Back from the background: maybe a new day, or permission changed in phone settings.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setTick((t) => t + 1));
    return () => sub.remove();
  }, []);

  // The note for the next workout (only needed once today is trained).
  const nextParts = nextDay?.body_parts.join('|') ?? '';
  const todayStr = localDate();
  const noteKey = `${todayStr}|${nextParts}`;
  const needNote = trainedToday && !!nextParts && nextKnown?.note === undefined;
  useEffect(() => {
    if (!needNote) return;
    let live = true;
    const d = parseDate(todayStr);
    const tomorrow = localDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
    fetchLastNote(tomorrow, nextParts.split('|'))
      .then((n) => live && setNextNote({ key: noteKey, note: n?.note ?? null }))
      .catch(() => live && setNextNote({ key: noteKey, note: null }));
    return () => {
      live = false;
    };
  }, [needNote, todayStr, nextParts, noteKey]);

  const next: ReminderWorkout = nextDay
    ? {
        name: nextDay.body_parts.join(' + '),
        position: nextPosition,
        turn: nextKnown?.turn ?? null,
        note: nextKnown?.note !== undefined ? nextKnown.note : nextNote?.key === noteKey ? nextNote.note : null,
      }
    : today;
  const waitingForNote = needNote && nextNote?.key !== noteKey;

  const plan: Omit<ReminderInput, 'now'> | null =
    profile && ready && !waitingForNote
      ? {
          on,
          morning: profile.morning_time ?? '07:30',
          evening: profile.evening_time ?? '19:00',
          week,
          trainedToday,
          lastTrained,
          today,
          next,
          challenge,
        }
      : null;
  const key = plan ? `${localDate()}|${tick}|${JSON.stringify(plan)}` : null;
  const lastKey = useRef<string | null>(null);

  useEffect(() => {
    if (!key || !plan || key === lastKey.current) return;
    lastKey.current = key;
    // Small delay: a burst of changes (e.g. a set logged) re-plans once.
    const t = setTimeout(() => {
      scheduleReminders(buildReminders({ ...plan, now: new Date() })).catch((e) =>
        console.warn('[reminders] scheduling failed', e),
      );
    }, 600);
    return () => {
      clearTimeout(t);
      if (lastKey.current === key) lastKey.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` covers everything in `plan`
  }, [key]);
}
