/**
 * Loads Gyan's real workout log (26 Oct – 26 Nov 2026) into the app for testing.
 *
 *   node scripts/seed-real-data.mjs
 *
 * - Creates the account from .env (APP_USERNAME / APP_PASSWORD), or signs in if it exists.
 * - Sets weights to show in lbs.
 * - Builds the weekly template (plan) from the latest session of each workout.
 *   Back day alternates: Week A = Deadlift, Week B = Bent Over Row + Hyperextension.
 * - Replaces this account's workouts with the history below (safe to run again).
 *
 * Weights are written as k(kg, reps) or l(lbs, reps) exactly as logged; the database
 * stores kg and the app shows lbs. One plate = 45 lbs (Leg press: 3 each side = 270 lbs,
 * Calf raises: 2 each side = 180 lbs).
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

// ---------- env -------------------------------------------------------------
function readEnv(file) {
  try {
    const out = {};
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) out[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
    }
    return out;
  } catch {
    return {};
  }
}
const env = { ...readEnv('.env.local'), ...readEnv('.env') };
const { EXPO_PUBLIC_SUPABASE_URL: url, EXPO_PUBLIC_SUPABASE_KEY: key, APP_USERNAME, APP_PASSWORD } = env;
if (!url || !key || !APP_USERNAME || !APP_PASSWORD) throw new Error('Missing values in .env / .env.local');

// Same rules as src/lib/auth.ts
const normalise = (u) => u.trim().replace(/\s+/g, ' ').toLowerCase();
const toEmail = (u) => `${normalise(u).replace(/ /g, '.')}@users.repcount.app`;

// ---------- data helpers ------------------------------------------------------
const KG_PER_LB = 0.45359237;
const round2 = (n) => Math.round(n * 100) / 100;
// kg values are shown as whole lbs (20 kg -> 44 lbs), as the user chose on 24 Nov.
const k = (kg, reps) => ({ weight_kg: round2(Math.round(kg / KG_PER_LB) * KG_PER_LB), reps });
const l = (lbs, reps) => ({ weight_kg: round2(lbs * KG_PER_LB), reps });
const times = (n, set) => Array.from({ length: n }, () => ({ ...set }));
/** Weight + reps exercise. */
const W = (name, sets) => ({ name, kind: 'weight_reps', sets });
/** Bodyweight reps. */
const B = (name, reps) => ({ name, kind: 'bodyweight', sets: reps.map((r) => ({ reps: r })) });
/** Timed holds (seconds). */
const T = (name, secs) => ({ name, kind: 'time', sets: secs.map((s) => ({ seconds: s })) });

const BACK = ['Back', 'Biceps'];
const CHEST = ['Chest', 'Triceps'];
const LEGS = ['Legs'];
const SHOULDERS = ['Shoulders', 'Abs'];
const UPPER = ['Chest', 'Back', 'Shoulders'];
const ARMS = ['Arms', 'Abs'];

