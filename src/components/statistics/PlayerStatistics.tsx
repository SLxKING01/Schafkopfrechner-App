import { ChevronRight } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { authColors, authInteraction, authSpacing } from '../../theme';
import { authTypography } from '../../theme/typography';
import { formatRoundGameType } from '../../utils/cardSuits';
import {
  groupStatistics,
  type StatisticsEntry,
  summarizeStatistics,
} from '../../utils/statistics';
import { AppIcon } from '../ui/AppIcon';
import { AppText } from '../ui/AppText';
import { PersonalBalanceOverview } from './PersonalBalanceOverview';
import { money, rate, StatNote } from './StatisticsPanels';

export function PlayerStatistics({
  entries,
  onOpenType,
  onOpenPositions,
  title,
}: {
  entries: StatisticsEntry[];
  onOpenType: (gameType: string) => void;
  onOpenPositions: () => void;
  /** Heading of the balance, e.g. "Bilanz als Gast". */
  title?: string;
}) {
  const summary = useMemo(() => summarizeStatistics(entries), [entries]);
  const types = useMemo(
    () => groupStatistics(entries, (r) => r.type),
    [entries],
  );
  if (!entries.length) {
    return <StatNote>Noch keine gespielten Spiele für diese Person.</StatNote>;
  }
  return (
    <>
      <PersonalBalanceOverview
        entries={entries}
        summary={summary}
        title={title}
      />
      <View style={styles.section}>
        <AppText accessibilityRole="header" style={styles.heading}>
          Spielarten
        </AppText>
        <View style={styles.list}>
          {types.map((type, i) => {
            const name = formatRoundGameType(type.id);
            const count = type.summary.count;
            const quote = rate(type.summary.wins, type.summary.knownResults);
            const balance = type.summary.balance;
            return (
              <Pressable
                key={type.id}
                accessibilityRole="button"
                accessibilityLabel={`${name}, ${count} ${count === 1 ? 'Spiel' : 'Spiele'}, ${quote} gewonnen, ${money(balance)}`}
                accessibilityHint="Öffnet die Details dieser Spielart"
                onPress={() => onOpenType(type.id)}
                style={({ pressed }) => [
                  styles.row,
                  i > 0 && styles.divided,
                  pressed && authInteraction.pressed,
                ]}
              >
                <AppText style={styles.name} numberOfLines={1}>
                  {name} <AppText style={styles.count}>{count}</AppText>
                </AppText>
                <AppText style={styles.rate}>{quote}</AppText>
                <AppText
                  style={[
                    styles.balance,
                    balance > 0 && styles.positive,
                    balance < 0 && styles.negative,
                  ]}
                >
                  {money(balance)}
                </AppText>
                <AppIcon
                  icon={ChevronRight}
                  size="sm"
                  color={authColors.goldHighlight}
                />
              </Pressable>
            );
          })}
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Nach Spielposition"
        onPress={onOpenPositions}
        style={({ pressed }) => [
          styles.list,
          styles.row,
          pressed && authInteraction.pressed,
        ]}
      >
        <AppText style={styles.name}>Nach Spielposition</AppText>
        <AppIcon
          icon={ChevronRight}
          size="sm"
          color={authColors.goldHighlight}
        />
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: authSpacing.sm },
  heading: {
    marginLeft: authSpacing.xs,
    fontSize: authTypography.button,
    fontWeight: '800',
  },
  list: {
    borderWidth: 1,
    borderColor: authColors.borderSoft,
    borderRadius: 18,
    backgroundColor: authColors.surfaceElevated,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: authSpacing.sm,
    minHeight: 52,
    paddingLeft: authSpacing.md,
    paddingRight: authSpacing.sm,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: authColors.listSeparator,
  },
  name: {
    flex: 1,
    minWidth: 0,
    fontSize: authTypography.button,
    fontWeight: '700',
  },
  count: {
    fontSize: authTypography.caption,
    fontWeight: '400',
    color: authColors.textMutedGreen,
  },
  rate: {
    width: 56,
    textAlign: 'right',
    fontSize: authTypography.control,
    color: authColors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  balance: {
    minWidth: 76,
    textAlign: 'right',
    fontSize: authTypography.label,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  positive: { color: authColors.accentGreen },
  negative: { color: authColors.errorText },
});
