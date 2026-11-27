/**
 * Adds new days from Gyan's real workout log to the GYAN SINGH account WITHOUT wiping
 * anything (unlike seed-real-data.mjs). Days that already exist are skipped.
 *
 *   node scripts/add-workouts.mjs          # dry run: shows what it would add
 *   node scripts/add-workouts.mjs --write  # adds the missing days
 *
 * Same conventions as seed-real-data.mjs: k(kg, reps) / l(lbs, reps); kg shown as whole lbs;
 * one plate = 45 lbs (Leg press 3.5 each side = 315 lbs, Calf raises 2 each side = 180 lbs).
 * Sets link to the account's current plan (same body parts + exercise name), and PRs are
 * worked out against everything already logged before each day.
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const WRITE = process.argv.includes('--write');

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
const normalise = (u) => u.trim().replace(/\s+/g, ' ').toLowerCase();
const toEmail = (u) => `${normalise(u).replace(/ /g, '.')}@users.repcount.app`;

const KG_PER_LB = 0.45359237;
const round2 = (n) => Math.round(n * 100) / 100;
const k = (kg, reps) => ({ weight_kg: round2(Math.round(kg / KG_PER_LB) * KG_PER_LB), reps });
const l = (lbs, reps) => ({ weight_kg: round2(lbs * KG_PER_LB), reps });
const times = (n, set) => Array.from({ length: n }, () => ({ ...set }));
const W = (name, sets) => ({ name, kind: 'weight_reps', sets });
const B = (name, reps) => ({ name, kind: 'bodyweight', sets: reps.map((r) => ({ reps: r })) });
const T = (name, secs) => ({ name, kind: 'time', sets: secs.map((s) => ({ seconds: s })) });

const BACK = ['Back', 'Biceps'];
const CHEST = ['Chest', 'Triceps'];
const LEGS = ['Legs'];
const SHOULDERS = ['Shoulders', 'Abs'];

// ---------- new days (as logged) ---------------------------------------------
const days = [
  { date: '2026-11-23', parts: BACK, exercises: [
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

// ---------- run ---------------------------------------------------------------
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const die = (what, error) => {
  if (error) {
    console.error(`✗ ${what}:`, error.message ?? error);
    process.exit(1);
  }
};

const { data: auth, error: authErr } = await supabase.auth.signInWithPassword({
  email: toEmail(APP_USERNAME),
  password: APP_PASSWORD,
});
die('sign in', authErr);
const userId = auth.user.id;

const { data: existing, error: exErr } = await supabase
  .from('workouts')
  .select('id, workout_date, body_parts, completed_at, note, set_logs(count)')
  .eq('user_id', userId)
  .gte('workout_date', '2026-11-20')
  .order('workout_date');
die('read workouts', exErr);
console.log('Workouts already saved from 20 Nov on:');
for (const w of existing) console.log(`  ${w.workout_date} ${w.body_parts.join(' + ')} — ${w.set_logs[0]?.count ?? 0} sets${w.completed_at ? '' : ' (not finished)'}`);

const { data: planDays, error: pdErr } = await supabase.from('plan_days').select('id, body_parts').eq('user_id', userId);
die('read plan', pdErr);
const { data: planEx, error: peErr } = await supabase.from('plan_exercises').select('id, plan_day_id, name, kind').eq('user_id', userId);
die('read plan exercises', peErr);
const sameParts = (a, b) => a.length === b.length && a.every((p) => b.includes(p));
const planExId = (parts, name, kind) => {
  const dayIds = new Set(planDays.filter((d) => sameParts(d.body_parts, parts)).map((d) => d.id));
  return planEx.find((e) => dayIds.has(e.plan_day_id) && e.name === name && e.kind === kind)?.id ?? null;
};

const { data: allSets, error: sErr } = await supabase
  .from('set_logs')
  .select('exercise_name, kind, reps, weight_kg, seconds, logged_at')
  .eq('user_id', userId)
  .order('logged_at');
die('read sets', sErr);

const beats = (kind, s, b) =>
  kind === 'weight_reps'
    ? (s.weight_kg ?? 0) > (b.weight_kg ?? 0) || ((s.weight_kg ?? 0) === (b.weight_kg ?? 0) && (s.reps ?? 0) > (b.reps ?? 0))
    : kind === 'bodyweight'
      ? (s.reps ?? 0) > (b.reps ?? 0)
      : (s.seconds ?? 0) > (b.seconds ?? 0);

// Empty placeholder rows (no sets, no note, not finished) made when the app was opened are
// replaced: on the days being added, and today's (it would make Today think a workout started).
const today = (() => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
})();
const isEmpty = (w) => (w.set_logs[0]?.count ?? 0) === 0 && !w.completed_at && !w.note;
const placeholders = existing.filter((w) => isEmpty(w) && (w.workout_date === today || days.some((d) => d.date === w.workout_date)));
if (placeholders.length) {
  console.log(`\n${WRITE ? 'Removing' : 'Would remove'} empty placeholder rows: ${placeholders.map((w) => `${w.workout_date} (${w.body_parts.join(' + ')})`).join(', ')}`);
  if (WRITE) {
    const { error } = await supabase.from('workouts').delete().in('id', placeholders.map((w) => w.id));
    die('remove placeholders', error);
  }
}
// A day with no sets yet but a note saved keeps its row (and note); its sets are filled in.
const fillable = new Map(
  existing.filter((w) => (w.set_logs[0]?.count ?? 0) === 0 && !w.completed_at && w.note).map((w) => [w.workout_date, w]),
);
const taken = new Set(
  existing.filter((w) => !placeholders.includes(w) && !fillable.has(w.workout_date)).map((w) => w.workout_date),
);
const toAdd = days.filter((d) => !taken.has(d.date));
const skipped = days.filter((d) => taken.has(d.date));
if (skipped.length) console.log(`\nSkipping (already saved): ${skipped.map((d) => d.date).join(', ')}`);
if (!toAdd.length) {
  console.log('\nNothing to add.');
  process.exit(0);
}

console.log(`\n${WRITE ? 'Adding' : 'Would add (dry run)'}:`);
for (const w of toAdd) {
  const [y, m, d] = w.date.split('-').map(Number);
  const dayStart = new Date(y, m - 1, d).toISOString();
  // Bests from everything logged before this day.
  const bests = new Map();
  for (const s of allSets) {
    if (s.logged_at >= dayStart) continue;
    const kn = `${s.kind}:${s.exercise_name}`;
    const b = bests.get(kn);
    if (!b || beats(s.kind, s, b)) bests.set(kn, s);
  }
  const weekday = ((new Date(y, m - 1, d).getDay() + 6) % 7) + 1;
  const rows = [];
  const unlinked = [];
  const prs = [];
  let minute = 0;
  for (const ex of w.exercises) {
    const kn = `${ex.kind}:${ex.name}`;
    const peId = planExId(w.parts, ex.name, ex.kind);
    if (!peId) unlinked.push(ex.name);
    ex.sets.forEach((s, i) => {
      const log = {
        reps: ex.kind === 'time' ? null : s.reps,
        weight_kg: ex.kind === 'weight_reps' ? s.weight_kg : null,
        seconds: ex.kind === 'time' ? s.seconds : null,
      };
      const top = bests.get(kn);
      const pr = !!top && beats(ex.kind, log, top);
      if (pr) {
        bests.set(kn, log);
        prs.push(`${ex.name} set ${i + 1}`);
      }
      rows.push({
        id: crypto.randomUUID(),
        user_id: userId,
        plan_exercise_id: peId,
        exercise_name: ex.name,
        kind: ex.kind,
        set_number: i + 1,
        ...log,
        meters: null,
        is_pr: pr,
        logged_at: new Date(y, m - 1, d, 18, minute++ * 3).toISOString(),
      });
    });
  }
  const keep = fillable.get(w.date);
  console.log(`  ${w.date} ${w.parts.join(' + ')}${keep ? ` (keeping its note: "${keep.note}")` : ''} — ${w.exercises.length} exercises, ${rows.length} sets, PRs: ${prs.join(', ') || 'none'}`);
  if (unlinked.length) console.log(`    not in current plan (saved without a plan link): ${unlinked.join(', ')}`);
  if (!WRITE) continue;

  const fields = {
    weekday,
    body_parts: w.parts,
    planned_sets: rows.length,
    completed_at: new Date(y, m - 1, d, 18, minute * 3 + 5).toISOString(),
  };
  const { data: wk, error: wErr } = keep
    ? await supabase.from('workouts').update(fields).eq('id', keep.id).select('id').single()
    : await supabase.from('workouts').insert({ user_id: userId, workout_date: w.date, note: null, ...fields }).select('id').single();
  die(`workout ${w.date}`, wErr);
  const { error: setErr } = await supabase.from('set_logs').insert(rows.map((r) => ({ ...r, workout_id: wk.id })));
  if (setErr) {
    // Put things back as they were.
    if (keep) await supabase.from('workouts').update({ completed_at: null }).eq('id', keep.id);
    else await supabase.from('workouts').delete().eq('id', wk.id);
    die(`sets ${w.date}`, setErr);
  }
  allSets.push(...rows);
}
if (!WRITE) console.log('\nDry run only. Run with --write to save.');
else console.log('\n✓ done');
await supabase.auth.signOut();
