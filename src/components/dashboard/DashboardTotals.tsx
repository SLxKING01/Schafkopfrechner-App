import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  authColors as c,
  authControlSizes,
  authInteraction,
  authSpacing as space,
  authTextStyles,
} from '../../theme';
import { formatOverviewMoney } from '../../utils/gameOverview';
import { AppText } from '../ui/AppText';

const HINT = 'Öffnet die Statistik. Spielergebnisse ohne Stock und Zahlungen.';

/** Balance, games and win rate in one compact card. */
export function DashboardTotals({
  balance,
  count,
  wins,
  known,
  onPress,
  caption,
  captionAction,
  countLabel = 'Spiele gesamt',
  countShort = 'Spiele',
}: {
  balance: number;
  count: number;
  wins: number;
  known: boolean;
  onPress: () => void;
  /** Only shown when there is something to say, e.g. to guests. */
  caption?: string;
  /** Sits right under the caption, e.g. the sign-in link it asks for. */
  captionAction?: ReactNode;
  /** Watten counts Partien instead of Spiele. */
  countLabel?: string;
  countShort?: string;
}) {
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= 1.3;
  const balanceValue = known
    ? `${balance > 0 ? '+' : ''}${formatOverviewMoney(balance)}`
    : '–';
  const side = [
    {
      label: countLabel,
      short: countShort,
      value: known ? String(count) : '–',
    },
    {
      label: 'Gewinnquote',
      short: 'Quote',
      value:
        known && count
          ? `${((wins / count) * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })}\u00a0%`
          : '–',
    },
  ];
  return (
    <View style={s.wrap}>
      <View style={[s.card, stacked && s.stacked]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Gesamtbilanz: ${balanceValue}`}
          accessibilityHint={HINT}
          onPress={onPress}
          style={({ pressed }) => [
            s.balance,
            pressed && authInteraction.pressed,
          ]}
        >
          <AppText style={s.label}>Gesamtbilanz</AppText>
          <AppText
            style={s.balanceValue}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {balanceValue}
          </AppText>
        </Pressable>
        {side.map((item) => (
          <Pressable
            key={item.label}
            accessibilityRole="button"
            accessibilityLabel={`${item.label}: ${item.value}`}
            accessibilityHint={HINT}
            onPress={onPress}
            style={({ pressed }) => [
              s.item,
              !stacked && s.separator,
              pressed && authInteraction.pressed,
            ]}
          >
            <AppText style={s.value}>{item.value}</AppText>
            <AppText style={s.label}>{item.short}</AppText>
          </Pressable>
        ))}
      </View>
      {caption ? <AppText style={s.caption}>{caption}</AppText> : null}
      {captionAction}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: space.xs },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.borderSoft,
    backgroundColor: c.surfaceElevated,
  },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  balance: { flex: 1, minWidth: 0, minHeight: authControlSizes.touch },
  balanceValue: {
    ...authTextStyles.title,
    fontVariant: ['tabular-nums'],
    color: c.textPrimary,
  },
  item: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 56,
    minHeight: authControlSizes.touch,
    paddingLeft: space.md,
  },
  separator: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: c.borderSoft,
  },
  value: { ...authTextStyles.subhead, fontWeight: '700', color: c.textPrimary },
  label: { ...authTextStyles.caption },
  caption: { ...authTextStyles.caption, textAlign: 'center' },
});