// ---------- history (as logged) ----------------------------------------------
const history = [
  { date: '2026-10-26', parts: BACK, exercises: [
    B('Pull-ups', [13, 10, 6]),
    W('Deadlift', [k(100, 1), k(80, 8), k(80, 8)]),
    W('Lat Pulldown', [k(40, 15), k(40, 12), k(40, 8)]),
    W('Seated Cable Row', [k(40, 12), k(40, 12), k(40, 9)]),
    W('Face Pull', [k(45, 15), k(45, 12), k(45, 12)]),
    W('Incline Dumbbell Curl', [l(17.5, 12), l(17.5, 10), l(17.5, 10)]),
    W('Hammer Curl', times(3, l(25, 12))),
  ] },
  { date: '2026-10-27', parts: CHEST, exercises: [
    B('Push-ups', [30]),
    W('Incline Dumbbell Press', [l(55, 10), l(50, 9), l(50, 8)]),
    W('High-to-Low Cable Fly', [k(25, 12), k(25, 12), k(25, 8)]),
    W('Pec Deck Fly', [l(50, 9), l(40, 12), l(40, 7)]),
    B('Dips', [12]),
    W('Cable Overhead Extension', [l(50, 15), l(60, 12), l(60, 12)]),
    W('Rod Pushdown', [l(90, 11), l(80, 10), l(80, 10)]),
  ] },
  { date: '2026-10-28', parts: LEGS, exercises: [
    W('Squat', [k(90, 2), k(80, 4), k(80, 4)]),
    W('Romanian Deadlift', [l(50, 12), l(50, 8), l(50, 8)]),
    W('Leg Press', [l(270, 8), l(270, 8)]),
    W('Leg Curl', [l(40, 8), l(40, 6), l(40, 7)]),
    W('Leg Extension', times(3, k(40, 10))),
    W('Calf Raise on Leg Press', times(3, l(180, 12))),
  ] },
  { date: '2026-10-29', parts: SHOULDERS, exercises: [
    B('Dips', [15]),
    W('Overhead Press', [l(50, 12), l(50, 8), l(50, 8)]),
    W('Lateral Raise', [l(17.5, 13), l(17.5, 12), l(17.5, 12), l(17.5, 12)]),
    W('Rear Delt Fly', [l(40, 15), l(40, 12), l(40, 12)]),
    W('Arnold Press', [l(25, 12), l(25, 8)]),
    W('Leg Raise', [k(1, 14), k(1, 12), k(1, 8)]),
    W('Cable Crunch', [k(45, 15), k(45, 12), k(45, 12)]),
    B('Russian Twist', [12, 8, 8]),
    T('Side Plank', [30, 45, 45]),
  ] },
  { date: '2026-10-30', parts: UPPER, exercises: [
    W('Weighted Pull-ups', [l(35, 6), l(35, 6), l(36, 6)]),
    W('Smith Flat Bench Press', [l(50, 14), l(50, 12), l(50, 10)]),
    W('One-Arm Dumbbell Row', [l(45, 15), l(45, 15), l(45, 10)]),
    W('Weighted Dips', [l(25, 8), l(25, 7), l(25, 6)]),
    W('Single-Arm Lateral Raise', times(3, l(20, 12))),
  ] },
  { date: '2026-10-31', parts: ARMS, exercises: [
    B('Chin-ups', [7]),
    W('EZ Bar Curl', [l(30, 12), l(30, 12), l(30, 8)]),
    W('EZ Bar Skull Crusher', times(3, l(20, 12))),
    W('Preacher Curl', [k(10, 12), k(10, 12), k(10, 9)]),
    W('Single-Arm Pushdown', [k(10, 16), k(15, 12), k(15, 8)]),
    W('Forearm Dumbbell Curl', [l(25, 20), l(25, 16), l(25, 18)]),
    B('Ab Roller', [18, 15, 15]),
    W('Leg Raise', [k(1, 15), k(1, 12), k(1, 10)]),
  ] },
  { date: '2026-11-02', parts: BACK, exercises: [
    B('Pull-ups', [13, 10, 8]),
    W('Bent Over Row', [l(70, 10), l(70, 9), l(70, 9)]),
    W('Lat Pulldown', [k(45, 12), k(45, 8), k(40, 8)]),
    W('Seated Cable Row', [k(35, 9), k(35, 7), k(35, 9)]),
    W('Face Pull', times(3, k(40, 12))),
    W('Incline Dumbbell Curl', [l(17.5, 13), l(17.5, 13), l(17.5, 12)]),
    W('Hammer Curl', [l(30, 9), l(30, 6), l(30, 9)]),
    W('Hyperextension', times(3, l(35, 12))),
  ] },
  { date: '2026-11-03', parts: CHEST, note: 'Focus on High to low cable fly.', exercises: [
    B('Push-ups', [35]),
    // Set 1 was 55 lbs with a spot and no rep count, so only sets 2 and 3 are logged.
    W('Incline Dumbbell Press', [null, l(55, 9), l(55, 7)]),
    W('High-to-Low Cable Fly', [k(20, 15), k(20, 12), k(20, 12)]),
    W('Pec Deck Fly', times(3, l(40, 12))),
    B('Dips', [10]),
    W('Cable Overhead Extension', [l(60, 15), l(60, 12), l(60, 12)]),
    W('Rod Pushdown', [l(90, 12), l(90, 9), l(90, 9)]),
  ] },
  { date: '2026-11-04', parts: LEGS, note: 'Focus on Squats more', exercises: [
    W('Squat', [k(90, 2), k(80, 5), k(80, 1), k(60, 12), k(60, 12)]),
    W('Romanian Deadlift', [l(55, 10), l(55, 8), l(55, 8)]),
    W('Leg Press', [l(270, 10), l(270, 10)]),
    W('Leg Curl', [l(40, 12), l(40, 9), l(40, 6)]),
    W('Leg Extension', [k(45, 10), k(45, 10), k(45, 9)]),
    W('Calf Raise on Leg Press', [l(180, 15), l(180, 13), l(180, 13)]),
  ] },
  { date: '2026-11-05', parts: SHOULDERS, exercises: [
    B('Dips', [20]),
    W('Overhead Press', [l(50, 6), l(45, 7), l(45, 12)]),
    W('Lateral Raise', [l(25, 8), l(25, 7), l(25, 8), l(25, 10)]),
    W('Rear Delt Fly', times(3, l(45, 12))),
    W('Arnold Press', [l(25, 13), l(25, 13)]),
    W('Leg Raise', [k(2, 14), k(2, 11), k(2, 10)]),
    W('Cable Crunch', [k(50, 15), k(50, 13), k(50, 12)]),
    B('Russian Twist', [13, 7, 7]),
    T('Side Plank', [50, 50, 50]),
  ] },
  { date: '2026-11-06', parts: UPPER, exercises: [
    W('Weighted Pull-ups', [l(35, 6), l(35, 6), l(36, 3)]),
    W('Smith Flat Bench Press', [l(55, 9), l(55, 5), l(50, 12)]),
    W('One-Arm Dumbbell Row', [l(50, 13), l(50, 12), l(50, 12)]),
    W('Weighted Dips', [l(25, 8), l(25, 8), l(25, 7)]),
    W('Single-Arm Lateral Raise', [l(20, 15), l(20, 14), l(20, 13)]),
  ] },
  { date: '2026-11-07', parts: ARMS, exercises: [
    B('Chin-ups', [10]),
    W('EZ Bar Curl', [l(30, 13), l(30, 8), l(30, 9)]),
    W('EZ Bar Skull Crusher', [l(30, 10), l(20, 12), l(20, 12)]),
    W('Preacher Curl', [k(10, 12), k(10, 12), k(10, 10)]),
    W('Single-Arm Pushdown', [k(15, 13), k(15, 12), k(15, 12)]),
    W('Forearm Dumbbell Curl', [l(30, 16), l(30, 12), l(30, 12)]),
    B('Ab Roller', [18, 20, 15]),
    W('Leg Raise', [k(2, 13), k(2, 12), k(2, 10)]),
  ] },
  { date: '2026-11-09', parts: BACK, note: 'Focus on getting good reps in deadlift top set', exercises: [
    B('Pull-ups', [15, 12, 8]),
    W('Deadlift', [k(100, 2), k(80, 10), k(80, 12)]),
    W('Lat Pulldown', [k(40, 13), k(40, 12), k(40, 9)]),
    W('Seated Cable Row', [k(35, 12), k(35, 10), k(35, 12)]),
    W('Face Pull', [k(45, 13), k(45, 12), k(45, 13)]),
    W('Incline Dumbbell Curl', [l(25, 6), l(17.5, 13), l(17.5, 15)]),
    W('Hammer Curl', [l(30, 7), l(30, 6), l(30, 9)]),
  ] },
  { date: '2026-11-12', parts: CHEST, note: 'Focus on High to low cable fly.', exercises: [
    B('Push-ups', [40]),
    W('Incline Dumbbell Press', [l(55, 12), l(55, 10), l(55, 9)]),
    W('High-to-Low Cable Fly', [k(20, 14), k(20, 13), k(20, 12)]),
    W('Pec Deck Fly', [l(50, 8), l(40, 9), l(40, 11)]),
    B('Dips', [10]),
    W('Cable Overhead Extension', [l(77, 9), l(66, 9), l(66, 12)]),
    W('Rod Pushdown', [l(99, 13), l(99, 12), l(99, 12)]),
  ] },
  { date: '2026-11-13', parts: LEGS, note: 'Very bad on squats', exercises: [
    W('Squat', [k(80, 5), k(80, 3), k(60, 12), k(70, 4)]),
    W('Romanian Deadlift', [l(55, 8), l(55, 12), l(55, 7)]),
    W('Leg Press', [l(270, 10), l(270, 10)]),
    W('Leg Curl', [l(40, 15), l(40, 12), l(40, 9)]),
    W('Leg Extension', times(3, k(45, 10))),
    W('Calf Raise on Leg Press', times(3, l(180, 15))),
  ] },
  { date: '2026-11-14', parts: SHOULDERS, exercises: [
    B('Dips', [10]),
    W('Overhead Press', [l(50, 5), l(45, 10), l(45, 10)]),
    W('Lateral Raise', [l(25, 10), l(25, 10), l(25, 8), l(25, 8)]),
    W('Rear Delt Fly', [l(60, 12), l(60, 10), l(60, 8)]),
    W('Arnold Press', [l(30, 12), l(30, 10)]),
    W('Leg Raise', [k(2, 16), k(2, 12), k(2, 10)]),
    W('Cable Crunch', [k(50, 18), k(55, 10), k(55, 10)]),
    B('Russian Twist', [13, 7, 7]),
    T('Side Plank', [50, 50, 50]),
  ] },
  { date: '2026-11-16', parts: BACK, exercises: [
    B('Pull-ups', [15, 10, 7]),
    W('Bent Over Row', [l(70, 12), l(70, 8), l(70, 8)]),
    W('Lat Pulldown', [k(40, 13), k(40, 10), k(40, 10)]),
    W('Seated Cable Row', times(3, k(35, 12))),
    W('Face Pull', times(3, k(45, 13))),
    W('Incline Dumbbell Curl', times(3, l(17.5, 13))),
    // Set 3 had no reps written down.
    W('Hammer Curl', [l(30, 9), l(30, 6)]),
    W('Hyperextension', times(3, l(45, 12))),
  ] },
  { date: '2026-11-18', parts: CHEST, exercises: [
    B('Push-ups', [50]),
    W('Incline Dumbbell Press', [l(55, 10), l(55, 8), l(55, 6)]),
    W('High-to-Low Cable Fly', [k(20, 15), k(20, 16), k(20, 16)]),
    W('Pec Deck Fly', [l(40, 9), l(40, 12), l(40, 10)]),
    B('Dips', [7]),
    W('Cable Overhead Extension', [l(66, 10), l(66, 12), l(66, 7)]),
    W('Rod Pushdown', [l(99, 12), l(99, 13), l(99, 12)]),
  ] },
  { date: '2026-11-19', parts: LEGS, exercises: [
    W('Squat', times(3, k(70, 12))),
    W('Romanian Deadlift', times(3, l(55, 12))),
    W('Leg Press', [l(270, 8), l(270, 10)]),
    W('Leg Curl', [l(40, 15), l(40, 12), l(40, 12)]),
    W('Leg Extension', [k(45, 11), k(45, 10), k(45, 8)]),
    W('Calf Raise on Leg Press', [l(180, 12), l(180, 13), l(180, 15)]),
  ] },
  { date: '2026-11-20', parts: SHOULDERS, exercises: [
    B('Dips', [10]),
    W('Overhead Press', [l(50, 12), l(50, 10), l(50, 8)]),
    W('Lateral Raise', [l(25, 10), l(25, 11), l(25, 6), l(17.5, 15)]),
    W('Rear Delt Fly', [l(60, 12), l(60, 10), l(60, 8)]),
    W('Arnold Press', [l(30, 10), l(30, 8)]),
    W('Leg Raise', [k(2, 16), k(2, 12), k(2, 10)]),
    W('Cable Crunch', [k(55, 12), k(55, 9), k(55, 8)]),
    B('Russian Twist', [13, 7, 7]),
    // Side plank: nothing written down this day.
  ] },
  { date: '2026-11-21', parts: ARMS, exercises: [
    B('Chin-ups', [11]),
    W('EZ Bar Curl', [l(30, 13), l(30, 9), l(30, 8)]),
    W('EZ Bar Skull Crusher', [l(30, 12), l(30, 13), l(30, 12)]),
    W('Preacher Curl', [k(10, 13), k(10, 10), k(10, 8)]),
    W('Single-Arm Pushdown', [k(15, 14), k(15, 12), k(15, 8)]),
    W('Forearm Dumbbell Curl', [l(30, 18), l(30, 16), l(30, 1)]),
    B('Ab Roller', [18, 18, 18]),
    W('Leg Raise', [k(2, 12), k(2, 11), k(2, 10)]),
  ] },  { date: '2026-11-23', parts: BACK, exercises: [
    B('Pull-ups', [16, 10, 8]),
    W('Deadlift', [k(100, 2), k(80, 5), k(80, 3)]),
    W('Lat Pulldown', [k(40, 15), k(45, 10), k(45, 7)]),
    W('Seated Cable Row', [k(40, 7), k(35, 9), k(35, 7)]),
    W('Face Pull', [k(50, 12), k(50, 13), k(50, 10)]),
    W('Incline Dumbbell Curl', [l(17.5, 12), l(17.5, 9), l(17.5, 7)]),
    // Sets 2 and 3 had no reps written down.
    W('Hammer Curl', [l(25, 13)]),
  ] },
  { date: '2026-11-24', parts: CHEST, exercises: [
    B('Push-ups', [40]),
    W('Incline Dumbbell Press', [l(55, 9), l(45, 12), l(45, 12)]),
    W('High-to-Low Cable Fly', [k(25, 12), k(25, 9), k(25, 10)]),
    W('Pec Deck Fly', times(3, l(40, 12))),
    B('Dips', [10]),
    W('Cable Overhead Extension', [l(70, 12), l(70, 12), l(70, 7)]),
    W('Rod Pushdown', [l(110, 9), l(110, 7), l(99, 5)]),
  ] },
  { date: '2026-11-25', parts: LEGS, exercises: [
    W('Squat', [k(75, 12), k(75, 8), k(75, 3)]),
    W('Romanian Deadlift', [l(55, 13), l(55, 12), l(55, 9)]),
    W('Leg Press', [l(315, 6), l(315, 4)]), // 3.5 plates each side
    W('Leg Curl', [l(55, 13), l(55, 9), l(55, 8)]),
    W('Leg Extension', [k(45, 12), k(45, 9), k(45, 8)]),
    W('Calf Raise on Leg Press', [l(180, 12), l(180, 13), l(180, 15)]),
  ] },
  { date: '2026-11-26', parts: SHOULDERS, exercises: [
    B('Dips', [15]),
    W('Overhead Press', [l(45, 10), l(45, 9), l(45, 8)]),
    W('Lateral Raise', [l(25, 12), l(25, 9), l(25, 8), l(17.5, 15)]),
    W('Rear Delt Fly', [l(60, 13), l(60, 10), l(60, 9)]),
    W('Arnold Press', [l(30, 10), l(30, 8)]),
    W('Leg Raise', [k(2, 15), k(2, 12), k(2, 10)]),
    W('Cable Crunch', [k(55, 15), k(55, 12), k(55, 13)]),
    B('Russian Twist', [13, 7, 7]),
    T('Side Plank', [70, 70, 60]), // each side
  ] },
];

