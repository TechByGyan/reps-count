import { parseDate, weekStart } from '@/lib/history';
import type { PlanDay } from '@/lib/plan';
import { supabase } from '@/lib/supabase';
import { localDate } from '@/lib/workout';

/**
 * Challenges and streaks, worked out from the workout history (so editing History keeps them right).
 * The `challenges` table is only a ledger of badges already shown, so each badge celebrates once.
 *
 * - A "workout" is a day with at least one logged set.
 * - Streak: workouts in a row. The plan goes in order rather than by weekday, so up to as many days
 *   off in a row as the plan has rest days (at least 1) don't break it.
 */

export type ChallengeCode = 'starter_3' | 'streak_7' | 'days_30' | 'perfect_week' | 'pr_week';

/** One trained day: its date (YYYY-MM-DD) and how many PR sets it had. */
export type TrainingDay = { date: string; prs: number };

/** A badge earned once. `period` tells repeats apart (streak start / week's Monday); `on` = date won. */
export type Earned = { code: ChallengeCode; period: string; on: string };

export type ChallengeInfo = {
  code: ChallengeCode;
  title: string;
  body: string;
  icon: 'trophy' | 'flame' | 'medal' | 'calendar' | 'trending-up';
  tone: 'gold' | 'warning' | 'violet' | 'cyan' | 'pink';
  sticker: 'flex' | 'roar' | 'proud' | 'thumbs' | 'pr';
};

export const CHALLENGES: Record<ChallengeCode, ChallengeInfo> = {
  starter_3: {
    code: 'starter_3',
    title: '3-Day Starter',
    body: 'Complete your first 3 planned workouts',
    icon: 'trophy',
    tone: 'gold',
    sticker: 'flex',
  },
  perfect_week: {
    code: 'perfect_week',
    title: 'Perfect Week',
    body: 'Hit every planned workout this week',
    icon: 'calendar',
    tone: 'cyan',
    sticker: 'thumbs',
  },
  pr_week: {
    code: 'pr_week',
    title: 'PR Hunter',
    body: 'Beat one personal record this week',
    icon: 'trending-up',
    tone: 'pink',
    sticker: 'pr',
  },
  streak_7: {
    code: 'streak_7',
    title: '7-Day Streak',
    body: '7 planned workouts in a row',
    icon: 'flame',
    tone: 'warning',
    sticker: 'roar',
  },
  days_30: {
    code: 'days_30',
    title: '30-Day Warrior',
    body: '30 planned workouts in a row',
    icon: 'medal',
    tone: 'violet',
    sticker: 'proud',
  },
};

/** Live progress for one challenge card. */
export type ChallengeProgress = {
  info: ChallengeInfo;
  value: number;
  target: number;
  /** Done for now: ever (starter), this week (weekly ones), or the current streak reached the target. */
  done: boolean;
  /** Locked until the starter challenge is done. */
  locked: boolean;
  /** Can't be done this time round any more (e.g. Perfect Week with too few days left). */
  outOfReach: boolean;
  /** How many times it was earned, and the latest date. */
  times: number;
  lastOn: string | null;
};

export type ChallengeSummary = {
  streak: number;
  bestStreak: number;
  /** Workouts this week (Monday–Sunday). */
  thisWeek: number;
  /** Workouts ever. */
  total: number;
  /** Workout days in the plan (7 minus rest days). */
  trainingDays: number;
  /** Rest days in the plan = days off in a row a streak survives. */
  restDays: number;
  prsThisWeek: number;
  /** The last trained day before today (YYYY-MM-DD). */
  lastTrained: string | null;
  earned: Earned[];
  challenges: Record<ChallengeCode, ChallengeProgress>;
};

const DAY_MS = 86_400_000;
const dayNumber = (d: Date) => Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / DAY_MS);
const keyOf = (e: { code: string; period: string }) => `${e.code}|${e.period}`;

/** Every trained day with its PR count. */
export async function fetchTrainingDays(): Promise<TrainingDay[]> {
  const { data, error } = await supabase
    .from('workouts')
    .select('workout_date, set_logs(count), prs:set_logs(count)')
    .eq('prs.is_pr', true)
    .order('workout_date', { ascending: true })
    .limit(5000);
  if (error) throw error;
  const out: TrainingDay[] = [];
  for (const row of data ?? []) {
    const count = (row.set_logs as { count: number }[] | null)?.[0]?.count ?? 0;
    const prs = (row.prs as { count: number }[] | null)?.[0]?.count ?? 0;
    if (count > 0) out.push({ date: row.workout_date as string, prs });
  }
  return out;
}

