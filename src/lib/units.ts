export type WeightUnit = 'kg' | 'lbs';
export type DistanceUnit = 'km' | 'mi';

const KG_PER_LB = 0.45359237;
const M_PER_MI = 1609.344;

/** Everything is stored in kg / metres; these convert for display and input. */
export function toKg(value: number, unit: WeightUnit) {
  return unit === 'kg' ? value : value * KG_PER_LB;
}
export function fromKg(kg: number, unit: WeightUnit) {
  return unit === 'kg' ? kg : kg / KG_PER_LB;
}
export function toMeters(value: number, unit: DistanceUnit) {
  return unit === 'km' ? value * 1000 : value * M_PER_MI;
}
export function fromMeters(m: number, unit: DistanceUnit) {
  return unit === 'km' ? m / 1000 : m / M_PER_MI;
}

/** 61.2349 → "61.2", 60 → "60". */
export function trimNumber(n: number, decimals = 1) {
  const f = 10 ** decimals;
  return String(Math.round(n * f) / f);
}

export function formatWeight(kg: number | null | undefined, unit: WeightUnit) {
  if (kg == null) return '';
  return `${trimNumber(fromKg(kg, unit))} ${unit}`;
}

export function formatDuration(seconds: number | null | undefined) {
  if (!seconds) return '';
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `${m}m ${s}s` : `${m} min`;
}

export function formatDistance(m: number | null | undefined, unit: DistanceUnit) {
  if (!m) return '';
  return `${trimNumber(fromMeters(m, unit), 2)} ${unit}`;
}

type SummaryInput = {
  kind: 'weight_reps' | 'bodyweight' | 'time' | 'cardio';
  target_sets: number | null;
  target_reps: number | null;
  target_weight_kg: number | null;
  weight_unit: WeightUnit;
  target_seconds: number | null;
  target_meters: number | null;
  set_targets?: { reps: number | null; weight_kg: number | null; seconds: number | null }[] | null;
};

const same = <T,>(xs: T[]) => xs.every((x) => x === xs[0]);

/** Weight range across sets: "60 kg" or "40–60 kg" (sets with no weight are skipped). */
function weightRange(kgs: (number | null)[], unit: WeightUnit) {
  const w = kgs.filter((k): k is number => k != null);
  if (!w.length) return '';
  const lo = Math.min(...w);
  const hi = Math.max(...w);
  return lo === hi ? formatWeight(lo, unit) : `${trimNumber(fromKg(lo, unit))}–${formatWeight(hi, unit)}`;
}

/**
 * "4 × 8 · 60 kg" when every set is the same,
 * "3 sets · 12/10/8 reps · 40–60 kg" when they differ,
 * "3 × 12 · bodyweight", "3 × 60s", "20 min · 3 km".
 */
export function exerciseSummary(ex: SummaryInput, distanceUnit: DistanceUnit = 'km') {
  const sets = ex.set_targets?.length ? ex.set_targets : null;
  const count = sets?.length ?? ex.target_sets ?? '–';
  switch (ex.kind) {
    case 'weight_reps': {
      if (!sets) {
        const w = ex.target_weight_kg != null ? ` · ${formatWeight(ex.target_weight_kg, ex.weight_unit)}` : '';
        return `${count} × ${ex.target_reps ?? '–'}${w}`;
      }
      const reps = sets.map((s) => s.reps);
      const kgs = sets.map((s) => s.weight_kg);
      const w = weightRange(kgs, ex.weight_unit);
      if (same(reps)) return `${count} × ${reps[0] ?? '–'}${w ? ` · ${w}` : ''}`;
      return `${count} sets · ${reps.map((r) => r ?? '–').join('/')} reps${w ? ` · ${w}` : ''}`;
    }
    case 'bodyweight': {
      const reps = sets ? sets.map((s) => s.reps) : [ex.target_reps];
      if (same(reps)) return `${count} × ${reps[0] ?? '–'} · bodyweight`;
      return `${count} sets · ${reps.map((r) => r ?? '–').join('/')} reps · bodyweight`;
    }
    case 'time': {
      const secs = sets ? sets.map((s) => s.seconds) : [ex.target_seconds];
      if (same(secs)) return `${count} × ${formatDuration(secs[0])}`;
      return `${count} sets · ${secs.map((s) => formatDuration(s) || '–').join('/')}`;
    }
    case 'cardio':
      return [formatDuration(ex.target_seconds), formatDistance(ex.target_meters, distanceUnit)].filter(Boolean).join(' · ');
  }
}
