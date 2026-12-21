import { Pressable, StyleSheet, View } from 'react-native';

import { authColors, authInteraction, authSpacing } from '../../theme';
import { authTypography } from '../../theme/typography';
import { AppText } from '../ui/AppText';

type StatBarProps = {
  label: string;
  /** Small text after the label, such as "7 · 14,3 %". */
  meta?: string;
  value: string;
  /**
   * signed: −1…1 from the middle, gains green to the right, losses red to
   * the left. share: 0…1 from the left, such as a win rate.
   */
  fraction: number;
  kind?: 'signed' | 'share';
  divided?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  onPress?: () => void;
};

/**
 * One line of a statistics list as a bar: what it is and its value on top,
 * a thin track below. The same piece for game types, roles, suits and
 * positions, so the pages read alike.
 */
export function StatBar({
  label,
  meta,
  value,
  fraction,
  kind = 'signed',
  divided = false,
  accessibilityLabel,
  accessibilityHint,
  onPress,
}: StatBarProps) {
  const share = Math.max(0, Math.min(1, Math.abs(fraction)));
  const gain = kind === 'share' || fraction > 0;
  const loss = kind === 'signed' && fraction < 0;
  const fill =
    kind === 'share'
      ? { left: 0, width: `${share * 100}%` as const }
      : gain
        ? { left: '50%' as const, width: `${share * 50}%` as const }
        : { right: '50%' as const, width: `${share * 50}%` as const };
  const content = (
    <>
      <View style={styles.head}>
        <AppText style={styles.label} numberOfLines={1}>
          {label}
          {meta ? <AppText style={styles.meta}> {meta}</AppText> : null}
        </AppText>
        <AppText
          style={[
            styles.value,
            kind === 'signed' && gain && styles.positive,
            loss && styles.negative,
          ]}
        >
          {value}
        </AppText>
      </View>
      <View style={styles.track}>
        {kind === 'signed' ? <View style={styles.zero} /> : null}
        {share > 0 ? (
          <View
            testID="stat-bar-fill"
            style={[
              styles.fill,
              fill,
              {
                backgroundColor: loss
                  ? authColors.errorText
                  : authColors.accentGreen,
              },
            ]}
          />
        ) : null}
      </View>
    </>
  );
  const label11y =
    accessibilityLabel ?? `${label}, ${meta ? `${meta}, ` : ''}${value}`;
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label11y}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        divided && styles.divided,
        pressed && authInteraction.pressed,
      ]}
    >
      {content}
    </Pressable>
  ) : (
    <View
      accessible
      accessibilityLabel={label11y}
      style={[styles.row, divided && styles.divided]}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: 6,
    paddingHorizontal: authSpacing.md,
    paddingVertical: authSpacing.sm + 2,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: authColors.listSeparator,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: authSpacing.sm,
  },
  label: {
    flex: 1,
    minWidth: 0,
    fontSize: authTypography.label,
    fontWeight: '700',
  },
  meta: {
    fontSize: authTypography.caption,
    fontWeight: '400',
    color: authColors.textMutedGreen,
  },
  value: {
    fontSize: authTypography.label,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  positive: { color: authColors.accentGreen },
  negative: { color: authColors.errorText },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(245,245,245,0.08)',
    overflow: 'hidden',
  },
  zero: {
    position: 'absolute',
    left: '50%',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: authColors.listSeparator,
  },
  fill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 3 },
});
