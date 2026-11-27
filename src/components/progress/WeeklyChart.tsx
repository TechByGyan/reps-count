import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { G, Line, Path, Text as SvgText } from 'react-native-svg';

import { AppText } from '@/components/ui';
import { dayMonth } from '@/lib/history';
import { colors, fonts, space } from '@/theme';

const HEIGHT = 150;
const TOP = 22; // room for the value on each cap
const BOTTOM = 22; // room for the week labels
const BAR_MAX = 24;

/** A column with a 4px rounded top, square at the baseline. */
function column(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, h, w / 2);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

/** One week's column. */
export type WeekBar = { start: string; value: number };

/** "38.2K" for big numbers so the caps stay narrow. */
export const compact = (v: number) =>
  v >= 10000 ? `${Math.round(v / 100) / 10}K` : v >= 1000 ? Math.round(v).toLocaleString() : String(Math.round(v * 10) / 10);

/**
 * One column per week; tap a column to read it.
 * `readout` writes the line above the chart for the selected week (defaults to "Week of …: value").
 */
export function WeeklyChart({
  weeks,
  readout,
  id = 'weeks',
}: {
  weeks: WeekBar[];
  readout?: (i: number) => ReactNode;
  id?: string;
}) {
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<{ id: string; i: number } | null>(null);
  const selected = picked?.id === id ? picked.i : weeks.length - 1;
  const max = Math.max(1, ...weeks.map((w) => w.value));
  const plotH = HEIGHT - TOP - BOTTOM;
  const slot = width / weeks.length;
  const barW = Math.min(BAR_MAX, slot * 0.55);
  const sel = weeks[selected] ?? weeks[weeks.length - 1];

  return (
    <View>
      <AppText variant="caption" tone="secondary" style={{ marginTop: space.xs }} testID={`${id}-readout`}>
        {readout ? (
          readout(selected)
        ) : (
          <>
            Week of {dayMonth(sel.start)}: <AppText variant="bodyStrong">{compact(sel.value)}</AppText>
          </>
        )}
      </AppText>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ height: HEIGHT, marginTop: space.md }}
        accessibilityLabel={weeks.map((w) => `week of ${dayMonth(w.start)} ${compact(w.value)}`).join(', ')}>
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            <Line x1={0} x2={width} y1={TOP + plotH} y2={TOP + plotH} stroke={colors.divider} strokeWidth={1} />
            {weeks.map((w, i) => {
              const h = (w.value / max) * plotH;
              const x = i * slot + (slot - barW) / 2;
              const y = TOP + plotH - h;
              const active = i === selected;
              return (
                <G key={w.start}>
                  {w.value > 0 && <Path d={column(x, y, barW, h)} fill={colors.accent} opacity={active ? 1 : 0.7} />}
                  <SvgText
                    x={x + barW / 2}
                    y={y - 6}
                    fill={active ? colors.text : colors.textSecondary}
                    fontSize={11}
                    fontFamily={fonts.bodySemi}
                    textAnchor="middle">
                    {compact(w.value)}
                  </SvgText>
                  <SvgText
                    x={x + barW / 2}
                    y={HEIGHT - 6}
                    fill={active ? colors.text : colors.textMuted}
                    fontSize={10}
                    fontFamily={fonts.bodyMedium}
                    textAnchor="middle">
                    {dayMonth(w.start)}
                  </SvgText>
                </G>
              );
            })}
          </Svg>
        )}
        {/* The whole column slot is the tap target, not just the painted bar. */}
        {width > 0 &&
          weeks.map((w, i) => (
            <Pressable
              key={`hit${w.start}`}
              accessibilityRole="button"
              accessibilityLabel={`Week of ${dayMonth(w.start)}: ${compact(w.value)}`}
              onPress={() => setPicked({ id, i })}
              style={{ position: 'absolute', left: i * slot, top: 0, width: slot, height: HEIGHT }}
            />
          ))}
      </View>
    </View>
  );
}
