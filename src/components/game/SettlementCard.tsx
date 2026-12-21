import { Check } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AnimatedPressable,
  usePressFeedback,
} from '../../hooks/usePressFeedback';
import { authColors } from '../../theme/colors';
import { authControlSizes, authRadius, authSpacing } from '../../theme/spacing';
import { authTypography } from '../../theme/typography';
import { AppIcon } from '../ui/AppIcon';
import { AppText } from '../ui/AppText';

export type SettlementCardAction = {
  label: string;
  onPress: () => void;
  /** The one action this payment waits for, such as PayPal. */
  primary?: boolean;
  disabled?: boolean;
};

type SettlementCardProps = {
  from: string;
  to: string;
  amount: string;
  /** Replaces "from → to", e.g. "Du zahlst Havi". */
  title?: string;
  /**
   * mine: the signed-in player's own payment, highlighted.
   * other: someone else's payment, kept quiet.
   */
  tone?: 'default' | 'mine' | 'other';
  isPaid?: boolean;
  onMarkPaid?: () => void;
  /** A short state such as "Gemeldet"; nothing is shown for a plain open payment. */
  tag?: string;
  actions?: SettlementCardAction[];
  /** Shown below the card once it is opened, such as the payment history. */
  details?: ReactNode;
  expanded?: boolean;
  onToggle?: () => void;
  /** The first row of the list has no line above it. */
  first?: boolean;
  children?: ReactNode;
};

/**
 * One payment as a slim row to tick off: a circle, "from → to", the amount.
 * Paid rows stay in the list, grey and struck through; another tap on the
 * circle opens them again.
 */
export function SettlementCard({
  from,
  to,
  amount,
  title,
  tone = 'default',
  isPaid = false,
  onMarkPaid,
  tag,
  actions = [],
  details,
  expanded = false,
  onToggle,
  first = false,
  children,
}: SettlementCardProps) {
  const label = `${from} an ${to}, ${amount}: ${isPaid ? 'Zahlung wieder öffnen' : 'als bezahlt markieren'}`;
  const circle = (
    <View style={[styles.check, isPaid && styles.checkDone]}>
      {isPaid ? (
        <AppIcon
          icon={Check}
          size="xs"
          weight="strong"
          color={authColors.accentGreen}
        />
      ) : null}
    </View>
  );
  const text = (
    <View style={styles.row}>
      <AppText
        selectable
        numberOfLines={1}
        style={[
          styles.title,
          tone === 'other' && styles.titleOther,
          isPaid && styles.muted,
        ]}
      >
        {title ?? `${from} → ${to}`}
      </AppText>
      <AppText
        selectable
        style={[
          styles.amount,
          tone === 'mine' && !isPaid && styles.amountMine,
          isPaid && styles.amountDone,
        ]}
      >
        {amount}
      </AppText>
    </View>
  );
  const hasFooter = !!tag || actions.length > 0;
  return (
    <View style={[styles.item, !first && styles.divided]}>
      <View style={[styles.line, isPaid && styles.done]}>
        {onMarkPaid ? (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={label}
            accessibilityState={{ checked: isPaid }}
            hitSlop={10}
            onPress={onMarkPaid}
          >
            {circle}
          </Pressable>
        ) : (
          circle
        )}
        {onToggle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${title ?? `${from} an ${to}`}, ${amount}`}
            accessibilityHint="Zeigt Verlauf und weitere Aktionen"
            accessibilityState={{ expanded }}
            onPress={onToggle}
            style={styles.grow}
          >
            {text}
          </Pressable>
        ) : (
          <View style={styles.grow}>{text}</View>
        )}
      </View>
      {hasFooter ? (
        <View style={styles.footer}>
          {tag ? (
            <View style={styles.tag}>
              <AppText style={styles.tagText}>{tag}</AppText>
            </View>
          ) : (
            <View />
          )}
          <View style={styles.actions}>
            {actions.map((action) => (
              <SmallButton key={action.label} {...action} />
            ))}
          </View>
        </View>
      ) : null}
      {children ? <View style={styles.extra}>{children}</View> : null}
      {expanded && details ? <View style={styles.extra}>{details}</View> : null}
    </View>
  );
}

function SmallButton({
  label,
  onPress,
  primary = false,
  disabled = false,
  accessibilityLabel,
}: SettlementCardAction & { accessibilityLabel?: string }) {
  const { onPressIn, onPressOut, pressStyle } = usePressFeedback(disabled);
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[styles.chip, primary && styles.chipPrimary, pressStyle]}
    >
      <AppText style={[styles.chipText, primary && styles.chipTextPrimary]}>
        {label}
      </AppText>
    </AnimatedPressable>
  );
}

const CHECK = 26;

const styles = StyleSheet.create({
  item: {
    gap: authSpacing.sm,
    paddingHorizontal: authSpacing.md,
    paddingVertical: authSpacing.md,
  },
  divided: {
    borderTopColor: authColors.borderSoft,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  line: { alignItems: 'center', flexDirection: 'row', gap: authSpacing.md },
  done: { opacity: 0.55 },
  grow: { flex: 1, minWidth: 0 },
  row: { alignItems: 'center', flexDirection: 'row', gap: authSpacing.sm },
  check: {
    alignItems: 'center',
    borderColor: authColors.accentGreen,
    borderRadius: CHECK / 2,
    borderWidth: 1.5,
    height: CHECK,
    justifyContent: 'center',
    width: CHECK,
  },
  checkDone: { backgroundColor: 'rgba(107,163,110,0.25)' },
  title: {
    color: authColors.textPrimary,
    flex: 1,
    fontSize: authTypography.body,
    fontWeight: '800',
    minWidth: 0,
  },
  titleOther: { fontWeight: '600' },
  amount: {
    color: authColors.goldHighlight,
    fontSize: authTypography.body,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
  },
  amountMine: { fontSize: authTypography.subhead },
  amountDone: {
    color: authColors.textMuted,
    textDecorationLine: 'line-through',
  },
  muted: { color: authColors.textSecondary },
  footer: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: authSpacing.sm,
    justifyContent: 'space-between',
    paddingLeft: CHECK + authSpacing.md,
  },
  tag: {
    backgroundColor: 'rgba(212, 175, 55, 0.16)',
    borderRadius: authRadius.sm,
    flexShrink: 1,
    paddingHorizontal: authSpacing.sm,
    paddingVertical: 2,
  },
  tagText: {
    color: authColors.goldHighlight,
    fontSize: authTypography.caption,
  },
  actions: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 0,
    flexWrap: 'wrap',
    gap: authSpacing.sm,
    justifyContent: 'flex-end',
  },
  chip: {
    backgroundColor: authColors.control,
    borderColor: authColors.borderGold,
    borderRadius: authRadius.pill,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: authControlSizes.touch,
    paddingHorizontal: authSpacing.lg,
  },
  chipPrimary: {
    backgroundColor: authColors.gold,
    borderColor: authColors.gold,
  },
  chipText: {
    color: authColors.textPrimary,
    fontSize: authTypography.caption,
    fontWeight: '700',
  },
  chipTextPrimary: { color: authColors.onGold },
  extra: {
    alignItems: 'flex-start',
    gap: authSpacing.sm,
    paddingLeft: CHECK + authSpacing.md,
  },
});
