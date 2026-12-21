import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AuthBackground } from '../../components/auth/AuthBackground';
import { StatBar } from '../../components/statistics/StatBar';
import {
  money,
  rate,
  StatAction,
  StatNote,
} from '../../components/statistics/StatisticsPanels';
import { AppIcon } from '../../components/ui/AppIcon';
import { AppText } from '../../components/ui/AppText';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import {
  statisticsPeriods,
  usePersonalStatistics,
} from '../../hooks/usePersonalStatistics';
import type {
  AppStackParamList,
  AppStackScreenProps,
} from '../../navigation/types';
import { authColors, authInteraction, authSpacing } from '../../theme';
import { authTypography } from '../../theme/typography';
import { cardSuits, formatRoundGameType } from '../../utils/cardSuits';
import {
  groupStatistics,
  type StatisticsEntry,
  summarizePlayPositions,
  summarizeStatistics,
} from '../../utils/statistics';

const roleOrder = [
  'Selbst angesagt',
  'Als Gesuchter',
  'Als Gegenpartei',
  'Rolle unbekannt',
];

function useBack() {
  const navigation =
    useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  return () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('AppTabs', { screen: 'Statistics' });
  };
}

function periodTitle(period: 'month' | 'all') {
  return statisticsPeriods.find((item) => item.id === period)!.title;
}

