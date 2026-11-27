import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { AppText, Button, Chip, GlassCard, Sheet, Toggle } from '@/components/ui';
import { BODY_PARTS, WEEKDAYS } from '@/data/library';
import { haptics } from '@/lib/haptics';
import type { PlanDay } from '@/lib/plan';
import { colors, fonts, radius, space, themed } from '@/theme';

/** "What do you train on Monday?" — pick body parts or mark a rest day. */
export function DayEditorSheet({
  day,
  onClose,
  onSave,
}: {
  day: PlanDay;
  onClose: () => void;
  onSave: (patch: Pick<PlanDay, 'is_rest' | 'body_parts'>) => void;
}) {
  const name = WEEKDAYS[day.weekday - 1].long;
  const [isRest, setIsRest] = useState(day.is_rest);
  const [parts, setParts] = useState<string[]>(day.body_parts);
  const [custom, setCustom] = useState('');

  const toggle = (p: string) => setParts((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));
  const addCustom = () => {
    const p = custom.trim().replace(/\s+/g, ' ');
    if (!p) return;
    const pretty = p.charAt(0).toUpperCase() + p.slice(1);
    if (!parts.some((x) => x.toLowerCase() === pretty.toLowerCase())) setParts((cur) => [...cur, pretty]);
    setCustom('');
    haptics.tap();
  };
  const customParts = parts.filter((p) => !(BODY_PARTS as readonly string[]).includes(p));
  const canSave = isRest || parts.length > 0;

  return (
    <Sheet
      visible
      onClose={onClose}
      title={name}
      subtitle="What do you train on this day?"
      footer={
        <Button
          title={canSave ? `Save ${name}` : 'Pick at least one body part'}
          disabled={!canSave}
          onPress={() => onSave({ is_rest: isRest, body_parts: isRest ? [] : parts })}
          testID="save-day"
        />
      }>
      <GlassCard padding={space.lg} strong>
        <View style={styles.restRow}>
          <View style={[styles.restIcon, isRest && { backgroundColor: colors.cyanSoft }]}>
            <Ionicons name="bed" size={18} color={isRest ? colors.cyan : colors.textMuted} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong">Rest day</AppText>
            <AppText variant="caption" tone="muted">
              No workout, no reminders, streak stays safe
            </AppText>
          </View>
          <Toggle label="Rest day" value={isRest} onChange={setIsRest} />
        </View>
      </GlassCard>

      {!isRest && (
        <>
          <View style={{ gap: space.sm }}>
            <AppText variant="label" tone="muted">
              Body parts {parts.length > 0 && `· ${parts.join(' + ')}`}
            </AppText>
            <View style={styles.chips}>
              {BODY_PARTS.map((p) => (
                <Chip key={p} label={p} selected={parts.includes(p)} onPress={() => toggle(p)} />
              ))}
              {customParts.map((p) => (
                <Chip key={p} label={p} icon="close" selected onPress={() => toggle(p)} />
              ))}
            </View>
          </View>

          <View style={{ gap: space.sm }}>
            <AppText variant="label" tone="muted">
              Add your own
            </AppText>
            <View style={styles.customRow}>
              <TextInput
                value={custom}
                onChangeText={setCustom}
                onSubmitEditing={addCustom}
                placeholder="e.g. Traps, Mobility"
                placeholderTextColor={colors.textMuted}
                maxLength={24}
                autoCorrect={false}
                returnKeyType="done"
                accessibilityLabel="Custom body part"
                style={styles.customInput}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add body part"
                onPress={addCustom}
                style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.6 }]}>
                <Ionicons name="add" size={22} color={colors.onAccent} />
              </Pressable>
            </View>
          </View>
        </>
      )}
    </Sheet>
  );
}

const styles = themed(() => ({
  restRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  restIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.glassFill,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  customRow: { flexDirection: 'row', gap: space.sm },
  customInput: {
    flex: 1,
    height: 48,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.sunken,
    borderWidth: 1,
    borderColor: colors.glassStroke,
    color: colors.text,
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    outlineStyle: 'none',
  } as object,
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
