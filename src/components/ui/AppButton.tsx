import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  type PressableProps,
  type StyleProp,
  StyleSheet,
  type ViewStyle,
} from 'react-native';

import {
  AnimatedPressable,
  usePressFeedback,
} from '../../hooks/usePressFeedback';
import { authColors, authControlSizes, theme } from '../../theme';
import { AppText } from './AppText';

type AppButtonVariant = 'primary' | 'secondary' | 'danger';

type AppButtonProps = {
  title: string;
  onPress: PressableProps['onPress'];
  variant?: AppButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Shown before the title (hidden while loading). */
  icon?: ReactNode;
  /** Screen-reader label when it should say more than the visible title. */
  accessibilityLabel?: string;
};

export function AppButton({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
  icon,
  accessibilityLabel,
}: AppButtonProps) {
  const { onPressIn, onPressOut, pressStyle } = usePressFeedback();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[
        styles.base,
        styles[variant],
        disabled && styles.disabled,
        style,
        pressStyle,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          color={
            variant === 'secondary'
              ? theme.colors.secondaryText
              : variant === 'danger'
                ? authColors.errorText
                : theme.colors.primaryText
          }
        />
      ) : (
        icon
      )}
      <AppText
        numberOfLines={1}
        style={[
          styles.text,
          variant === 'secondary' ? styles.secondaryText : undefined,
          variant === 'danger' ? styles.dangerText : undefined,
          disabled ? styles.disabledText : undefined,
        ]}
      >
        {title}
      </AppText>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    borderRadius: theme.radius.md,
    justifyContent: 'center',
    minHeight: authControlSizes.touch,
    borderCurve: 'continuous',
    flexDirection: 'row',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
  },
  primary: {
    backgroundColor: theme.colors.primary,
  },
  // Secondary and danger actions are outlined so the gold primary stays the
  // single most prominent action on a screen.
  secondary: {
    backgroundColor: theme.colors.secondary,
    borderColor: authColors.borderGold,
    borderWidth: 1,
  },
  danger: {
    backgroundColor: authColors.errorBackground,
    borderColor: authColors.errorBorder,
    borderWidth: 1,
  },
  disabled: {
    backgroundColor: theme.colors.disabled,
  },
  text: {
    color: theme.colors.primaryText,
    fontWeight: '600',
  },
  secondaryText: {
    color: theme.colors.secondaryText,
  },
  dangerText: { color: authColors.errorText },
  disabledText: {
    color: theme.colors.disabledText,
  },
});
