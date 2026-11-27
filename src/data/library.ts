import type { IconName } from '@/components/ui';

export type ExerciseKind = 'weight_reps' | 'bodyweight' | 'time' | 'cardio';

export const KIND_LABEL: Record<ExerciseKind, string> = {
  weight_reps: 'Weight + reps',
  bodyweight: 'Bodyweight',
  time: 'Time',
  cardio: 'Cardio',
};

export const KIND_ICON: Record<ExerciseKind, IconName> = {
  weight_reps: 'barbell',
  bodyweight: 'body',
  time: 'timer',
  cardio: 'bicycle',
};

/** Body parts offered as quick picks. Users can also type their own. */
export const BODY_PARTS = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Arms',
  'Legs',
  'Glutes',
  'Hamstrings',
  'Calves',
  'Abs',
  'Forearms',
  'Cardio',
  'Full Body',
] as const;

type Suggestion = { name: string; kind: ExerciseKind };

const w = (name: string): Suggestion => ({ name, kind: 'weight_reps' });
const bw = (name: string): Suggestion => ({ name, kind: 'bodyweight' });
const t = (name: string): Suggestion => ({ name, kind: 'time' });
const c = (name: string): Suggestion => ({ name, kind: 'cardio' });

/** Common exercises per body part — shown as one-tap suggestions. */
export const SUGGESTIONS: Record<string, Suggestion[]> = {
  Chest: [
    w('Bench Press'),
    w('Incline Dumbbell Press'),
    w('Smith Flat Bench Press'),
    w('High-to-Low Cable Fly'),
    w('Pec Deck Fly'),
    w('Cable Fly'),
    w('Chest Press Machine'),
    bw('Push-ups'),
    bw('Dips'),
    w('Weighted Dips'),
  ],
  Back: [
    w('Deadlift'),
    bw('Pull-ups'),
    w('Weighted Pull-ups'),
    bw('Chin-ups'),
    w('Lat Pulldown'),
    w('Seated Cable Row'),
    w('Bent Over Row'),
    w('One-Arm Dumbbell Row'),
    w('T-Bar Row'),
    w('Face Pull'),
    w('Hyperextension'),
  ],
  Shoulders: [
    w('Overhead Press'),
    w('Lateral Raise'),
    w('Single-Arm Lateral Raise'),
    w('Rear Delt Fly'),
    w('Face Pull'),
    w('Arnold Press'),
  ],
  Biceps: [
    w('Incline Dumbbell Curl'),
    w('Hammer Curl'),
    w('EZ Bar Curl'),
    w('Preacher Curl'),
    w('Barbell Curl'),
    w('Cable Curl'),
    bw('Chin-ups'),
  ],
  Triceps: [
    w('Rod Pushdown'),
    w('Single-Arm Pushdown'),
    w('Cable Overhead Extension'),
    w('EZ Bar Skull Crusher'),
    w('Tricep Pushdown'),
    bw('Dips'),
    w('Close-Grip Bench Press'),
  ],
  Arms: [
    w('EZ Bar Curl'),
    w('Preacher Curl'),
    w('Hammer Curl'),
    w('EZ Bar Skull Crusher'),
    w('Single-Arm Pushdown'),
    w('Forearm Dumbbell Curl'),
    bw('Chin-ups'),
  ],
  Legs: [
    w('Squat'),
    w('Leg Press'),
    w('Romanian Deadlift'),
    w('Leg Extension'),
    w('Leg Curl'),
    w('Calf Raise on Leg Press'),
    w('Walking Lunges'),
  ],
  Glutes: [w('Hip Thrust'), w('Bulgarian Split Squat'), w('Cable Kickback'), w('Glute Bridge')],
  Hamstrings: [w('Romanian Deadlift'), w('Leg Curl'), w('Good Morning'), bw('Nordic Curl')],
  Calves: [w('Calf Raise on Leg Press'), w('Standing Calf Raise'), w('Seated Calf Raise')],
  Abs: [
    w('Leg Raise'),
    w('Cable Crunch'),
    bw('Russian Twist'),
    bw('Ab Roller'),
    t('Side Plank'),
    t('Plank'),
    bw('Hanging Leg Raise'),
    bw('Crunches'),
  ],
  Forearms: [w('Forearm Dumbbell Curl'), w('Wrist Curl'), t('Dead Hang'), t("Farmer's Carry")],
  Cardio: [c('Treadmill'), c('Cycling'), c('Rowing'), c('Stair Climber'), t('Jump Rope')],
  'Full Body': [bw('Burpees'), w('Kettlebell Swing'), w('Clean and Press'), t('Battle Ropes')],
};

export function suggestionsFor(bodyParts: string[]): Suggestion[] {
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  for (const part of bodyParts) {
    for (const s of SUGGESTIONS[part] ?? []) {
      if (!seen.has(s.name)) {
        seen.add(s.name);
        out.push(s);
      }
    }
  }
  return out;
}

export const WEEKDAYS = [
  { n: 1, short: 'Mon', long: 'Monday' },
  { n: 2, short: 'Tue', long: 'Tuesday' },
  { n: 3, short: 'Wed', long: 'Wednesday' },
  { n: 4, short: 'Thu', long: 'Thursday' },
  { n: 5, short: 'Fri', long: 'Friday' },
  { n: 6, short: 'Sat', long: 'Saturday' },
  { n: 7, short: 'Sun', long: 'Sunday' },
] as const;

/** ISO weekday for a date: 1 = Monday … 7 = Sunday. */
export function isoWeekday(d = new Date()) {
  return ((d.getDay() + 6) % 7) + 1;
}
