import type * as NotificationsModule from 'expo-notifications';
import { Linking, Platform } from 'react-native';

import { WEEKDAYS } from '@/data/library';
import { parseDate } from '@/lib/history';
import { isDaySet, type PlanDay } from '@/lib/plan';
import { localDate } from '@/lib/workout';

/**
 * Workout reminders: local notifications scheduled on the phone (no server, works in Expo Go).
 *
 * The app plans the next 7 days every time something changes (a set logged, a workout finished,
 * new times in Settings). Nothing can be logged without opening the app, so the plan assumes
 * "no training from now on" — and the moment a set is logged, the app plans again. That's how the
 * evening reminder only arrives when nothing was logged, and how a missed day turns the next
 * morning's message into a friendly nudge.
 *
 * - Morning: the weekday, the workout (in plan order), and the note from last time.
 * - Evening (only if nothing logged that day): don't forget + challenge progress.
 * - Never on the plan's rest days (by weekday, e.g. Sunday).
 */

export const supported = Platform.OS === 'ios' || Platform.OS === 'android';
// Loaded on phones only: in the browser the module just warns, and nothing can be scheduled anyway.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const N: typeof NotificationsModule | null = supported ? require('expo-notifications') : null;
const CHANNEL = 'reminders';
const DAYS_AHEAD = 7;

export type ReminderWorkout = {
  /** e.g. "Back + Biceps" */
  name: string;
  /** e.g. "Workout 1 of 6" */
  position: string;
  /** e.g. "Week B: Bent Over Row + Hyperextension" */
  turn?: string | null;
  /** The note from the last time this workout was done. */
  note?: string | null;
};

export type ReminderInput = {
  now: Date;
  on: boolean;
  /** "07:30" or "07:30:00" */
  morning: string;
  evening: string;
  week: PlanDay[];
  /** At least one set logged today. */
  trainedToday: boolean;
  /** Last day with sets, before today. */
  lastTrained: string | null;
  /** What to train today (when not trained yet). */
  today: ReminderWorkout;
  /** What to train on the next training day after today. */
  next: ReminderWorkout;
  /**
   * e.g. "You're 2 of 3 on your 3-Day Starter challenge." `kind` says how long the line stays true:
   * 'weekly' until Sunday, 'streak' until a workout is missed, 'ever' always.
   */
  challenge: { text: string; kind: 'ever' | 'weekly' | 'streak' } | null;
};

export type Reminder = { id: string; at: Date; title: string; body: string; kind: 'morning' | 'evening' };

const isTrainingDay = (week: PlanDay[], d: Date) => {
  const day = week[(d.getDay() + 6) % 7];
  return !!day && isDaySet(day) && !day.is_rest;
};
const at = (d: Date, time: string) => {
  const [h, m] = time.split(':').map(Number);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h || 0, m || 0, 0, 0);
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};

/** The reminders for the next 7 days (pure, so it can be shown in Settings and tested). */
export function buildReminders(input: ReminderInput): Reminder[] {
  const { now, week } = input;
  if (!input.on || !week.some((d) => isDaySet(d) && !d.is_rest)) return [];
  const today = addDays(now, 0);
  // The last day something was (or will be counted as) trained.
  const lastActive = input.trainedToday ? today : input.lastTrained ? parseDate(input.lastTrained) : null;
  const out: Reminder[] = [];

  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = addDays(today, i);
    if (!isTrainingDay(week, day)) continue;
    if (i === 0 && input.trainedToday) continue;
    const w = i > 0 && input.trainedToday ? input.next : input.today;

    // Missed: a training day went by with nothing logged since the last workout.
    let missed = false;
    if (lastActive) {
      for (let d = addDays(lastActive, 1); d < day; d = addDays(d, 1)) {
        if (isTrainingDay(week, d)) {
          missed = true;
          break;
        }
      }
    }

    const weekday = WEEKDAYS[(day.getDay() + 6) % 7].long;
    const morningAt = at(day, input.morning);
    if (morningAt > now) {
      const parts = [
        missed ? 'Missed a session? No stress. Today is a fresh start.' : `${w.position}. Ready?`,
        w.turn ? `${w.turn}.` : '',
        w.note ? `Last note: “${clip(w.note, 110)}”` : '',
      ].filter(Boolean);
      out.push({
        id: `morning-${localDate(day)}`,
        at: morningAt,
        kind: 'morning',
        title: `${weekday}: ${w.name} 💪`,
        body: parts.join(' '),
      });
    }

    const eveningAt = at(day, input.evening);
    if (eveningAt > now && eveningAt > morningAt) {
      const c = input.challenge;
      const sameWeek = addDays(day, -((day.getDay() + 6) % 7)).getTime() === addDays(today, -((today.getDay() + 6) % 7)).getTime();
      const showChallenge = c && (c.kind === 'ever' || (c.kind === 'weekly' && sameWeek) || (c.kind === 'streak' && !missed));
      out.push({
        id: `evening-${localDate(day)}`,
        at: eveningAt,
        kind: 'evening',
        title: `Don't forget your ${w.name} session`,
        body: showChallenge ? `${c.text} One set gets you going!` : 'Even a short session counts. One set gets you going!',
      });
    }
  }
  return out;
}

