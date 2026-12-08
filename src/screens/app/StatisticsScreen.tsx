import { BarChart3, Check, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AuthBackground } from '../../components/auth/AuthBackground';
import { EmptyGameState } from '../../components/game/EmptyGameState';
import { PlayerStatistics } from '../../components/statistics/PlayerStatistics';
import {
  StatAction,
  StatHeading,
  StatNote,
  StatPanel,
} from '../../components/statistics/StatisticsPanels';
import { TableStatisticsView } from '../../components/statistics/TableStatisticsView';
import { WattenPlayerStatistics } from '../../components/statistics/WattenStatistics';
import { AppIcon } from '../../components/ui/AppIcon';
import { AppText } from '../../components/ui/AppText';
import { InteractionSheet } from '../../components/ui/InteractionSheet';
import { PageHeader } from '../../components/ui/PageHeader';
import { useOverviewNavigation } from '../../hooks/useOverviewNavigation';
import {
  statisticsGames,
  type StatisticsPeriod,
  statisticsPeriods,
  usePersonalStatistics,
} from '../../hooks/usePersonalStatistics';
import {
  authColors,
  authControlSizes,
  authInteraction,
  authSpacing,
} from '../../theme';
import { authTypography } from '../../theme/typography';
import type { StatisticsMode } from '../../utils/statistics';

export function StatisticsScreen() {
  const [tableId, setTableId] = useState<string>();
  const [period, setPeriod] = useState<StatisticsPeriod>('month');
  const [picker, setPicker] = useState<'scope' | 'period' | 'game'>();
  const [chosenGame, setChosenGame] = useState<StatisticsMode>();
  // Only players who played both games pick one; otherwise it is the one
  // they played.
  const { userId, tables, personal, counts, byGame } =
    usePersonalStatistics(period);
  const bothGames = counts.schafkopf > 0 && counts.watten > 0;
  const game: StatisticsMode =
    chosenGame && bothGames
      ? chosenGame
      : counts.watten > 0 && !counts.schafkopf
        ? 'watten'
        : 'schafkopf';
  const entries = byGame[game];
  const {
    openTables,
    openStatisticsRound,
    openStatisticsGameType,
    openStatisticsPositions,
  } = useOverviewNavigation();
  const table = tables.find((item) => item.id === tableId);

  function selectTable(id?: string) {
    setTableId(id);
    setPicker(undefined);
  }

  function changePeriod(next: StatisticsPeriod) {
    setPeriod(next);
    setPicker(undefined);
  }

  function changeGame(next: StatisticsMode) {
    setChosenGame(next);
    setPicker(undefined);
  }

  const header = <PageHeader title="Statistik" />;
  const filters = tables.length ? (
    <View style={styles.filters}>
      <FilterField
        label="Auswertung auswählen"
        value={table?.name ?? 'Mein Spiel'}
        expanded={picker === 'scope'}
        onPress={() => setPicker('scope')}
      />
      {table || !bothGames ? null : (
        <FilterField
          label="Spiel auswählen"
          value={statisticsGames.find((item) => item.id === game)!.label}
          expanded={picker === 'game'}
          onPress={() => setPicker('game')}
        />
      )}
      {table ? null : (
        <FilterField
          label="Zeitraum auswählen"
          value={statisticsPeriods.find((item) => item.id === period)!.label}
          expanded={picker === 'period'}
          onPress={() => setPicker('period')}
        />
      )}
    </View>
  ) : null;

  return (
    <AuthBackground withEdgeBorder={false}>
      <ScrollView
        key={table?.id ?? 'overview'}
        style={styles.scroll}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.top}>
          {header}
          {filters}
        </View>
        {table ? (
          <TableStatisticsView
            key={table.id}
            table={table}
            onOpen={(round) => openStatisticsRound(table, round)}
          />
        ) : !personal.hasIdentity ? (
          <>
            <EmptyGameState
              icon={BarChart3}
              title="Noch keine persönliche Statistik"
              message={
                userId
                  ? 'Sobald dir ein Spielerplatz am Tisch zugeordnet ist, siehst du hier deine Spiele.'
                  : 'Starte einen Tisch, an dem du selbst mitspielst. Deine Spiele erscheinen dann hier.'
              }
            />
            <StatAction onPress={openTables}>Zu deinen Tischen</StatAction>
          </>
        ) : !entries.length ? (
          <StatPanel>
            <StatHeading>
              {game === 'watten'
                ? 'Keine Partien im gewählten Zeitraum'
                : 'Keine Spiele im gewählten Zeitraum'}
            </StatHeading>
            {period === 'month' && counts[game] > 0 ? (
              <StatAction onPress={() => changePeriod('all')}>
                Gesamten Zeitraum anzeigen
              </StatAction>
            ) : null}
          </StatPanel>
        ) : game === 'watten' ? (
          <WattenPlayerStatistics
            key={period}
            entries={entries}
            tables={tables}
            title={userId ? undefined : 'Bilanz als Gast'}
          />
        ) : (
          <PlayerStatistics
            key={period}
            entries={entries}
            onOpenType={(gameType) => openStatisticsGameType(gameType, period)}
            onOpenPositions={() => openStatisticsPositions(period)}
            title={userId ? undefined : 'Bilanz als Gast'}
          />
        )}
      </ScrollView>
      {picker ? (
        <InteractionSheet visible onClose={() => setPicker(undefined)}>
          <ScrollView contentContainerStyle={styles.picker}>
            <StatHeading>
              {picker === 'scope'
                ? 'Auswertung auswählen'
                : picker === 'game'
                  ? 'Spiel auswählen'
                  : 'Zeitraum auswählen'}
            </StatHeading>
            {picker === 'game' ? (
              statisticsGames.map((item) => (
                <PickerRow
                  key={item.id}
                  title={item.label}
                  subtitle={
                    item.id === 'watten'
                      ? `${counts.watten} ${counts.watten === 1 ? 'Partie' : 'Partien'}`
                      : `${counts.schafkopf} ${counts.schafkopf === 1 ? 'Spiel' : 'Spiele'}`
                  }
                  selected={item.id === game}
                  onPress={() => changeGame(item.id)}
                />
              ))
            ) : picker === 'period' ? (
              statisticsPeriods.map((item) => (
                <PickerRow
                  key={item.id}
                  title={item.title}
                  selected={item.id === period}
                  onPress={() => changePeriod(item.id)}
                />
              ))
            ) : (
              <>
                <PickerRow
                  title="Mein Spiel"
                  subtitle="Meine Spiele über alle zugeordneten Tische"
                  selected={!table}
                  onPress={() => selectTable()}
                />
                {tables.length ? (
                  <StatNote>Tische · vollständiger Verlauf</StatNote>
                ) : null}
                {tables.map((item) => (
                  <PickerRow
                    key={item.id}
                    title={item.name}
                    subtitle={
                      item.mode === 'watten'
                        ? `Watten · ${item.rounds.length} ${item.rounds.length === 1 ? 'Partie' : 'Partien'}`
                        : `${item.rounds.length} ${item.rounds.length === 1 ? 'Spiel' : 'Spiele'}`
                    }
                    selected={item.id === table?.id}
                    onPress={() => selectTable(item.id)}
                  />
                ))}
              </>
            )}
          </ScrollView>
        </InteractionSheet>
      ) : null}
    </AuthBackground>
  );
}

