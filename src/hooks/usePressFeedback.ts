import { useCallback } from 'react';
import { Pressable } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

export const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const PRESSED_SCALE = 0.96;
const PRESSED_OPACITY = 0.9;
const DIMMED_OPACITY = 0.68;
// Overshoots slightly past the resting size before settling.
const RELEASE_EASING = Easing.bezier(0.34, 1.56, 0.64, 1);

/**
 * Shared press feedback for buttons: sinks to 96 % in 100 ms and springs
 * back on release. With reduced motion only the opacity changes. `dimmed`
 * keeps a disabled button at its reduced opacity.
 */
export function usePressFeedback(dimmed = false) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  const onPressIn = useCallback(() => {
    progress.set(
      withTiming(1, {
        duration: 100,
        easing: Easing.out(Easing.quad),
      }),
    );
  }, [progress]);

  const onPressOut = useCallback(() => {
    progress.set(
      withTiming(0, {
        duration: reduceMotion ? 120 : 260,
        easing: reduceMotion ? Easing.out(Easing.quad) : RELEASE_EASING,
      }),
    );
  }, [progress, reduceMotion]);

  const restingOpacity = dimmed ? DIMMED_OPACITY : 1;
  const pressStyle = useAnimatedStyle(() => {
    const sunk = Math.max(0, Math.min(1, progress.value));
    return {
      opacity: restingOpacity * (1 - (1 - PRESSED_OPACITY) * sunk),
      transform: [
        {
          scale: reduceMotion ? 1 : 1 - (1 - PRESSED_SCALE) * progress.value,
        },
      ],
    };
  }, [reduceMotion, restingOpacity]);

  return { onPressIn, onPressOut, pressStyle };
}
