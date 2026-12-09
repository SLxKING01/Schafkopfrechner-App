import { ChevronRight } from 'lucide-react-native';
import {
  ActivityIndicator,
  type PressableProps,
  StyleSheet,
  type ViewStyle,
} from 'react-native';

import {
  AnimatedPressable,
  usePressFeedback,
} from '../../hooks/usePressFeedback';
import { authColors } from '../../theme/colors';
import { authTypography } from '../../theme/typography';
import { AppIcon } from '../ui/AppIcon';
import { AppText } from '../ui/AppText';

type Props = Pick<
  PressableProps,
  | 'accessibilityHint'
  | 'accessibilityLabel'
  | 'disabled'
  | 'hitSlop'
  | 'onPress'
> & {
  title: string;
  loading?: boolean;
  style?: ViewStyle;
};

const gold = authColors.goldHighlight;

export function GameActionButton({
  title,
  loading = false,
  disabled,
  style,
  ...props
}: Props) {
  const blocked = disabled || loading;
  const { onPressIn, onPressOut, pressStyle } = usePressFeedback(blocked);
  return (
    <AnimatedPressable
      {...props}
      accessibilityRole="button"
      accessibilityState={{ disabled: blocked, busy: loading }}
      disabled={blocked}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[styles.button, style, pressStyle]}
    >
      <AppText style={styles.text}>{title}</AppText>
      {loading ? (
        <ActivityIndicator color={gold} size="small" />
      ) : (
        <AppIcon icon={ChevronRight} size="sm" weight="strong" color={gold} />
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(242, 201, 76, 0.22)',
    backgroundColor: 'rgba(242, 201, 76, 0.14)',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    minHeight: 44,
  },
  text: {
    color: gold,
    fontSize: authTypography.label,
    fontWeight: '600',
    flexShrink: 1,
  },
});
