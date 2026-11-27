import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import { AppText } from '@/components/ui';
import { dayMonth, shortDay, type ExerciseSeries, type SessionBest } from '@/lib/history';
import { formatDuration, fromKg, trimNumber, type WeightUnit } from '@/lib/units';
import { colors, fonts, space } from '@/theme';

const HEIGHT = 190;
const TOP = 14;
const BOTTOM = 24; // date labels
const LEFT = 38; // y-axis ticks
const RIGHT = 10;

/** The number plotted for a session: top weight, top reps (bodyweight) or longest hold. */
export function metric(kind: ExerciseSeries['kind'], s: SessionBest, unit: WeightUnit) {
  if (kind === 'weight_reps') return s.weight_kg == null ? 0 : fromKg(s.weight_kg, unit);
  if (kind === 'bodyweight') return s.reps ?? 0;
  return s.seconds ?? 0;
}

export function describeBest(kind: ExerciseSeries['kind'], s: SessionBest, unit: WeightUnit) {
  if (kind === 'weight_reps') return `${trimNumber(fromKg(s.weight_kg ?? 0, unit))} ${unit} × ${s.reps ?? '–'}`;
  if (kind === 'bodyweight') return `${s.reps ?? 0} reps`;
  return formatDuration(s.seconds) || '–';
}

export const metricLabel = (kind: ExerciseSeries['kind'], unit: WeightUnit) =>
  kind === 'weight_reps' ? `Heaviest set (${unit})` : kind === 'bodyweight' ? 'Most reps in a set' : 'Longest hold (seconds)';

/** 3–4 clean tick values covering lo..hi. */
function ticks(lo: number, hi: number) {
  if (hi === lo) {
    // One value (or all the same): show a sensible band around it, not 1159 / 1160 / 1161.
    const pad = Math.max(1, Math.abs(lo) * 0.1);
    hi = lo + pad;
    lo = Math.max(0, lo - pad);
  }
  const raw = (hi - lo) / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  let start = Math.floor(lo / step) * step;
  // Keep the lowest point off the bottom edge.
  if (start === lo && lo > 0) start = Math.max(0, start - step);
  const out: number[] = [];
  for (let v = start; v <= hi + step * 0.001; v += step) out.push(Math.round(v * 100) / 100);
  if (out[out.length - 1] < hi) out.push(out[out.length - 1] + step);
  return out;
}

/** One point on a trend line: the value plotted, and the words shown when it's tapped. */
export type TrendPoint = { date: string; value: number; readout: string; highlight?: boolean };

/** One exercise over time: a 2px line through each session's top set. Tap a point to read it. */
export function ExerciseChart({ series, unit }: { series: ExerciseSeries; unit: WeightUnit }) {
  return (
    <TrendChart
      id={series.key}
      title={series.name}
      points={series.sessions.map((p) => ({
        date: p.date,
        value: metric(series.kind, p, unit),
        readout: describeBest(series.kind, p, unit),
        highlight: p.pr,
      }))}
    />
  );
}

/** A line over time with a crosshair; tap near any point to read it. `highlight` points are gold (PRs). */
export function TrendChart({ id, title, points }: { id: string; title: string; points: TrendPoint[] }) {
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<{ key: string; i: number } | null>(null);
  const selected = picked?.key === id ? picked.i : points.length - 1;
  const values = points.map((p) => p.value);
  const t = ticks(Math.min(...values), Math.max(...values));
  const lo = t[0];
  const hi = t[t.length - 1];
  const plotW = Math.max(1, width - LEFT - RIGHT);
  const plotH = HEIGHT - TOP - BOTTOM;
  const INSET = 8; // so the first and last dots aren't cut in half by the edges
  const xAt = (i: number) =>
    LEFT + INSET + (points.length === 1 ? (plotW - 2 * INSET) / 2 : (i / (points.length - 1)) * (plotW - 2 * INSET));
  const yAt = (v: number) => TOP + plotH - ((v - lo) / (hi - lo || 1)) * plotH;

  const line = points.map((_, i) => `${i ? 'L' : 'M'}${xAt(i)},${yAt(values[i])}`).join(' ');
  const area = `${line} L${xAt(points.length - 1)},${TOP + plotH} L${xAt(0)},${TOP + plotH} Z`;
  const sel = points[selected];
  const hasPr = points.some((p) => p.highlight);
  const slot = points.length > 1 ? plotW / (points.length - 1) : plotW;

  return (
    <View>
      <AppText variant="caption" tone="secondary" testID="exercise-readout">
        {shortDay(sel.date)}: <AppText variant="bodyStrong">{sel.readout}</AppText>
        {sel.highlight ? '  · personal record' : ''}
      </AppText>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ height: HEIGHT, marginTop: space.md }}
        accessibilityLabel={`${title}: ${points.map((p) => `${dayMonth(p.date)} ${p.readout}`).join(', ')}`}>
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            {t.map((v) => (
              <G key={v}>
                <Line x1={LEFT} x2={width - RIGHT} y1={yAt(v)} y2={yAt(v)} stroke={colors.divider} strokeWidth={1} />
                <SvgText x={LEFT - 8} y={yAt(v) + 4} fill={colors.textMuted} fontSize={10} fontFamily={fonts.bodyMedium} textAnchor="end">
                  {v >= 10000 ? `${trimNumber(v / 1000)}K` : Number(trimNumber(v)).toLocaleString('en-US')}
                </SvgText>
              </G>
            ))}
            <Path d={area} fill={colors.accent} opacity={0.1} />
            <Path d={line} stroke={colors.accent} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            {/* Crosshair on the selected session. */}
            <Line x1={xAt(selected)} x2={xAt(selected)} y1={TOP} y2={TOP + plotH} stroke={colors.textMuted} strokeWidth={1} />
            {points.map((p, i) => (
              <Circle
                key={p.date}
                cx={xAt(i)}
                cy={yAt(values[i])}
                r={i === selected ? 6 : 4}
                fill={p.highlight ? colors.gold : colors.accent}
                stroke={colors.chartRing /* surface colour behind the dots, so overlapping marks stay legible */}
                strokeWidth={2}
              />
            ))}
            {[0, points.length - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
              <SvgText
                key={`d${i}`}
                x={xAt(i)}
                y={HEIGHT - 6}
                fill={colors.textMuted}
                fontSize={10}
                fontFamily={fonts.bodyMedium}
                textAnchor={points.length === 1 ? 'middle' : i === 0 ? 'start' : 'end'}>
                {dayMonth(points[i].date)}
              </SvgText>
            ))}
          </Svg>
        )}
        {/* Tap anywhere near a session (a full-height band), not just on the 8px dot. */}
        {width > 0 &&
          points.map((p, i) => (
            <Pressable
              key={`hit${p.date}`}
              accessibilityRole="button"
              accessibilityLabel={`${shortDay(p.date)}: ${p.readout}`}
              onPress={() => setPicked({ key: id, i })}
              style={{ position: 'absolute', left: xAt(i) - slot / 2, top: 0, width: slot, height: HEIGHT }}
            />
          ))}
      </View>
      {hasPr && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.xs }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.gold }} />
          <AppText variant="caption" tone="muted">
            Personal record
          </AppText>
        </View>
      )}
    </View>
  );
}
