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
import { StatBar } from './StatBar';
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
  const maxBalance = Math.max(
    1,
    ...types.map((type) => Math.abs(type.summary.balance)),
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
              <StatBar
                key={type.id}
                label={name}
                meta={`· ${count}`}
                value={money(balance)}
                fraction={balance / maxBalance}
                divided={i > 0}
                accessibilityLabel={`${name}, ${count} ${count === 1 ? 'Spiel' : 'Spiele'}, ${quote} gewonnen, ${money(balance)}`}
                accessibilityHint="Öffnet die Details dieser Spielart"
                onPress={() => onOpenType(type.id)}
              />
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
  name: {
    flex: 1,
    minWidth: 0,
    fontSize: authTypography.button,
    fontWeight: '700',
  },
});