// ---------- weekly template ---------------------------------------------------
const sessionOn = (date) => history.find((h) => h.date === date);
const latest = (date, name) => sessionOn(date).exercises.find((e) => e.name === name);

/** Template exercise from a logged one (skipping sets with no data). */
const fromLog = (ex, extra = {}) => ({ name: ex.name, kind: ex.kind, sets: ex.sets.filter(Boolean), ...extra });

const plan = [
  { weekday: 1, parts: BACK, exercises: [
    fromLog(latest('2026-11-16', 'Pull-ups')),
    fromLog(latest('2026-11-09', 'Deadlift'), { rotation: 'A' }),
    fromLog(latest('2026-11-16', 'Bent Over Row'), { rotation: 'B' }),
    fromLog(latest('2026-11-16', 'Lat Pulldown')),
    fromLog(latest('2026-11-16', 'Seated Cable Row')),
    fromLog(latest('2026-11-16', 'Face Pull')),
    fromLog(latest('2026-11-16', 'Incline Dumbbell Curl')),
    W('Hammer Curl', [l(30, 9), l(30, 6), l(30, 9)]), // set 3 from 9 Nov (blank on 16 Nov)
    fromLog(latest('2026-11-16', 'Hyperextension'), { rotation: 'B' }),
  ] },
  { weekday: 2, parts: CHEST, exercises: sessionOn('2026-11-18').exercises.map((e) => fromLog(e)) },
  { weekday: 3, parts: LEGS, exercises: sessionOn('2026-11-19').exercises.map((e) => fromLog(e)) },
  { weekday: 4, parts: SHOULDERS, exercises: [
    ...sessionOn('2026-11-20').exercises.map((e) => fromLog(e)),
    T('Side Plank', [50, 50, 50]), // from 14 Nov (blank on 20 Nov)
  ] },
  { weekday: 5, parts: UPPER, exercises: sessionOn('2026-11-06').exercises.map((e) => fromLog(e)) },
  { weekday: 6, parts: ARMS, exercises: sessionOn('2026-11-21').exercises.map((e) =>
    // 21 Nov set 3 says "x 1", which looks like a typo, so the template uses 7 Nov's 30 lbs x 12.
    e.name === 'Forearm Dumbbell Curl' ? W(e.name, [l(30, 18), l(30, 16), l(30, 12)]) : fromLog(e),
  ) },
  { weekday: 7, rest: true },
];

