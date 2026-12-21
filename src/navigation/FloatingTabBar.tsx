import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import { isLoaded } from 'expo-font';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  type TextStyle,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  interpolateColor,
  ReduceMotion,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { AnimatedPressable, usePressFeedback } from '../hooks/usePressFeedback';
import { authColors } from '../theme/colors';
import { authRadius, authSpacing } from '../theme/spacing';
import { authFontFamilies, authTypography } from '../theme/typography';

const FULL_HEIGHT = 64;
/** The pill never gets wider than this, e.g. on tablets and web. */
const FULL_MAX_WIDTH = 480;
const ROW_PADDING = authSpacing.xs + 1;
const TAB_GAP = 2;
/** Labels grow with the system text size, but only up to this factor. */
const LABEL_MAX_SCALE = 1.3;
/** The highlight glides to the new tab with a slight overshoot. */
const GLIDE_SPRING = {
  damping: 17,
  stiffness: 210,
  mass: 0.9,
  reduceMotion: ReduceMotion.System,
} as const;

/** Inter Medium for the tab labels once the font has loaded. */
function labelFontStyle(): TextStyle | undefined {
  return isLoaded(authFontFamilies[500])
    ? { fontFamily: authFontFamilies[500], fontWeight: 'normal' }
    : undefined;
}

/** 1 for the tab the highlight sits on, fading to 0 one tab away. */
function activeness(index: number, position: number) {
  'worklet';
  return Math.max(0, 1 - Math.abs(index - position));
}

/** Left edge and width of the highlight inside the row. */
function glideFrame(position: number, count: number, rowWidth: number) {
  'worklet';
  const width = (rowWidth - TAB_GAP * (count - 1)) / count;
  const clamped = Math.max(0, Math.min(count - 1, position));
  return { left: clamped * (width + TAB_GAP), width };
}

/**
 * Floating pill tab bar. On a tab change the highlight glides over, the
 * colours cross-fade and the new icon hops once.
 */
