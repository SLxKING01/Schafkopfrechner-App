import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Feel for − / + value controls: a light tick on every step, like a picker
 * wheel, and a firmer bump when the step lands on the lowest or highest value.
 */
export function stepHaptic(reachedLimit: boolean) {
  if (Platform.OS === 'web') return;
  void (reachedLimit
    ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    : Haptics.selectionAsync());
}