function FilterField({
  label,
  value,
  expanded,
  disabled = false,
  onPress,
}: {
  label: string;
  value: string;
  expanded: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={{ text: value }}
      accessibilityState={{ expanded, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.filter,
        pressed && authInteraction.pressed,
        disabled && authInteraction.disabled,
      ]}
    >
      <AppText style={styles.filterValue} numberOfLines={1}>
        {value}
      </AppText>
      {disabled ? null : (
        <AppIcon
          icon={ChevronDown}
          size="sm"
          color={authColors.goldHighlight}
        />
      )}
    </Pressable>
  );
}

function PickerRow({
  title,
  subtitle,
  selected,
  onPress,
}: {
  title: string;
  subtitle?: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pickerRow,
        selected && styles.selected,
        pressed && authInteraction.pressed,
      ]}
    >
      <View style={styles.pickerText}>
        <AppText style={styles.filterValue}>{title}</AppText>
        {subtitle ? <StatNote>{subtitle}</StatNote> : null}
      </View>
      {selected ? (
        <AppIcon icon={Check} size="sm" color={authColors.goldHighlight} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: authSpacing.lgPlus,
    paddingTop: authSpacing.sm,
    paddingBottom: 120,
    gap: authSpacing.lgPlus,
  },
  top: { gap: authSpacing.md },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: authSpacing.sm },
  // Compact chips instead of two wide fields.
  filter: {
    maxWidth: '100%',
    minHeight: authControlSizes.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: authSpacing.xs,
    paddingHorizontal: authSpacing.md,
    borderWidth: 1,
    borderColor: authColors.borderGold,
    borderRadius: 999,
    backgroundColor: authColors.backgroundSoft,
  },
  filterValue: {
    flexShrink: 1,
    fontSize: authTypography.label,
    lineHeight: 19,
    fontWeight: '700',
  },
  picker: {
    paddingHorizontal: authSpacing.lgPlus,
    paddingTop: authSpacing.md,
    paddingBottom: authSpacing.xxl,
    gap: authSpacing.sm,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: authSpacing.sm,
    minHeight: authControlSizes.touch,
    padding: authSpacing.md,
    borderRadius: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: authColors.borderSoft,
  },
  pickerText: { flex: 1, minWidth: 0 },
  selected: { backgroundColor: authColors.selectedSurface },
});
