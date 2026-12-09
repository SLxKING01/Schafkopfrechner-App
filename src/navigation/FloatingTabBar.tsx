import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import { isLoaded } from 'expo-font';
import { useEffect } from 'react';
import {
  StyleSheet,
  Text,
  type TextStyle,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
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
const COMPACT_WIDTH = 280;
/** Share of the compact pill the active tab gets next to the icon-only ones. */
const ACTIVE_GROW = 2.6;

/**
 * Floating pill tab bar. While a tab's list scrolls down it shrinks to
 * icons only, the active tab keeping its name; scrolling up, reaching the
 * top or switching tabs brings it back to full size.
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
  const compactMargin = Math.max(fullMargin, (width - COMPACT_WIDTH) / 2);
  const bottom = Math.max(insets.bottom, authSpacing.md);

  useEffect(() => {
    setCompact?.(false);
  }, [state.index, setCompact]);

  const pillStyle = useAnimatedStyle(
    () => ({
      left: interpolate(compact.value, [0, 1], [fullMargin, compactMargin]),
      right: interpolate(compact.value, [0, 1], [fullMargin, compactMargin]),
      height: interpolate(compact.value, [0, 1], [FULL_HEIGHT, COMPACT_HEIGHT]),
    }),
    [fullMargin, compactMargin],
  );

  return (
    <Animated.View style={[styles.pill, { bottom }, pillStyle]}>
      <View style={styles.clip}>
        <BlurView intensity={28} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={styles.tint} />
        <View style={styles.row} accessibilityRole="tablist">
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const focused = state.index === index;
            const label =
              typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : (options.title ?? route.name);
            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              setCompact?.(false);
              if (!focused && !event.defaultPrevented) {
                navigation.navigate(route.name, route.params);
              }
            };
            const onLongPress = () => {
              navigation.emit({ type: 'tabLongPress', target: route.key });
            };
            return (
              <TabButton
                key={route.key}
                compact={compact}
                focused={focused}
                label={label}
                badge={options.tabBarBadge}
                renderIcon={(color) =>
                  options.tabBarIcon?.({ focused, color, size: 24 })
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
  compact: SharedValue<number>;
  focused: boolean;
  label: string;
  badge?: string | number;
  renderIcon: (color: string) => React.ReactNode;
  onPress: () => void;
  onLongPress: () => void;
};

function TabButton({
  compact,
  focused,
  label,
  badge,
  renderIcon,
  onPress,
  onLongPress,
}: TabButtonProps) {
  const { onPressIn, onPressOut, pressStyle } = usePressFeedback();
  const color = focused ? authColors.goldHighlight : authColors.textSecondary;
  const labelFont: TextStyle | undefined = isLoaded(authFontFamilies[500])
    ? { fontFamily: authFontFamilies[500], fontWeight: 'normal' }
    : undefined;

  const growStyle = useAnimatedStyle(
    () => ({
      flexGrow: focused
        ? interpolate(compact.value, [0, 1], [1, ACTIVE_GROW])
        : 1,
    }),
    [focused],
  );
  const fullStyle = useAnimatedStyle(() => ({ opacity: 1 - compact.value }));
  const smallStyle = useAnimatedStyle(() => ({ opacity: compact.value }));

  const icon = (
    <View>
      {renderIcon(color)}
      {badge !== undefined ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </View>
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
      style={[styles.tab, focused && styles.tabActive, growStyle, pressStyle]}
    >
      {/* Both layouts sit on top of each other and cross-fade. */}
      <Animated.View
        pointerEvents="none"
        style={[styles.layer, styles.layerFull, fullStyle]}
      >
        {icon}
        <Text numberOfLines={1} style={[styles.label, labelFont, { color }]}>
          {label}
        </Text>
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[styles.layer, styles.layerSmall, smallStyle]}
      >
        {icon}
        {focused ? (
          <Text
            numberOfLines={1}
            style={[styles.label, styles.labelSmall, labelFont, { color }]}
          >
            {label}
          </Text>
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
    gap: 2,
    padding: authSpacing.xs + 1,
  },
  tab: {
    flexBasis: 0,
    borderRadius: authRadius.pill,
    minWidth: 44,
  },
  tabActive: {
    backgroundColor: authColors.selectedSurface,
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
    gap: 6,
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
