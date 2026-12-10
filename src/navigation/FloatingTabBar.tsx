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
  type DerivedValue,
  interpolate,
  interpolateColor,
  ReduceMotion,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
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
import { useTabBarCompact } from './tabBarScroll';

const FULL_HEIGHT = 64;
const COMPACT_HEIGHT = 50;
/** The full pill never gets wider than this, e.g. on tablets and web. */
const FULL_MAX_WIDTH = 480;
/** Width of an icon-only tab while the pill is compact. */
const COMPACT_TAB = 48;
/** Used for the active tab until its label has been measured. */
const FALLBACK_GROW = 2.6;
const ROW_PADDING = authSpacing.xs + 1;
const TAB_GAP = 2;
const ICON_SIZE = 24;
const SMALL_GAP = 6;
/** Breathing room so rounding at the border never cuts the label. */
const LABEL_SLACK = 8;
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

/**
 * How many icon-only tabs wide a tab must be to show its icon and its whole
 * label side by side, from the label's measured width.
 */
function compactGrow(labelWidth: number) {
  'worklet';
  if (labelWidth <= 0) return FALLBACK_GROW;
  const needed =
    2 * authSpacing.xs +
    ICON_SIZE +
    SMALL_GAP +
    Math.ceil(labelWidth) +
    LABEL_SLACK;
  return Math.max(1, needed / COMPACT_TAB);
}

/** Flex share of a tab: the active one grows while the pill is compact. */
function tabGrow(
  index: number,
  position: number,
  compact: number,
  grows: number[],
) {
  'worklet';
  const grow = interpolate(compact, [0, 1], [1, grows[index] ?? 1]);
  return 1 + (grow - 1) * activeness(index, position);
}

/** Width the compact pill needs so the active tab's label fits whole. */
function compactPillWidth(position: number, grows: number[]) {
  'worklet';
  let total = 0;
  for (let k = 0; k < grows.length; k += 1) {
    total += tabGrow(k, position, 1, grows);
  }
  return (
    total * COMPACT_TAB +
    TAB_GAP * (grows.length - 1) +
    2 * ROW_PADDING +
    2 * StyleSheet.hairlineWidth
  );
}

/**
 * Left edge and width of the highlight inside the row, worked out from the
 * same flex shares the tabs use so both always line up.
 */
function glideFrame(
  position: number,
  compact: number,
  grows: number[],
  rowWidth: number,
) {
  'worklet';
  const count = grows.length;
  let total = 0;
  for (let k = 0; k < count; k += 1) {
    total += tabGrow(k, position, compact, grows);
  }
  const unit = (rowWidth - TAB_GAP * (count - 1)) / total;
  const lefts: number[] = [];
  const widths: number[] = [];
  let x = 0;
  for (let k = 0; k < count; k += 1) {
    const w = tabGrow(k, position, compact, grows) * unit;
    lefts.push(x);
    widths.push(w);
    x += w + TAB_GAP;
  }
  const clamped = Math.max(0, Math.min(count - 1, position));
  const lo = Math.floor(clamped);
  const hi = Math.min(lo + 1, count - 1);
  const t = position - lo;
  return {
    left: lefts[lo] + (lefts[hi] - lefts[lo]) * t,
    width: widths[lo] + (widths[hi] - widths[lo]) * t,
  };
}

/**
 * Floating pill tab bar. While a tab's list scrolls down it shrinks to
 * icons only, the active tab keeping its name; scrolling up, reaching the
 * top or switching tabs brings it back to full size. On a tab change the
 * highlight glides over, the colours cross-fade and the new icon hops once.
 */