// ---------- run ---------------------------------------------------------------
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const die = (what, error) => {
  if (error) {
    console.error(`✗ ${what}:`, error.message ?? error);
    process.exit(1);
  }
};

const email = toEmail(APP_USERNAME);
let { data: auth, error } = await supabase.auth.signUp({
  email,
  password: APP_PASSWORD,
  options: { data: { username: normalise(APP_USERNAME) } },
});
if (error && /already registered|already exists/i.test(error.message)) {
  console.log('• account exists, signing in');
  ({ data: auth, error } = await supabase.auth.signInWithPassword({ email, password: APP_PASSWORD }));
} else if (!error) console.log(`✓ created account ${APP_USERNAME}`);
die('sign in / sign up', error);
if (!auth.session) die('sign up', 'no session (is "Confirm email" switched on?)');
const userId = auth.user.id;

// Clean slate for this account only (RLS limits every delete to its own rows).
die('clear workouts', (await supabase.from('workouts').delete().eq('user_id', userId)).error);
die('clear plan exercises', (await supabase.from('plan_exercises').delete().eq('user_id', userId)).error);
die('clear plan days', (await supabase.from('plan_days').delete().eq('user_id', userId)).error);

// Plan days
const { data: days, error: dayErr } = await supabase
  .from('plan_days')
  .insert(plan.map((d) => ({ user_id: userId, weekday: d.weekday, is_rest: !!d.rest, body_parts: d.rest ? [] : d.parts })))
  .select('id, weekday');
