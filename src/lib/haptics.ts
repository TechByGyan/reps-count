import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Haptics only exist on phones; on web these are silent no-ops.
const enabled = Platform.OS === 'ios' || Platform.OS === 'android';

export const haptics = {
  tap() {
    if (enabled) Haptics.selectionAsync().catch(() => {});
  },
  light() {
    if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  },
  medium() {
    if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  },
  heavy() {
    if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
  },
  success() {
    if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },
};