export function FloatingTabBar({
  state,
  descriptors,
  navigation,
  insets,
}: BottomTabBarProps) {
  const { width } = useWindowDimensions();

  const fullMargin = Math.max(authSpacing.lg, (width - FULL_MAX_WIDTH) / 2);
  const fullWidth = width - 2 * fullMargin;
  const bottom = Math.max(insets.bottom, authSpacing.md);
  const count = state.routes.length;

  const position = useSharedValue(state.index);
  useEffect(() => {
    position.set(withSpring(state.index, GLIDE_SPRING));
  }, [state.index, position]);

  const glideStyle = useAnimatedStyle(() => {
    const rowWidth = fullWidth - 2 * StyleSheet.hairlineWidth - 2 * ROW_PADDING;
    const frame = glideFrame(position.value, count, rowWidth);
    return { left: ROW_PADDING + frame.left, width: frame.width };
  }, [fullWidth, count]);

  const labelOf = (key: string, name: string) => {
    const { options } = descriptors[key];
    return typeof options.tabBarLabel === 'string'
      ? options.tabBarLabel
      : (options.title ?? name);
  };

  return (
    <View
      style={[
        styles.pill,
        { bottom, left: fullMargin, right: fullMargin, height: FULL_HEIGHT },
      ]}
    >
      <View style={styles.clip}>
        <BlurView intensity={28} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={styles.tint} />
        <View style={styles.row} accessibilityRole="tablist">
          <Animated.View
            pointerEvents="none"
            style={[styles.glide, glideStyle]}
          />
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const focused = state.index === index;
            const label = labelOf(route.key, route.name);
            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) {
                if (Platform.OS !== 'web') void Haptics.selectionAsync();
                navigation.navigate(route.name, route.params);
              }
            };
            const onLongPress = () => {
              navigation.emit({ type: 'tabLongPress', target: route.key });
            };
            return (
              <TabButton
                key={route.key}
                index={index}
                position={position}
                focused={focused}
                label={label}
                badge={options.tabBarBadge}
                renderIcon={(active, color) =>
                  options.tabBarIcon?.({ focused: active, color, size: 24 })
                }
                onPress={onPress}
                onLongPress={onLongPress}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

type TabButtonProps = {
  index: number;
  position: SharedValue<number>;
  focused: boolean;
  label: string;
  badge?: string | number;
  renderIcon: (active: boolean, color: string) => React.ReactNode;
  onPress: () => void;
  onLongPress: () => void;
};

function TabButton({
  index,
  position,
  focused,
  label,
  badge,
  renderIcon,
  onPress,
  onLongPress,
}: TabButtonProps) {
  const { onPressIn, onPressOut, pressStyle } = usePressFeedback();
  const reduceMotion = useReducedMotion();
  const labelFont = labelFontStyle();

  // The icon hops once when its tab becomes active (not on first render).
  const hop = useSharedValue(0);
  const wasFocused = useRef(focused);
  useEffect(() => {
    if (focused && !wasFocused.current && !reduceMotion) {
      hop.set(
        withSequence(
          withTiming(1, { duration: 140 }),
          withSpring(0, { damping: 9, stiffness: 260 }),
        ),
      );
    }
    wasFocused.current = focused;
  }, [focused, hop, reduceMotion]);

  const hopStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -3 * hop.value },
      { scale: 1 + 0.14 * hop.value },
    ],
  }));
  const goldIconStyle = useAnimatedStyle(
    () => ({ opacity: activeness(index, position.value) }),
    [index],
  );
  const greyIconStyle = useAnimatedStyle(
    () => ({ opacity: 1 - activeness(index, position.value) }),
    [index],
  );
  const labelColorStyle = useAnimatedStyle(
    () => ({
      color: interpolateColor(
        activeness(index, position.value),
        [0, 1],
        [authColors.textSecondary, authColors.goldHighlight],
      ),
    }),
    [index],
  );
  const icon = (
    <Animated.View style={hopStyle}>
      <Animated.View style={greyIconStyle}>
        {renderIcon(false, authColors.textSecondary)}
      </Animated.View>
      <Animated.View style={[styles.iconOver, goldIconStyle]}>
        {renderIcon(true, authColors.goldHighlight)}
      </Animated.View>
      {badge !== undefined ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </Animated.View>
  );

  return (
    <AnimatedPressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={
        badge !== undefined ? `${label}, ${badge} neu` : label
      }
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[styles.tab, pressStyle]}
    >
      <View pointerEvents="none" style={styles.layer}>
        {icon}
        <Animated.Text
          numberOfLines={1}
          maxFontSizeMultiplier={LABEL_MAX_SCALE}
          style={[styles.label, labelFont, labelColorStyle]}
        >
          {label}
        </Animated.Text>
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    borderRadius: authRadius.pill,
    shadowColor: authColors.shadow,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 12,
  },
  clip: {
    flex: 1,
    borderRadius: authRadius.pill,
    borderColor: authColors.borderGold,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  tint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: authColors.surfaceElevated,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    gap: TAB_GAP,
    padding: ROW_PADDING,
  },
  glide: {
    position: 'absolute',
    top: ROW_PADDING,
    bottom: ROW_PADDING,
    borderRadius: authRadius.pill,
    backgroundColor: authColors.selectedSurface,
  },
  tab: {
    flex: 1,
    flexBasis: 0,
    borderRadius: authRadius.pill,
    minWidth: 44,
  },
  iconOver: {
    ...StyleSheet.absoluteFill,
  },
  layer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: authSpacing.xs,
  },
  label: {
    fontSize: authTypography.control,
    fontWeight: '500',
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -10,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: authColors.error,
  },
  badgeText: {
    color: authColors.onDanger,
    fontSize: authTypography.tiny,
    fontWeight: '700',
  },
});
