/**
 * Watten figures (concept 4, package 6): instead of game types and positions,
 * Partien won and lost, the win rate with each partner, hands with a bid and
 * Schneider Partien.
 */
import type { ReactNode } from 'react';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  authColors as c,
  authControlSizes,
  authRadius as radius,
  authSpacing as space,
  authTextStyles,
} from '../../theme';
import type { StatisticsEntry, StatisticsTable } from '../../utils/statistics';
import {
  summarizeWatten,
  WATTEN_BASE_HAND_POINTS,
  wattenTableSummary,
} from '../../utils/wattenStatistics';
import { AppText } from '../ui/AppText';
import { PersonalBalanceOverview } from './PersonalBalanceOverview';
import { Money, rate, StatNote } from './StatisticsPanels';

const partien = (n: number) => `${n} ${n === 1 ? 'Partie' : 'Partien'}`;
const bidNote = `Ein Spiel zählt als geboten, wenn es mehr als ${WATTEN_BASE_HAND_POINTS} Punkte wert war.`;

function missingHands(handPartien: number, total: number) {
  const missing = total - handPartien;
  if (missing <= 0) return '';
  return ` Bei ${partien(missing)} sind die einzelnen Spiele auf diesem Handy nicht gespeichert.`;
}

/** "Mein Spiel" with the Watten filter. */
export function WattenPlayerStatistics({
  entries,
  tables,
  title,
}: {
  entries: StatisticsEntry[];
  tables: StatisticsTable[];
  title?: string;
}) {
  const stats = useMemo(
    () => summarizeWatten(entries, tables),
    [entries, tables],
  );
  if (!stats.partien) {
    return <StatNote>Noch keine gewerteten Partien.</StatNote>;
  }
  return (
    <>
      <PersonalBalanceOverview
        entries={entries}
        summary={{
          balance: stats.balance,
          count: stats.partien,
          wins: stats.won,
        }}
        title={title}
        unit={['Partie', 'Partien']}
      />
      <Section title="Partien">
        <Row label="Gewonnen" value={`${stats.won} von ${stats.partien}`} />
        <Row label="Verloren" value={`${stats.lost} von ${stats.partien}`} />
        <Row
          label="Schneider"
          value={`${stats.schneider.won} gewonnen · ${stats.schneider.lost} verloren`}
        />
        <Row
          label="Retourschneider"
          value={`${stats.retourSchneider.won} gewonnen · ${stats.retourSchneider.lost} verloren`}
          last
        />
      </Section>
      <Section title="Spiele mit Gebot">
        <Row
          label="Geboten"
          value={`${stats.bidHands} von ${stats.hands} Spielen`}
        />
        <Row
          label="Davon gewonnen"
          value={`${stats.bidHandsWon} · ${rate(stats.bidHandsWon, stats.bidHands)}`}
          last
        />
      </Section>
      <StatNote>
        {bidNote}
        {missingHands(stats.handPartien, stats.partien)}
      </StatNote>
      <Section title="Mit Partner">
        {stats.partners.map((partner, i) => (
          <View
            key={partner.id}
            accessible
            style={[s.row, i === stats.partners.length - 1 && s.last]}
          >
            <View style={s.copy}>
              <AppText style={s.bold} numberOfLines={1}>
                {partner.name}
              </AppText>
              <StatNote>
                {partien(partner.partien)} · {partner.won} gewonnen ·{' '}
                {rate(partner.won, partner.partien)}
              </StatNote>
            </View>
            <Money value={partner.balance} />
          </View>
        ))}
      </Section>
      <StatNote>
        Weil die Paare wechseln: deine Siegquote und Bilanz mit jedem Partner.
      </StatNote>
    </>
  );
}

/** The Watten part of a table's statistics, below trend and ranking. */
export function WattenTableDetails({ table }: { table: StatisticsTable }) {
  const stats = useMemo(() => wattenTableSummary(table), [table]);
  const name = (id: string) =>
    table.players.find((p) => p.id === id)?.name ?? 'Unbekannt';
  return (
    <>
      <Section title="Paare">
        {stats.pairs.map((pair, i) => (
          <View
            key={pair.ids.join('|')}
            accessible
            style={[s.row, i === stats.pairs.length - 1 && s.last]}
          >
            <View style={s.copy}>
              <AppText style={s.bold} numberOfLines={1}>
                {pair.ids.map(name).join(' & ')}
              </AppText>
              <StatNote>
                {partien(pair.partien)} · {pair.won} gewonnen ·{' '}
                {rate(pair.won, pair.partien)}
              </StatNote>
            </View>
            <Money value={pair.balance} />
          </View>
        ))}
      </Section>
      <StatNote>Paarbilanz = Summe beider Spieler.</StatNote>
      <Section title="Besondere Partien">
        <Row
          label="Schneider"
          value={`${stats.schneider} von ${partien(stats.partien)}`}
        />
        <Row
          label="Retourschneider"
          value={`${stats.retourSchneider} von ${partien(stats.partien)}`}
        />
        <Row
          label="Spiele mit Gebot"
          value={`${stats.bidHands} von ${stats.hands}`}
          last
        />
      </Section>
      <StatNote>
        {bidNote}
        {missingHands(stats.handPartien, stats.partien)}
      </StatNote>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={s.section}>
      <AppText accessibilityRole="header" style={s.title}>
        {title}
      </AppText>
      <View style={s.card}>{children}</View>
    </View>
  );
}

function Row({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View accessible style={[s.row, last && s.last]}>
      <AppText style={s.label}>{label}</AppText>
      <AppText style={s.value}>{value}</AppText>
    </View>
  );
}

const s = StyleSheet.create({
  section: { gap: space.sm },
  title: {
    ...authTextStyles.subtitle,
    fontWeight: '800',
    marginLeft: space.xs,
  },
  card: {
    borderWidth: 1,
    borderColor: c.borderSoft,
    borderRadius: radius.lg,
    backgroundColor: c.surfaceElevated,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    minHeight: authControlSizes.touch,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.borderSoft,
  },
  last: { borderBottomWidth: 0 },
  copy: { flex: 1, minWidth: 0, gap: space.xs },
  bold: { fontWeight: '700' },
  label: { flexShrink: 1 },
  value: {
    ...authTextStyles.label,
    flexShrink: 1,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
});