// ---------- Talking to the phone --------------------------------------------

let handlerSet = false;
function setUp() {
  if (!supported || handlerSet) return;
  handlerSet = true;
  // Show reminders as a banner even while the app is open.
  N!.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export type Permission = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export async function permission(): Promise<Permission> {
  if (!supported) return 'unsupported';
  const p = await N!.getPermissionsAsync();
  if (p.granted || p.ios?.status === N!.IosAuthorizationStatus.PROVISIONAL) return 'granted';
  return p.canAskAgain === false || p.status === 'denied' ? 'denied' : 'undetermined';
}

/** Asks the phone for permission (shows the system pop-up once). */
export async function askPermission(): Promise<Permission> {
  if (!supported) return 'unsupported';
  setUp();
  // Android 13+ only shows the permission pop-up once the app has a notification channel.
  await channel();
  const now = await permission();
  if (now !== 'undetermined') return now;
  await N!.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  return permission();
}

export const openPhoneSettings = () => Linking.openSettings().catch(() => {});

/**
 * Android: our own "Workout reminders" channel (so reminders pop up). Expo Go on Android can crash
 * while creating it (it renames channels behind the scenes), so on failure reminders use Expo's
 * built-in default channel instead. Returns the channel id to use, or undefined for the default.
 */
let channelId: Promise<string | undefined> | null = null;
function channel(): Promise<string | undefined> {
  if (Platform.OS !== 'android') return Promise.resolve(undefined);
  channelId ??= N!.setNotificationChannelAsync(CHANNEL, {
    name: 'Workout reminders',
    description: "Morning and evening reminders for today's workout",
    importance: N!.AndroidImportance.HIGH,
  })
    .then(() => CHANNEL)
    .catch((e) => {
      const msg = e instanceof Error ? e.message.split(/\r?\n/)[0] : String(e);
      if (__DEV__) console.log('[reminders] using the default notification channel:', msg);
      return undefined;
    });
  return channelId;
}

/** The latest planned reminders (for Settings' preview and test button). */
let latest: Reminder[] = [];
const listeners = new Set<() => void>();
const setLatest = (list: Reminder[]) => {
  latest = list;
  listeners.forEach((l) => l());
};
export const plannedReminders = () => latest;
/** For useSyncExternalStore: called whenever the planned reminders change. */
export function subscribePlanned(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

// One change at a time, so two quick re-plans can't leave a mix of old and new reminders.
let queue: Promise<unknown> = Promise.resolve();
const serial = <T,>(job: () => Promise<T>): Promise<T> => {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
};

/** Replaces every scheduled reminder with `list`. Does nothing without permission (or on web). */
export function scheduleReminders(list: Reminder[]): Promise<void> {
  setLatest(list);
  return serial(() => schedule(list));
}

async function schedule(list: Reminder[]) {
  if (!supported) return;
  setUp();
  // Replace only our own daily reminders (a "Send me a test" one may still be on its way).
  const scheduled = await N!.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    if (/^(morning|evening)-/.test(n.identifier)) await N!.cancelScheduledNotificationAsync(n.identifier);
  }
  if (!list.length || (await permission()) !== 'granted') return;
  const channelId = await channel();
  for (const r of list) {
    await N!.scheduleNotificationAsync({
      identifier: r.id,
      content: { title: r.title, body: r.body, sound: true },
      trigger: { type: N!.SchedulableTriggerInputTypes.DATE, date: r.at, ...(channelId ? { channelId } : {}) },
    });
  }
}

/** Cancels everything (signing out, or reminders switched off). */
export function cancelReminders(): Promise<void> {
  setLatest([]);
  if (!supported) return Promise.resolve();
  return serial(() => N!.cancelAllScheduledNotificationsAsync());
}

/** Sends one reminder a few seconds from now, so the user can see what it looks like. */
export async function sendTest(r: Pick<Reminder, 'title' | 'body'>): Promise<Permission> {
  const p = await askPermission();
  if (__DEV__) console.log('[reminders] test: permission =', p);
  if (p !== 'granted') return p;
  const channelId = await channel();
  await N!.scheduleNotificationAsync({
    content: { title: r.title, body: r.body, sound: true },
    trigger: { type: N!.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, ...(channelId ? { channelId } : {}) },
  });
  if (__DEV__) console.log('[reminders] test scheduled for 5 s from now');
  return p;
}
