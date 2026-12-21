import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { usePressFeedback } from '../../hooks/usePressFeedback';
import { authControlSizes, authShadows, authTextStyles } from '../../theme';
import { authColors } from '../../theme/colors';
import { authRadius, authSpacing } from '../../theme/spacing';
import { authTypography } from '../../theme/typography';
import { AppText } from '../ui/AppText';

type GoldButtonProps = {
  title: string;
  onPress: () => void;
  accessibilityHint?: string;
  accessibilityLabel?: string;
  /** Lower button with smaller text, e.g. two side by side in a card. */
  compact?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  loading?: boolean;
  style?: ViewStyle;
};

export function GoldButton({
  title,
  onPress,
  accessibilityHint,
  accessibilityLabel,
  compact = false,
  disabled = false,
  icon,
  loading = false,
  style,
}: GoldButtonProps) {
  const blocked = disabled || loading;
  const { onPressIn, onPressOut, pressStyle } = usePressFeedback(blocked);

  return (
    <Animated.View style={[style, pressStyle]}>
      <Pressable
        accessibilityHint={accessibilityHint}
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityRole="button"
        accessibilityState={{ disabled: disabled || loading, busy: loading }}
        disabled={disabled || loading}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
      >
        <LinearGradient
          // A locked button must not look ready to press.
          colors={
            disabled
              ? [authColors.disabled, authColors.disabled]
              : [authColors.goldHighlight, authColors.gold, '#B88920']
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.button,
            compact && styles.compact,
            disabled && styles.disabled,
          ]}
        >
          {loading ? (
            <ActivityIndicator color={authColors.onGold} size="small" />
          ) : (
            icon
          )}
          <AppText
            numberOfLines={1}
            style={[
              styles.text,
              compact && styles.compactText,
              disabled && styles.disabledText,
            ]}
          >
            {title}
          </AppText>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    borderRadius: authRadius.pill,
    ...authShadows.gold,
    flexDirection: 'row',
    gap: authSpacing.sm,
    justifyContent: 'center',
    minHeight: authControlSizes.primaryButton,
    paddingHorizontal: authSpacing.xl,
  },
  compact: {
    minHeight: authControlSizes.touch,
    paddingHorizontal: authSpacing.lg,
  },
  compactText: { fontSize: authTypography.label },
  disabled: { elevation: 0, shadowOpacity: 0 },
  disabledText: { color: authColors.textFaint },
  text: {
    ...authTextStyles.button,
    color: authColors.onGold,
  },
});
