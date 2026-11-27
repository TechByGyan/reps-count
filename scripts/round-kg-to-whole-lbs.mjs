/**
 * One-off (24 Nov 2026): weights that were logged in kg show as odd lbs (20 kg = 44.1 lbs).
 * Round those to whole lbs (44 lbs) for the account in .env. Weights already on a 0.5 lb step
 * (17.5, 55, 270 lbs …) are left exactly as they are.
 *
 *   node scripts/round-kg-to-whole-lbs.mjs          # preview only
 *   node scripts/round-kg-to-whole-lbs.mjs --apply  # write the changes
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = {};
for (const f of ['.env.local', '.env'])
  for (const l of readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = l.match(/^([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m) env[m[1]] = m[2];
  }
const apply = process.argv.includes('--apply');
const KG_PER_LB = 0.45359237;
const round2 = (n) => Math.round(n * 100) / 100;
/** New kg value, or null if it's already a clean lbs number. */
function fix(kg) {
  if (kg == null) return null;
  const lbs = Number(kg) / KG_PER_LB;
  if (Math.abs(lbs * 2 - Math.round(lbs * 2)) < 0.05) return null;
  const next = round2(Math.round(lbs) * KG_PER_LB);
  return next === Number(kg) ? null : next;
}
const show = (kg) => `${Math.round((Number(kg) / KG_PER_LB) * 10) / 10} lbs`;

const sb = createClient(env.EXPO_PUBLIC_SUPABASE_URL, env.EXPO_PUBLIC_SUPABASE_KEY, { auth: { persistSession: false } });
const email = env.APP_USERNAME.trim().toLowerCase().replace(/\s+/g, '.') + '@users.repcount.app';
const { error: authErr } = await sb.auth.signInWithPassword({ email, password: env.APP_PASSWORD });
if (authErr) throw authErr;

// Logged sets
const { data: logs, error: e1 } = await sb.from('set_logs').select('id, exercise_name, weight_kg').not('weight_kg', 'is', null);
if (e1) throw e1;
const logChanges = logs.map((r) => ({ ...r, next: fix(r.weight_kg) })).filter((r) => r.next != null);
const summary = new Map();
for (const r of logChanges) summary.set(`${r.exercise_name}: ${show(r.weight_kg)} → ${show(r.next)}`, (summary.get(`${r.exercise_name}: ${show(r.weight_kg)} → ${show(r.next)}`) ?? 0) + 1);
console.log(`Logged sets to round: ${logChanges.length} of ${logs.length}`);
for (const [k, n] of summary) console.log(`  ${k}  (${n} sets)`);

// Plan targets
const { data: plan, error: e2 } = await sb.from('plan_exercises').select('id, name, target_weight_kg, set_targets');
if (e2) throw e2;
const planChanges = [];
for (const p of plan) {
  const sets = (p.set_targets ?? []).map((s) => ({ ...s, weight_kg: fix(s.weight_kg) ?? s.weight_kg }));
  const first = fix(p.target_weight_kg) ?? p.target_weight_kg;
  if (JSON.stringify(sets) !== JSON.stringify(p.set_targets ?? []) || first !== p.target_weight_kg)
    planChanges.push({ id: p.id, name: p.name, set_targets: p.set_targets ? sets : null, target_weight_kg: first });
}
console.log(`Plan exercises to round: ${planChanges.map((p) => p.name).join(', ') || 'none'}`);

if (!apply) {
  console.log('\nPreview only. Run with --apply to save.');
} else {
  for (const r of logChanges) {
    const { error } = await sb.from('set_logs').update({ weight_kg: r.next }).eq('id', r.id);
    if (error) throw error;
  }
  for (const p of planChanges) {
    const { error } = await sb.from('plan_exercises').update({ set_targets: p.set_targets, target_weight_kg: p.target_weight_kg }).eq('id', p.id);
    if (error) throw error;
  }
  console.log(`\nSaved: ${logChanges.length} sets, ${planChanges.length} plan exercises.`);
}
await sb.auth.signOut();