die('plan days', dayErr);
const dayId = new Map(days.map((d) => [d.weekday, d.id]));

// Plan exercises (targets per set; weights shown in lbs)
const planRows = plan.flatMap((d) =>
  (d.exercises ?? []).map((ex, position) => {
    const sets = ex.sets.map((s) => ({
      reps: s.reps ?? null,
      weight_kg: ex.kind === 'weight_reps' ? (s.weight_kg ?? null) : null,
      seconds: ex.kind === 'time' ? s.seconds : null,
    }));
    return {
      id: crypto.randomUUID(),
      user_id: userId,
      plan_day_id: dayId.get(d.weekday),
      name: ex.name,
      kind: ex.kind,
      position,
      target_sets: sets.length,
      target_reps: sets[0].reps,
      target_weight_kg: sets[0].weight_kg,
      weight_unit: 'lbs',
      target_seconds: sets[0].seconds,
      target_meters: null,
      set_targets: sets,
      rotation: ex.rotation ?? null,
      _parts: d.parts,
    };
  }),
);
die('plan exercises', (await supabase.from('plan_exercises').insert(planRows.map(({ _parts, ...r }) => r))).error);
const planExId = (parts, name) =>
  planRows.find((r) => r._parts.length === parts.length && r._parts.every((p) => parts.includes(p)) && r.name === name)?.id ?? null;