export function computeChallenges(input: TrainingDay[], week: PlanDay[], today = new Date()): ChallengeSummary {
  const restDays = Math.max(1, week.filter((d) => d.is_rest || d.body_parts.length === 0).length);
  const trainingDays = week.length ? week.filter((d) => !d.is_rest && d.body_parts.length > 0).length : 0;
  const maxGap = restDays + 1; // days between two workouts, e.g. Sat → Mon = 2
  const todayN = dayNumber(today);

  // One entry per date, oldest first, nothing in the future.
  const byDate = new Map<string, number>();
  for (const d of input) byDate.set(d.date, (byDate.get(d.date) ?? 0) + d.prs);
  const days = [...byDate.entries()]
    .map(([date, prs]) => ({ date, prs, n: dayNumber(parseDate(date)) }))
    .filter((d) => d.n <= todayN)
    .sort((a, b) => a.n - b.n);

  const earned: Earned[] = [];

  // Runs of workouts in a row.
  const runs: (typeof days)[] = [];
  for (const d of days) {
    const run = runs[runs.length - 1];
    if (run && d.n - run[run.length - 1].n <= maxGap) run.push(d);
    else runs.push([d]);
  }
  const last = runs[runs.length - 1];
  const streak = last && todayN - last[last.length - 1].n <= maxGap ? last.length : 0;
  const bestStreak = runs.reduce((m, r) => Math.max(m, r.length), 0);

  const starterOn = days.length >= 3 ? days[2].date : null;
  if (starterOn) earned.push({ code: 'starter_3', period: days[0].date, on: starterOn });
  const unlocked = !!starterOn;

  if (unlocked) {
    // Ongoing challenges unlock with the starter, so only wins from then on count.
    const after = (e: Earned) => e.on >= starterOn;
    const push = (e: Earned) => after(e) && earned.push(e);
    for (const run of runs) {
      if (run.length >= 7) push({ code: 'streak_7', period: run[0].date, on: run[6].date });
      if (run.length >= 30) push({ code: 'days_30', period: run[0].date, on: run[29].date });
    }
    // Weekly ones, Monday–Sunday.
    const weeks = new Map<string, typeof days>();
    for (const d of days) {
      const monday = weekStart(parseDate(d.date));
      weeks.set(monday, [...(weeks.get(monday) ?? []), d]);
    }
    for (const [monday, list] of weeks) {
      if (trainingDays > 0 && list.length >= trainingDays) {
        push({ code: 'perfect_week', period: monday, on: list[trainingDays - 1].date });
      }
      const firstPr = list.find((d) => d.prs > 0 && d.date >= starterOn);
      if (firstPr) push({ code: 'pr_week', period: monday, on: firstPr.date });
    }
  }

  const thisMonday = weekStart(today);
  const thisWeekDays = days.filter((d) => weekStart(parseDate(d.date)) === thisMonday);
  const thisWeek = thisWeekDays.length;
  const prsThisWeek = thisWeekDays.reduce((s, d) => s + d.prs, 0);
  // Days still free this week (Sunday is the last), not counting today if it's already trained.
  const isoDay = ((today.getDay() + 6) % 7) + 1;
  const trainedToday = days.some((d) => d.n === todayN);
  const daysLeft = 7 - isoDay + (trainedToday ? 0 : 1);

  const made = (code: ChallengeCode, value: number, target: number, done: boolean, outOfReach = false): ChallengeProgress => {
    const mine = earned.filter((e) => e.code === code);
    return {
      info: CHALLENGES[code],
      value: Math.min(value, target),
      target,
      done,
      locked: code !== 'starter_3' && !unlocked,
      outOfReach: !done && outOfReach,
      times: mine.length,
      lastOn: mine.length ? mine.reduce((a, e) => (e.on > a ? e.on : a), mine[0].on) : null,
    };
  };

  return {
    streak,
    bestStreak,
    thisWeek,
    total: days.length,
    trainingDays,
    restDays,
    prsThisWeek,
    lastTrained: [...days].reverse().find((d) => d.n < todayN)?.date ?? null,
    earned,
    challenges: {
      starter_3: made('starter_3', days.length, 3, unlocked),
      perfect_week: made(
        'perfect_week',
        thisWeek,
        Math.max(1, trainingDays),
        trainingDays > 0 && thisWeek >= trainingDays,
        trainingDays - thisWeek > daysLeft,
      ),
      pr_week: made('pr_week', prsThisWeek > 0 ? 1 : 0, 1, prsThisWeek > 0),
      streak_7: made('streak_7', streak, 7, streak >= 7),
      days_30: made('days_30', streak, 30, streak >= 30),
    },
  };
}

/**
 * The challenge to show on Today, so there's always something unfinished: the starter until it's
 * done, then whichever open challenge is closest to done.
 */
export function focusChallenge(s: ChallengeSummary): ChallengeProgress {
  const c = s.challenges;
  if (!c.starter_3.done) return c.starter_3;
  const open = [c.perfect_week, c.pr_week, c.streak_7, c.days_30].filter((p) => !p.done && !p.outOfReach);
  if (!open.length) return c.days_30;
  return open.reduce((best, p) => (p.value / p.target > best.value / best.target ? p : best));
}

// ---------- Ledger of badges already shown ---------------------------------

export async function fetchLedger(): Promise<Set<string>> {
  const { data, error } = await supabase.from('challenges').select('code, period_start').limit(5000);
  if (error) throw error;
  return new Set((data ?? []).map((r) => keyOf({ code: r.code as string, period: r.period_start as string })));
}

const TARGETS: Record<ChallengeCode, number> = { starter_3: 3, streak_7: 7, days_30: 30, perfect_week: 7, pr_week: 1 };

/** Marks badges as shown (safe to repeat). */
export async function recordEarned(list: Earned[]): Promise<void> {
  if (!list.length) return;
  const rows = list.map((e) => ({
    code: e.code,
    period_start: e.period,
    progress: TARGETS[e.code],
    target: TARGETS[e.code],
    completed_at: new Date(`${e.on}T12:00:00`).toISOString(),
  }));
  const { error } = await supabase
    .from('challenges')
    .upsert(rows, { onConflict: 'user_id,code,period_start', ignoreDuplicates: true });
  if (error) throw error;
}

/**
 * Badges still to celebrate. Badges are only won by logging today, so only those won TODAY
 * celebrate; anything older that isn't in the ledger yet (history from before challenges existed,
 * or a badge that moved because History was edited) is recorded quietly.
 */
export function splitNew(earned: Earned[], ledger: Set<string>, today = new Date()) {
  const missing = earned.filter((e) => !ledger.has(keyOf(e)));
  const todayStr = localDate(today);
  return { quiet: missing.filter((e) => e.on < todayStr), celebrate: missing.filter((e) => e.on >= todayStr) };
}

export const earnedKey = keyOf;
