import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { authColors } from '../../theme/colors';

const CLOSE_DISTANCE = 80;
const CLOSE_VELOCITY = 800;

/**
 * A sheet that slides up from the bottom closes when pulled down, like
 * the shared InteractionSheet. Shows the usual grab handle on top.
 * Brings its own GestureHandlerRootView, so it works inside a Modal.
 */
export function SwipeDownToClose({
  children,
  onClose,
  style,
}: {
  children: ReactNode;
  onClose: () => void;
  style?: ViewStyle;
}) {
  const offset = useSharedValue(0);
  const pan = usePanGesture({
    activeOffsetY: 12,
    failOffsetX: [-16, 16],
    maxPointers: 1,
    runOnJS: true,
    onUpdate: ({ translationY }) => {
      offset.set(Math.max(0, translationY));
    },
    onDeactivate: ({ translationY, velocityY, canceled }) => {
      if (
        !canceled &&
        (translationY > CLOSE_DISTANCE || velocityY > CLOSE_VELOCITY)
      ) {
        onClose();
        return;
      }
      offset.set(withTiming(0, { duration: 180 }));
    },
  });
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.value }],
  }));

  return (
    <GestureHandlerRootView style={styles.root}>
      <GestureDetector gesture={pan}>
        <Animated.View style={[style, moved]}>
          <View style={styles.handle} />
          {children}
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  // Only as large as the sheet, not the whole screen.
  root: { flexBasis: 'auto', flexGrow: 0, flexShrink: 0, width: '100%' },
  handle: {
    alignSelf: 'center',
    backgroundColor: authColors.textSecondary,
    borderRadius: 2,
    height: 4,
    marginBottom: -4,
    width: 42,
  },
});