die(
  'profile',
  (await supabase.from('profiles').update({ weight_unit: 'lbs', onboarded_at: new Date('2026-10-26T08:00:00').toISOString() }).eq('id', userId)).error,
);
console.log(`✓ weekly template: ${planRows.length} exercises`);

// History, with personal records worked out the same way the app does.
const beats = (kind, s, b) =>
  kind === 'weight_reps'
    ? (s.weight_kg ?? 0) > (b.weight_kg ?? 0) || ((s.weight_kg ?? 0) === (b.weight_kg ?? 0) && (s.reps ?? 0) > (b.reps ?? 0))
    : kind === 'bodyweight'
      ? (s.reps ?? 0) > (b.reps ?? 0)
      : (s.seconds ?? 0) > (b.seconds ?? 0);
const bests = new Map();
let setCount = 0;
let prCount = 0;
for (const w of history) {
  const [y, m, d] = w.date.split('-').map(Number);
  const weekday = ((new Date(y, m - 1, d).getDay() + 6) % 7) + 1;
  const rows = [];
  let minute = 0;
  const todayBest = new Map();
  for (const ex of w.exercises) {
    const keyName = `${ex.kind}:${ex.name}`;
    ex.sets.forEach((s, i) => {
      if (!s) return; // set with nothing written down
      const log = {
        reps: ex.kind === 'time' ? null : s.reps,
        weight_kg: ex.kind === 'weight_reps' ? s.weight_kg : null,
        seconds: ex.kind === 'time' ? s.seconds : null,
      };
      let pr = false;
      const earlier = bests.get(keyName);
      if (earlier) {
        const top = todayBest.get(keyName) ?? earlier;
        pr = beats(ex.kind, log, top);
      }
      if (!todayBest.has(keyName) && earlier) todayBest.set(keyName, earlier);
      if (todayBest.has(keyName) && beats(ex.kind, log, todayBest.get(keyName))) todayBest.set(keyName, log);
      rows.push({
        id: crypto.randomUUID(),
        user_id: userId,
        plan_exercise_id: planExId(w.parts, ex.name),
        exercise_name: ex.name,
        kind: ex.kind,
        set_number: i + 1,
        ...log,
        meters: null,
        is_pr: pr,
        logged_at: new Date(y, m - 1, d, 18, minute++ * 3).toISOString(),
      });
      if (pr) prCount++;
    });
  }
  // This day's sets now count as "earlier" for the next days.
  for (const r of rows) {
    const kn = `${r.kind}:${r.exercise_name}`;
    const b = bests.get(kn);
    if (!b || beats(r.kind, r, b)) bests.set(kn, { weight_kg: r.weight_kg, reps: r.reps, seconds: r.seconds });
  }

  const { data: wk, error: wErr } = await supabase
    .from('workouts')
    .insert({
      user_id: userId,
      workout_date: w.date,
      weekday,
      body_parts: w.parts,
      planned_sets: rows.length,
      completed_at: new Date(y, m - 1, d, 18, minute * 3 + 5).toISOString(),
      note: w.note ?? null,
    })
    .select('id')
    .single();
  die(`workout ${w.date}`, wErr);
  die(`sets ${w.date}`, (await supabase.from('set_logs').insert(rows.map((r) => ({ ...r, workout_id: wk.id })))).error);
  setCount += rows.length;
}
console.log(`✓ history: ${history.length} workouts, ${setCount} sets, ${prCount} PRs`);
await supabase.auth.signOut();