export function StatisticsGameTypeScreen({
  route,
}: AppStackScreenProps<'StatisticsGameType'>) {
  const { gameType, period } = route.params;
  const { entries: all, openRound } = usePersonalStatistics(period);
  const entries = useMemo(
    () =>
      all
        .filter(({ round }) => round.type === gameType)
        .sort(
          (a, b) =>
            Date.parse(b.round.createdAt) - Date.parse(a.round.createdAt),
        ),
    [all, gameType],
  );
  const summary = useMemo(() => summarizeStatistics(entries), [entries]);
  const roles = useMemo(
    () =>
      groupStatistics(entries, (r, id) =>
        !r.declarerId
          ? 'Rolle unbekannt'
          : r.declarerId === id
            ? 'Selbst angesagt'
            : r.partnerId === id
              ? 'Als Gesuchter'
              : 'Als Gegenpartei',
      ).sort((a, b) => roleOrder.indexOf(a.id) - roleOrder.indexOf(b.id)),
    [entries],
  );
  const suits = useMemo(
    () => groupStatistics(entries, (r) => r.suit ?? 'unknown'),
    [entries],
  );
  const [showAll, setShowAll] = useState(false);
  const goBack = useBack();
  const name = formatRoundGameType(gameType);

  return (
    <DetailPage title={name} subtitle={periodTitle(period)} onBack={goBack}>
      {!entries.length ? (
        <Notice tone="info">
          Keine Spiele dieser Spielart im gewählten Zeitraum.
        </Notice>
      ) : (
        <>
          <View style={styles.headline}>
            <AppText
              style={[
                styles.balance,
                summary.balance > 0 && styles.positive,
                summary.balance < 0 && styles.negative,
              ]}
            >
              {money(summary.balance)}
            </AppText>
            <View style={styles.results}>
              <AppText style={styles.muted}>
                {summary.count} {summary.count === 1 ? 'Spiel' : 'Spiele'}
              </AppText>
              <AppText style={styles.strong}>
                {rate(summary.wins, summary.knownResults)} gewonnen
              </AppText>
            </View>
          </View>

          <Section title="Rolle">
            {roles.map((role, i) => (
              <SummaryLine
                key={role.id}
                label={role.id}
                entries={role.entries}
                max={maxOf(roles)}
                divided={i > 0}
              />
            ))}
          </Section>

          {suits.some(({ id }) => id !== 'unknown') ? (
            <Section title="Farben">
              {suits.map((suit, i) => (
                <SummaryLine
                  key={suit.id}
                  label={
                    cardSuits.find((item) => item.id === suit.id)?.label ??
                    'Ohne Farbe'
                  }
                  entries={suit.entries}
                  max={maxOf(suits)}
                  divided={i > 0}
                />
              ))}
            </Section>
          ) : null}

          {summary.bonusKnown ? (
            <View style={styles.section}>
              <SectionTitle>Leger und Kontra</SectionTitle>
              <View style={styles.tiles}>
                <Tile
                  label="Leger"
                  value={`${summary.leger} von ${summary.bonusKnown}`}
                />
                <Tile
                  label="Kontra"
                  value={`${summary.kontra} von ${summary.bonusKnown}`}
                />
                <Tile
                  label="Re auf Kontra"
                  value={`${summary.re} von ${summary.kontra}`}
                />
              </View>
              {summary.bonusKnown < summary.count ? (
                <StatNote>
                  Bei {summary.count - summary.bonusKnown} älteren Spielen nicht
                  gespeichert.
                </StatNote>
              ) : null}
            </View>
          ) : null}

          <Section title="Einzelspiele">
            {(showAll ? entries : entries.slice(0, 4)).map(
              ({ round, playerId }, i) => {
                const label = formatRoundGameType(round.type, round.suit);
                const value = playerId ? (round.deltas[playerId] ?? 0) : 0;
                return (
                  <Pressable
                    key={round.key}
                    accessibilityRole="button"
                    accessibilityLabel={`${label} öffnen`}
                    onPress={() => openRound(round)}
                    style={({ pressed }) => [
                      styles.row,
                      i > 0 && styles.divided,
                      pressed && authInteraction.pressed,
                    ]}
                  >
                    <View style={styles.copy}>
                      <AppText style={styles.label}>{label}</AppText>
                      <AppText style={styles.muted}>
                        {new Date(round.createdAt).toLocaleString('de-DE', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </AppText>
                    </View>
                    <Amount value={value} />
                    <AppIcon
                      icon={ChevronRight}
                      size="sm"
                      color={authColors.goldHighlight}
                    />
                  </Pressable>
                );
              },
            )}
          </Section>
          {!showAll && entries.length > 4 ? (
            <StatAction onPress={() => setShowAll(true)}>
              {`Alle ${entries.length} anzeigen`}
            </StatAction>
          ) : null}
        </>
      )}
    </DetailPage>
  );
}

export function StatisticsPositionsScreen({
  route,
}: AppStackScreenProps<'StatisticsPositions'>) {
  const { period } = route.params;
  const { entries } = usePersonalStatistics(period);
  const { positions, unknown } = useMemo(
    () => summarizePlayPositions(entries),
    [entries],
  );
  const goBack = useBack();
  return (
    <DetailPage
      title="Nach Spielposition"
      subtitle={periodTitle(period)}
      onBack={goBack}
    >
      <Section title="Gewonnen je Position">
        {positions.map(({ label, games, wins }, i) => (
          <StatBar
            key={label}
            kind="share"
            label={label}
            meta={games ? `${wins} von ${games}` : 'Keine Spiele'}
            value={games ? rate(wins, games) : '–'}
            fraction={games ? wins / games : 0}
            divided={i > 0}
          />
        ))}
      </Section>
      {unknown ? (
        <StatNote>
          {unknown === 1
            ? 'Position bei einem Spiel unbekannt.'
            : `Position bei ${unknown} Spielen unbekannt.`}
        </StatNote>
      ) : null}
    </DetailPage>
  );
}

function DetailPage({
  title,
  subtitle,
  onBack,
  children,
}: {
  title: string;
  subtitle: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <AuthBackground>
      <ScrollView
        style={styles.scroll}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        <PageHeader onBack={onBack} title={title} subtitle={subtitle} />
        {children}
      </ScrollView>
    </AuthBackground>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <AppText accessibilityRole="header" style={styles.sectionTitle}>
      {children}
    </AppText>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionTitle>{title}</SectionTitle>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

/** The largest balance of a group, so its bars share one scale. */
function maxOf(groups: { entries: StatisticsEntry[] }[]) {
  return Math.max(
    1,
    ...groups.map(({ entries }) =>
      Math.abs(summarizeStatistics(entries).balance),
    ),
  );
}

function SummaryLine({
  label,
  entries,
  max,
  divided,
}: {
  label: string;
  entries: StatisticsEntry[];
  max: number;
  divided: boolean;
}) {
  const stats = summarizeStatistics(entries);
  return (
    <StatBar
      label={label}
      meta={`${stats.count} · ${rate(stats.wins, stats.knownResults)}`}
      value={money(stats.balance)}
      fraction={stats.balance / max}
      divided={divided}
    />
  );
}

function Amount({ value }: { value: number }) {
  return (
    <AppText
      style={[
        styles.amount,
        value > 0 && styles.positive,
        value < 0 && styles.negative,
      ]}
    >
      {money(value)}
    </AppText>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={[styles.card, styles.tile]}
    >
      <AppText style={styles.strong}>{value}</AppText>
      <AppText style={styles.muted}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: authSpacing.lgPlus,
    paddingBottom: authSpacing.xxxl,
    gap: authSpacing.lgPlus,
  },
  headline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: authSpacing.md,
  },
  balance: {
    flexShrink: 1,
    fontSize: authTypography.amount,
    lineHeight: 44,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  results: { alignItems: 'flex-end' },
  section: { gap: authSpacing.sm },
  sectionTitle: {
    marginLeft: authSpacing.xs,
    fontSize: authTypography.caption,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: authColors.textMutedGreen,
  },
  card: {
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
    minHeight: 48,
    paddingVertical: authSpacing.xs,
    paddingHorizontal: authSpacing.md,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: authColors.listSeparator,
  },
  copy: { flex: 1, minWidth: 0 },
  label: { fontSize: authTypography.label },
  muted: {
    fontSize: authTypography.caption,
    lineHeight: 18,
    color: authColors.textMutedGreen,
    fontVariant: ['tabular-nums'],
  },
  strong: {
    fontSize: authTypography.label,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  amount: {
    minWidth: 72,
    textAlign: 'right',
    fontSize: authTypography.label,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  positive: { color: authColors.accentGreen },
  negative: { color: authColors.errorText },
  tiles: { flexDirection: 'row', gap: authSpacing.sm },
  tile: {
    flex: 1,
    minWidth: 0,
    gap: 2,
    paddingVertical: authSpacing.sm,
    paddingHorizontal: authSpacing.md,
  },
});