export function FloatingTabBar({
  state,
  descriptors,
  navigation,
  insets,
}: BottomTabBarProps) {
  const scroll = useTabBarCompact();
  const fallback = useSharedValue(0);
  const compact = scroll?.compact ?? fallback;
  const setCompact = scroll?.setCompact;
  const { width } = useWindowDimensions();

  const fullMargin = Math.max(authSpacing.lg, (width - FULL_MAX_WIDTH) / 2);
  const fullWidth = width - 2 * fullMargin;
  const bottom = Math.max(insets.bottom, authSpacing.md);
  const count = state.routes.length;

  const position = useSharedValue(state.index);
  useEffect(() => {
    setCompact?.(false);
    position.set(withSpring(state.index, GLIDE_SPRING));
  }, [state.index, setCompact, position]);

  // The labels are measured as rendered (system text size included), so the
  // compact pill makes the active tab exactly wide enough for its name.
  const labelWidths = useSharedValue<number[]>([]);
  const grows = useDerivedValue(() =>
    Array.from({ length: count }, (_, k) =>
      compactGrow(labelWidths.value[k] ?? 0),
    ),
  );
  const onLabelMeasured = (index: number, labelWidth: number) => {
    const next = [...labelWidths.get()];
    if (next[index] === labelWidth) return;
    next[index] = labelWidth;
    labelWidths.set(next);
  };

  const pillWidth = (compactValue: number, positionValue: number) => {
    'worklet';
    const compactWidth = Math.min(
      fullWidth,
      compactPillWidth(positionValue, grows.value),
    );
    return interpolate(compactValue, [0, 1], [fullWidth, compactWidth]);
  };

  const pillStyle = useAnimatedStyle(() => {
    const margin = (width - pillWidth(compact.value, position.value)) / 2;
    return {
      left: margin,
      right: margin,
      height: interpolate(compact.value, [0, 1], [FULL_HEIGHT, COMPACT_HEIGHT]),
    };
  }, [width, fullWidth]);

  const glideStyle = useAnimatedStyle(() => {
    const rowWidth =
      pillWidth(compact.value, position.value) -
      2 * StyleSheet.hairlineWidth -
      2 * ROW_PADDING;
    const frame = glideFrame(
      position.value,
      compact.value,
      grows.value,
      rowWidth,
    );
    return { left: ROW_PADDING + frame.left, width: frame.width };
  }, [fullWidth]);

  const labelOf = (key: string, name: string) => {
    const { options } = descriptors[key];
    return typeof options.tabBarLabel === 'string'
      ? options.tabBarLabel
      : (options.title ?? name);
  };

  return (
    <Animated.View style={[styles.pill, { bottom }, pillStyle]}>
      <View style={styles.clip}>
        <BlurView intensity={28} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={styles.tint} />
        <View
          pointerEvents="none"
          style={styles.measure}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          aria-hidden
        >
          {state.routes.map((route, index) => (
            <Text
              key={route.key}
              numberOfLines={1}
              maxFontSizeMultiplier={LABEL_MAX_SCALE}
              style={[styles.label, labelFontStyle()]}
              onLayout={(event) =>
                onLabelMeasured(index, event.nativeEvent.layout.width)
              }
            >
              {labelOf(route.key, route.name)}
            </Text>
          ))}
        </View>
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
              setCompact?.(false);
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
                compact={compact}
                grows={grows}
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
    </Animated.View>
  );
}

type TabButtonProps = {
  index: number;
  position: SharedValue<number>;
  compact: SharedValue<number>;
  grows: DerivedValue<number[]>;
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
  compact,
  grows,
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

  const growStyle = useAnimatedStyle(
    () => ({
      flexGrow: tabGrow(index, position.value, compact.value, grows.value),
    }),
    [index],
  );
  const fullStyle = useAnimatedStyle(() => ({ opacity: 1 - compact.value }));
  const smallStyle = useAnimatedStyle(() => ({ opacity: compact.value }));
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
  const smallLabelStyle = useAnimatedStyle(
    () => ({ opacity: activeness(index, position.value) }),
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
      style={[styles.tab, growStyle, pressStyle]}
    >
      {/* Both layouts sit on top of each other and cross-fade. */}
      <Animated.View
        pointerEvents="none"
        style={[styles.layer, styles.layerFull, fullStyle]}
      >
        {icon}
        <Animated.Text
          numberOfLines={1}
          maxFontSizeMultiplier={LABEL_MAX_SCALE}
          style={[styles.label, labelFont, labelColorStyle]}
        >
          {label}
        </Animated.Text>
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[styles.layer, styles.layerSmall, smallStyle]}
      >
        {icon}
        {focused ? (
          <Animated.Text
            numberOfLines={1}
            maxFontSizeMultiplier={LABEL_MAX_SCALE}
            style={[
              styles.label,
              styles.labelSmall,
              labelFont,
              labelColorStyle,
              smallLabelStyle,
            ]}
          >
            {label}
          </Animated.Text>
        ) : null}
      </Animated.View>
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
    paddingHorizontal: authSpacing.xs,
  },
  layerFull: {
    gap: 3,
  },
  layerSmall: {
    flexDirection: 'row',
    gap: SMALL_GAP,
  },
  measure: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 400,
    alignItems: 'flex-start',
    opacity: 0,
  },
  label: {
    fontSize: authTypography.control,
    fontWeight: '500',
  },
  labelSmall: {
    flexShrink: 1,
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
