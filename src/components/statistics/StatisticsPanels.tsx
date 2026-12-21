import { ChevronDown, ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Line,
  Polygon,
  Polyline,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

import {
  authColors as c,
  authControlSizes,
  authInteraction,
  authRadius as radius,
  authSpacing as space,
  authTextStyles,
} from '../../theme';
import { authFontFamilies } from '../../theme/typography';
import { cardSuits, formatRoundGameType } from '../../utils/cardSuits';
import { formatOverviewMoney } from '../../utils/gameOverview';
import {
  groupStatistics,
  sauspielTeams,
  type StatisticsEntry,
  type StatisticsRound,
  type StatisticsTable,
  summarizeStatistics,
  tableTrend,
} from '../../utils/statistics';
import { CardSuitIcon } from '../game/CardSuitIcon';
import { AppIcon } from '../ui/AppIcon';
import { AppText } from '../ui/AppText';

// A real minus sign: the hyphen leaves a gap before the digits.
export const money = (n: number) =>
  `${n > 0 ? '+' : ''}${formatOverviewMoney(n).replace(/^-/, '\u2212')}`;
export const rate = (n: number, total: number) =>
  total
    ? `${((n / total) * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })}\u00a0%`
    : '–';
export const average = (n: number, total: number) =>
  total ? money(Math.sign(n) * Math.round(Math.abs(n / total))) : '–';
const roundCount = (n: number) => `${n} ${n === 1 ? 'Spiel' : 'Spiele'}`;

export function StatAction({
  children,
  onPress,
  selected = false,
  label,
  disabled = false,
}: {
  children: ReactNode;
  onPress: () => void;
  selected?: boolean;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.action,
        selected && s.selected,
        pressed && authInteraction.pressed,
        disabled && authInteraction.disabled,
      ]}
    >
      <AppText style={[s.actionText, selected && s.selectedText]}>
        {children}
      </AppText>
    </Pressable>
  );
}
export function StatPanel({ children }: { children: ReactNode }) {
  return <View style={s.panel}>{children}</View>;
}
export function StatHeading({ children }: { children: ReactNode }) {
  return (
    <AppText accessibilityRole="header" style={s.heading}>
      {children}
    </AppText>
  );
}
export function StatNote({ children }: { children: ReactNode }) {
  return <AppText style={s.note}>{children}</AppText>;
}
export function Money({ value }: { value: number }) {
  return (
    <AppText
      style={[
        s.numeric,
        {
          color:
            value < 0 ? c.error : value > 0 ? c.accentGreen : c.textPrimary,
        },
      ]}
    >
      {money(value)}
    </AppText>
  );
}
export function BonusStatistics({ entries }: { entries: StatisticsEntry[] }) {
  const stats = summarizeStatistics(entries);
  return (
    <StatPanel>
      {[
        ['Spiele mit Leger', stats.leger, stats.bonusKnown],
        ['Spiele mit Kontra', stats.kontra, stats.bonusKnown],
        ['Davon mit Re', stats.re, stats.kontra],
      ].map(([label, n, total]) => (
        <View key={String(label)} style={s.row}>
          <AppText>{label}</AppText>
          <AppText style={s.numeric}>
            {n} von {total}
          </AppText>
        </View>
      ))}
      <StatNote>
        Gezählt wird, wie oft in diesen Spielen gelegt oder Kontra gegeben wurde
        – egal von wem.
        {stats.bonusKnown < stats.count
          ? ` Bei ${stats.count - stats.bonusKnown} älteren Spielen ist das nicht gespeichert.`
          : ''}
      </StatNote>
    </StatPanel>
  );
}
function SummaryRow({
  label,
  entries,
}: {
  label: string;
  entries: StatisticsEntry[];
}) {
  const stats = summarizeStatistics(entries);
  return (
    <View style={s.row}>
      <View style={s.copy}>
        <AppText>{label}</AppText>
        <StatNote>
          {roundCount(stats.count)} · {stats.wins}/{stats.knownResults} gewonnen
          · {rate(stats.wins, stats.knownResults)}
        </StatNote>
      </View>
      <View style={s.right}>
        <AppText style={s.numeric}>{formatOverviewMoney(stats.value)}</AppText>
        <StatNote>
          Ø{' '}
          {stats.count
            ? formatOverviewMoney(Math.round(stats.value / stats.count))
            : '–'}
        </StatNote>
      </View>
    </View>
  );
}
export function RoundLinks({
  entries,
  onOpen,
}: {
  entries: StatisticsEntry[];
  onOpen: (round: StatisticsRound) => void;
}) {
  const [limit, setLimit] = useState(10);
  return (
    <>
      {entries.slice(0, limit).map(({ round: r, playerId }) => (
        <Pressable
          key={r.key}
          accessibilityRole="button"
          accessibilityLabel={`${formatRoundGameType(r.type, r.suit)} öffnen`}
          onPress={() => onOpen(r)}
          style={({ pressed }) => [s.row, pressed && authInteraction.pressed]}
        >
          <View style={s.copy}>
            <AppText>{formatRoundGameType(r.type, r.suit)}</AppText>
            <StatNote>{new Date(r.createdAt).toLocaleString('de-DE')}</StatNote>
          </View>
          {playerId ? (
            <Money value={r.deltas[playerId] ?? 0} />
          ) : (
            <AppText>{formatOverviewMoney(r.cents)}</AppText>
          )}
        </Pressable>
      ))}
      {entries.length > limit ? (
        <StatAction onPress={() => setLimit(limit + 20)}>
          Weitere Spiele anzeigen
        </StatAction>
      ) : null}
    </>
  );
}
export function GameTypeStatistics({
  entries,
  onOpen,
}: {
  entries: StatisticsEntry[];
  onOpen: (round: StatisticsRound) => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const groups = useMemo(
    () => groupStatistics(entries, (r) => r.type),
    [entries],
  );
  return (
    <>
      <StatNote>
        Wie oft die ansagende Partei gewonnen hat und wie viel die Spiele wert
        waren – ohne Stock.
      </StatNote>
      {groups.map((g) => (
        <StatPanel key={g.id}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${formatRoundGameType(g.id)} auswerten`}
            accessibilityState={{ expanded: expanded === g.id }}
            onPress={() => setExpanded(expanded === g.id ? null : g.id)}
            style={({ pressed }) => [s.row, pressed && authInteraction.pressed]}
          >
            <View style={s.copy}>
              <View style={s.inline}>
                <AppText style={s.bold}>{formatRoundGameType(g.id)}</AppText>
                <AppIcon
                  icon={expanded === g.id ? ChevronDown : ChevronRight}
                  size="xs"
                  color={c.goldHighlight}
                />
              </View>
              <StatNote>
                {roundCount(g.summary.count)} · {g.summary.wins}/
                {g.summary.knownResults} gewonnen ·{' '}
                {rate(g.summary.wins, g.summary.knownResults)}
              </StatNote>
            </View>
            <View style={s.right}>
              <AppText style={s.numeric}>
                {formatOverviewMoney(g.summary.value)}
              </AppText>
              <StatNote>
                Ø{' '}
                {formatOverviewMoney(
                  Math.round(g.summary.value / g.summary.count),
                )}
              </StatNote>
            </View>
          </Pressable>
          {expanded === g.id ? (
            <>
              <StatHeading>Kartenfarben</StatHeading>
              {groupStatistics(g.entries, (r) => r.suit ?? 'unknown').map(
                (color) => {
                  const suit = cardSuits.find((x) => x.id === color.id);
                  return (
                    <View key={color.id} style={s.inline}>
                      {suit ? (
                        <CardSuitIcon
                          suit={suit.id}
                          color={suit.color}
                          size={24}
                        />
                      ) : null}
                      <View style={s.copy}>
                        <SummaryRow
                          label={suit?.label ?? 'Ohne Farbe'}
                          entries={color.entries}
                        />
                      </View>
                    </View>
                  );
                },
              )}
              <StatHeading>Einzelspiele</StatHeading>
              <RoundLinks entries={g.entries} onOpen={onOpen} />
            </>
          ) : null}
        </StatPanel>
      ))}
    </>
  );
}
/** A full-width row that shows or hides the section below it. */
export function StatDisclosure({
  title,
  expanded,
  onPress,
}: {
  title: string;
  expanded: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={({ pressed }) => [
        s.disclosure,
        pressed && authInteraction.pressed,
      ]}
    >
      <AppText style={s.disclosureTitle}>{title}</AppText>
      <AppIcon
        icon={expanded ? ChevronDown : ChevronRight}
        color={c.goldHighlight}
      />
    </Pressable>
  );
}
const lineColors = [c.goldHighlight, c.accentGreen, c.error, c.textPrimary];
// Lines that run on top of each other stay distinguishable by dash and marker.
const lineDashes = [undefined, '7 5', '2 4', '10 4 2 4', '4 3'];
const markerGlyphs = ['●', '■', '◆', '▲', '○'];
function Marker({ index, cx, cy }: { index: number; cx: number; cy: number }) {
  const color = lineColors[index % lineColors.length];
  const shape = index % markerGlyphs.length;
  const r = 4;
  if (shape === 1)
    return (
      <Rect x={cx - r} y={cy - r} width={2 * r} height={2 * r} fill={color} />
    );
  if (shape === 2)
    return (
      <Polygon
        points={`${cx},${cy - r - 1} ${cx + r + 1},${cy} ${cx},${cy + r + 1} ${cx - r - 1},${cy}`}
        fill={color}
      />
    );
  if (shape === 3)
    return (
      <Polygon
        points={`${cx},${cy - r - 1} ${cx + r + 1},${cy + r} ${cx - r - 1},${cy + r}`}
        fill={color}
      />
    );
  return (
    <Circle
      cx={cx}
      cy={cy}
      r={r}
      fill={shape === 4 ? c.background : color}
      stroke={color}
      strokeWidth={2}
    />
  );
}
export function TableStatisticsPanel({
  table,
  onOpen,
  details,
}: {
  table: StatisticsTable;
  onOpen: (round: StatisticsRound) => void;
  /** Replaces the Schafkopf sections (partners, game types, Leger). */
  details?: ReactNode;
}) {
  // Watten books one round per Partie.
  const watten = table.mode === 'watten';
  const unit = watten ? 'Partie' : 'Runde';
  const trend = useMemo(() => tableTrend(table), [table]);
  const partners = useMemo(() => sauspielTeams(table), [table]);
  const [selected, setSelected] = useState<number | null>(null);
  const [team, setTeam] = useState<string | null>(null);
  const [sort, setSort] = useState<'count' | 'wins' | 'balance'>('count');
  const [section, setSection] = useState<'partners' | 'types' | 'bonus' | null>(
    null,
  );
  const [width, setWidth] = useState(320);
  const index = Math.min(selected ?? table.rounds.length, table.rounds.length);
  const point = trend.points[index];
  const vals = trend.points.flatMap((p) => Object.values(p.balances));
  const low = Math.min(0, ...vals),
    high = Math.max(0, ...vals),
    span = Math.max(100, high - low);
  const y = (v: number) => 16 + ((high - v) / span) * 148;
  const left = 42;
  const plotWidth = Math.max(1, width - left - 10);
  const x = (i: number) =>
    left + (i / Math.max(1, table.rounds.length)) * plotWidth;
  const teams = [...partners.teams].sort((a, b) =>
    sort === 'count'
      ? b.summary.count - a.summary.count
      : sort === 'balance'
        ? b.balance - a.balance
        : b.wins / b.summary.count - a.wins / a.summary.count ||
          b.summary.count - a.summary.count,
  );
  const selectedTeam = teams.find((t) => t.id === team);
  const maxRound = table.rounds.reduce<StatisticsRound | null>(
    (best, r) => (!best || r.cents > best.cents ? r : best),
    null,
  );
  const ranking = table.players
    .map((p, i) => ({ player: p, index: i }))
    .sort(
      (a, b) =>
        point.balances[b.player.id] - point.balances[a.player.id] ||
        a.index - b.index,
    );
  const entries = useMemo(
    () => table.rounds.map((round) => ({ round })),
    [table.rounds],
  );
  const toggle = (next: 'partners' | 'types' | 'bonus') =>
    setSection(section === next ? null : next);
  return (
    <>
      <StatNote>
        {table.rounds.length}{' '}
        {watten
          ? table.rounds.length === 1
            ? 'gewertete Partie'
            : 'gewertete Partien'
          : table.rounds.length === 1
            ? 'gespieltes Spiel'
            : 'gespielte Spiele'}
        {table.stockBookings
          ? ` · ${table.stockBookings} Stockbuchungen nicht mitgezählt`
          : ''}
      </StatNote>
      {!table.rounds.length ? (
        <StatPanel>
          <AppText>
            {watten
              ? 'Noch keine gewerteten Partien an diesem Tisch.'
              : 'Noch keine gespielten Spiele an diesem Tisch.'}
          </AppText>
        </StatPanel>
      ) : (
        <>
          <StatPanel>
            <StatHeading>Saldoverlauf</StatHeading>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Saldoverlauf: ${unit} durch Antippen auswählen`}
              onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
              onPress={(e) => {
                const round = Math.round(
                  ((e.nativeEvent.locationX - left) / plotWidth) *
                    table.rounds.length,
                );
                setSelected(Math.max(0, Math.min(round, table.rounds.length)));
              }}
            >
              <View pointerEvents="none" accessible={false}>
                <Svg
                  width="100%"
                  height={190}
                  viewBox={`0 0 ${Math.max(1, width)} 190`}
                  accessible={false}
                >
                  <Line
                    x1={left}
                    x2={x(table.rounds.length)}
                    y1={y(0)}
                    y2={y(0)}
                    stroke={c.textSecondary}
                    strokeDasharray="3 3"
                  />
                  {[high, low]
                    .filter((v, i, a) => a.indexOf(v) === i)
                    .map((v) => (
                      <SvgText
                        key={v}
                        x={0}
                        y={y(v) + 4}
                        fontSize={10}
                        fontFamily={authFontFamilies[400]}
                        fill={v < 0 ? c.errorText : c.textSecondary}
                      >
                        {(v / 100).toLocaleString('de-DE')} €
                      </SvgText>
                    ))}
                  {table.players.map((p, i) => (
                    <Polyline
                      key={p.id}
                      points={trend.points
                        .map((pt, j) => `${x(j)},${y(pt.balances[p.id])}`)
                        .join(' ')}
                      stroke={lineColors[i % lineColors.length]}
                      fill="none"
                      strokeWidth={2}
                      strokeDasharray={lineDashes[i % lineDashes.length]}
                    />
                  ))}
                  <Line
                    x1={x(index)}
                    x2={x(index)}
                    y1={12}
                    y2={168}
                    stroke={c.borderGold}
                  />
                  {table.players.map((p, i) => (
                    <Marker
                      key={p.id}
                      index={i}
                      cx={x(index)}
                      cy={y(point.balances[p.id])}
                    />
                  ))}
                  <SvgText
                    x={left}
                    y={186}
                    fontSize={11}
                    fontFamily={authFontFamilies[400]}
                    fill={c.textSecondary}
                  >
                    Start
                  </SvgText>
                  <SvgText
                    x={x(table.rounds.length)}
                    y={186}
                    textAnchor="end"
                    fontSize={11}
                    fontFamily={authFontFamilies[400]}
                    fill={c.textSecondary}
                  >
                    {unit} {table.rounds.length}
                  </SvgText>
                </Svg>
              </View>
            </Pressable>
            <View style={s.stepper}>
              <StatAction
                label={`Vorherige ${unit} im Trend`}
                disabled={index === 0}
                onPress={() => setSelected(index - 1)}
              >
                ‹
              </StatAction>
              <AppText style={s.bold}>
                Stand nach {unit} {index}
              </AppText>
              <StatAction
                label={`Nächste ${unit} im Trend`}
                disabled={index === table.rounds.length}
                onPress={() => setSelected(index + 1)}
              >
                ›
              </StatAction>
            </View>
            {point.source ? (
              <>
                <StatNote>
                  {new Date(point.source.createdAt).toLocaleDateString('de-DE')}{' '}
                  · {formatRoundGameType(point.source.type, point.source.suit)}{' '}
                  · Gewinner:{' '}
                  {point.source.winners
                    .map(
                      (id) =>
                        table.players.find((p) => p.id === id)?.name ??
                        'Unbekannt',
                    )
                    .join(' & ')}
                </StatNote>
                <StatAction onPress={() => onOpen(point.source!)}>
                  {watten
                    ? 'Ausgewählte Partie öffnen'
                    : 'Ausgewähltes Spiel öffnen'}
                </StatAction>
              </>
            ) : null}
          </StatPanel>
          <View style={s.section}>
            <AppText accessibilityRole="header" style={s.sectionTitle}>
              Rangliste
            </AppText>
            <View style={s.card} accessibilityLiveRegion="polite">
              {ranking.map(({ player: p, index: i }, rank) => {
                const twin = table.players.find(
                  (other, j) =>
                    j < i &&
                    trend.points.every(
                      (pt) => pt.balances[other.id] === pt.balances[p.id],
                    ),
                );
                return (
                  <View
                    key={p.id}
                    accessible
                    style={[s.rankRow, rank > 0 && s.divided]}
                  >
                    <AppText style={s.rank}>{rank + 1}.</AppText>
                    <View style={s.copy}>
                      <AppText style={s.bold}>
                        <AppText
                          style={{ color: lineColors[i % lineColors.length] }}
                        >
                          {markerGlyphs[i % markerGlyphs.length]}
                        </AppText>{' '}
                        {p.name}
                      </AppText>
                      <StatNote>
                        Hoch {money(trend.highs[p.id])} · Tief{' '}
                        {money(trend.lows[p.id])}
                        {twin ? ` · Gleicher Verlauf wie ${twin.name}` : ''}
                      </StatNote>
                    </View>
                    <Money value={point.balances[p.id]} />
                  </View>
                );
              })}
            </View>
          </View>
          <View style={s.tiles}>
            <View
              accessible
              accessibilityLabel={`Führungswechsel: ${trend.leadChanges}`}
              style={[s.card, s.tile]}
            >
              <StatNote>Führungswechsel</StatNote>
              <AppText style={s.tileValue}>{trend.leadChanges}</AppText>
            </View>
            {maxRound ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${watten ? 'Teuerste Partie' : 'Teuerstes Spiel'} öffnen: ${formatRoundGameType(maxRound.type, maxRound.suit)}, ${formatOverviewMoney(maxRound.cents)}`}
                onPress={() => onOpen(maxRound)}
                style={({ pressed }) => [
                  s.card,
                  s.tile,
                  pressed && authInteraction.pressed,
                ]}
              >
                <StatNote>
                  {watten ? 'Teuerste Partie' : 'Teuerstes Spiel'}
                </StatNote>
                <AppText style={[s.tileValue, { color: c.goldHighlight }]}>
                  {formatOverviewMoney(maxRound.cents)}
                </AppText>
                <StatNote>
                  {formatRoundGameType(maxRound.type, maxRound.suit)} ›
                </StatNote>
              </Pressable>
            ) : null}
          </View>
          {details ?? (
            <View style={s.disclosures}>
              <StatDisclosure
                title="Rufspiel-Partnerschaften"
                expanded={section === 'partners'}
                onPress={() => toggle('partners')}
              />
              {section === 'partners' ? (
                <View style={s.disclosureBody}>
                  <StatNote>
                    Ausgewertet: {partners.known} von {partners.total}{' '}
                    Rufspielen mit bekanntem Ansager und Partner. Teambilanz =
                    Summe beider Partner.
                  </StatNote>
                  <View style={s.inline}>
                    <StatAction
                      selected={sort === 'count'}
                      onPress={() => setSort('count')}
                    >
                      Häufigkeit
                    </StatAction>
                    <StatAction
                      selected={sort === 'wins'}
                      onPress={() => setSort('wins')}
                    >
                      Quote
                    </StatAction>
                    <StatAction
                      selected={sort === 'balance'}
                      onPress={() => setSort('balance')}
                    >
                      Bilanz
                    </StatAction>
                  </View>
                  {!teams.length ? (
                    <StatNote>
                      Noch keine auswertbaren Partnerschaften.
                    </StatNote>
                  ) : (
                    teams.map((t) => (
                      <Pressable
                        key={t.id}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: team === t.id }}
                        accessibilityLabel={`Partnerschaft ${t.ids.map((id) => table.players.find((p) => p.id === id)?.name).join(' und ')} öffnen`}
                        onPress={() => setTeam(team === t.id ? null : t.id)}
                        style={({ pressed }) => [
                          s.row,
                          pressed && authInteraction.pressed,
                        ]}
                      >
                        <View style={s.copy}>
                          <AppText>
                            {t.ids
                              .map(
                                (id) =>
                                  table.players.find((p) => p.id === id)
                                    ?.name ?? 'Unbekannt',
                              )
                              .join(' & ')}
                          </AppText>
                          <StatNote>
                            {t.summary.count} gemeinsam · {t.wins}/
                            {t.summary.count} gewonnen ·{' '}
                            {rate(t.wins, t.summary.count)}
                          </StatNote>
                        </View>
                        <Money value={t.balance} />
                      </Pressable>
                    ))
                  )}
                  {selectedTeam ? (
                    <>
                      <StatHeading>Gemeinsame Spiele nach Farbe</StatHeading>
                      {groupStatistics(
                        selectedTeam.entries,
                        (r) => r.suit ?? 'unknown',
                      ).map((g) => (
                        <StatNote key={g.id}>
                          {cardSuits.find((suit) => suit.id === g.id)?.label ??
                            'Nicht erfasst'}
                          : {g.summary.count} Spiele · {g.summary.wins}/
                          {g.summary.knownResults} gewonnen
                        </StatNote>
                      ))}
                      <RoundLinks
                        key={selectedTeam.id}
                        entries={selectedTeam.entries}
                        onOpen={onOpen}
                      />
                    </>
                  ) : null}
                </View>
              ) : null}
              <StatDisclosure
                title="Nach Spielart"
                expanded={section === 'types'}
                onPress={() => toggle('types')}
              />
              {section === 'types' ? (
                <View style={s.disclosureBody}>
                  <GameTypeStatistics entries={entries} onOpen={onOpen} />
                </View>
              ) : null}
              <StatDisclosure
                title="Leger und Kontra"
                expanded={section === 'bonus'}
                onPress={() => toggle('bonus')}
              />
              {section === 'bonus' ? (
                <View style={s.disclosureBody}>
                  <BonusStatistics entries={entries} />
                </View>
              ) : null}
            </View>
          )}
        </>
      )}
    </>
  );
}
const s = StyleSheet.create({
  panel: {
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: c.borderSoft,
    backgroundColor: c.surfaceElevated,
    gap: space.sm,
  },
  heading: {
    ...authTextStyles.subtitle,
    color: c.textPrimary,
    marginTop: space.sm,
  },
  note: { ...authTextStyles.caption, color: c.textSecondary, lineHeight: 18 },
  action: {
    minHeight: authControlSizes.touch,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderWidth: 1,
    borderColor: c.borderGold,
    borderRadius: radius.sm,
  },
  selected: { backgroundColor: c.goldHighlight },
  actionText: {
    ...authTextStyles.caption,
    color: c.goldHighlight,
    fontWeight: '700',
  },
  selectedText: { color: c.onGold },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    minHeight: authControlSizes.touch,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.borderSoft,
  },
  inline: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
  },
  copy: { flex: 1, minWidth: 0, gap: space.xs },
  right: { alignItems: 'flex-end', flexShrink: 1 },
  numeric: {
    ...authTextStyles.label,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  bold: { fontWeight: '700' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  section: { gap: space.sm },
  sectionTitle: {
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
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 60,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.borderSoft,
  },
  rank: {
    width: 24,
    ...authTextStyles.label,
    fontWeight: '800',
    color: c.textSecondary,
  },
  tiles: { flexDirection: 'row', gap: space.sm },
  tile: {
    flex: 1,
    minWidth: 0,
    gap: 2,
    padding: space.md,
  },
  tileValue: {
    ...authTextStyles.subtitle,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  disclosures: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: c.listSeparator,
  },
  disclosure: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    minHeight: 54,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: c.listSeparator,
  },
  disclosureTitle: {
    ...authTextStyles.label,
    flexShrink: 1,
    fontWeight: '700',
  },
  disclosureBody: { gap: space.md, paddingVertical: space.lg },
});
