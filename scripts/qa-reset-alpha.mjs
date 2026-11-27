/**
 * QA helper: resets the qa_alpha TEST account (never the real one) for testing Steps 5 and 7.
 *
 *   node scripts/qa-reset-alpha.mjs
 *
 * - Deletes ALL of qa_alpha's workouts and challenge badges, so today starts fresh.
 * - Gives it two earlier workouts (Back + Biceps, Chest), so new PRs can happen today.
 * Account details come from .env.test.local (gitignored).
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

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
const env = { ...readEnv('.env.local'), ...readEnv('.env.test.local') };
const { EXPO_PUBLIC_SUPABASE_URL: url, EXPO_PUBLIC_SUPABASE_KEY: key } = env;
const username = env.QA_QA_ALPHA_USERNAME;
const password = env.QA_QA_ALPHA_PASSWORD;
if (!url || !key || !username || !password) throw new Error('Missing values in .env.local / .env.test.local');

const email = `${username.trim().replace(/\s+/g, ' ').toLowerCase().replace(/ /g, '.')}@users.repcount.app`;
const supabase = createClient(url, key, { auth: { persistSession: false } });
const { data: auth, error: authError } = await supabase.auth.signInWithPassword({ email, password });
if (authError) throw authError;
const userId = auth.user.id;

const pad = (n) => String(n).padStart(2, '0');
const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
};
const today = local(new Date());

const history = [
  {
    date: daysAgo(7),
    weekday: 1,
    body_parts: ['Back', 'Biceps'],
    exercises: [
      { name: 'Deadlift', kind: 'weight_reps', sets: [{ weight_kg: 40, reps: 10 }, { weight_kg: 40, reps: 10 }, { weight_kg: 40, reps: 8 }] },
      { name: 'Barbell Curl', kind: 'weight_reps', sets: [{ weight_kg: 20, reps: 10 }, { weight_kg: 20, reps: 9 }, { weight_kg: 20, reps: 8 }] },
    ],
  },
  {
    date: daysAgo(6),
    weekday: 3,
    body_parts: ['Chest'],
    exercises: [{ name: 'Bench Press', kind: 'weight_reps', sets: [{ weight_kg: 40, reps: 10 }, { weight_kg: 40, reps: 10 }, { weight_kg: 40, reps: 9 }] }],
  },
];

// Wipe every workout and badge of this TEST account, then insert the seeded days (safe to re-run).
// With 2 earlier workouts, the first set logged today completes the 3-Day Starter (badge pop-up).
const dates = [today, ...history.map((h) => local(h.date))];
const { error: delError } = await supabase.from('workouts').delete().eq('user_id', userId);
if (delError) throw delError;
const { error: chError } = await supabase.from('challenges').delete().eq('user_id', userId);
if (chError) throw chError;

for (const h of history) {
  const planned = h.exercises.reduce((n, e) => n + e.sets.length, 0);
  const { data: w, error } = await supabase
    .from('workouts')
    .insert({
      user_id: userId,
      workout_date: local(h.date),
      weekday: h.weekday,
      body_parts: h.body_parts,
      planned_sets: planned,
      completed_at: new Date(h.date.setHours(19, 0, 0, 0)).toISOString(),
    })
    .select('id')
    .single();
  if (error) throw error;
  let minute = 0;
  const rows = h.exercises.flatMap((ex) =>
    ex.sets.map((s, i) => ({
      user_id: userId,
      workout_id: w.id,
      plan_exercise_id: null,
      exercise_name: ex.name,
      kind: ex.kind,
      set_number: i + 1,
      reps: s.reps,
      weight_kg: s.weight_kg,
      seconds: null,
      meters: null,
      is_pr: false,
      logged_at: new Date(new Date(h.date).setHours(18, minute++ * 3, 0, 0)).toISOString(),
    })),
  );
  const { error: setError } = await supabase.from('set_logs').insert(rows);
  if (setError) throw setError;
}
console.log(`qa_alpha reset: all workouts + badges cleared; history on ${dates.slice(1).join(', ')}.`);
