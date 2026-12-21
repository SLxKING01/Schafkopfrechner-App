import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { authColors, authSpacing } from '../../theme';
import { authFontFamilies, authTypography } from '../../theme/typography';
import type {
  StatisticsEntry,
  StatisticsSummary,
} from '../../utils/statistics';
import { AppText } from '../ui/AppText';
import { average, money, rate } from './StatisticsPanels';

// Axis labels in the app font, like the rest of the page.
const chartFont = authFontFamilies[400];
const dateLabel = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'short',
});

function balanceDays(entries: StatisticsEntry[]) {
  const totals = new Map<number, number>();
  let undated = 0;
  for (const { round, playerId } of entries) {
    if (!playerId) continue;
    const change = round.deltas[playerId] ?? 0;
    const day = new Date(round.createdAt).setHours(0, 0, 0, 0);
    if (!Number.isFinite(day)) {
      undated++;
      continue;
    }
    totals.set(day, (totals.get(day) ?? 0) + change);
  }
  let balance = 0;
  const days = [...totals]
    .sort(([a], [b]) => a - b)
    .map(([day, change]) => {
      balance += change;
      return { day, change, balance };
    });
  return { days, undated };
}

export function PersonalBalanceOverview({
  entries,
  summary,
  title,
  unit = ['Spiel', 'Spiele'],
}: {
  entries: StatisticsEntry[];
  summary: Pick<StatisticsSummary, 'balance' | 'count' | 'wins'>;
  /** Optional heading, e.g. "Bilanz als Gast". */
  title?: string;
  /** Singular and plural of what was played, e.g. Watten "Partie". */
  unit?: [string, string];
}) {
  const { days, undated } = useMemo(() => balanceDays(entries), [entries]);
  const [selectedDay, setSelectedDay] = useState<number>();
  const [width, setWidth] = useState(340);
  const last = days.at(-1);
  const selectedIndex = days.findIndex(({ day }) => day === selectedDay);
  const point = days[selectedIndex] ?? last;
  const index = selectedIndex < 0 ? days.length - 1 : selectedIndex;
  const left = Math.min(58, width / 3);
  const right = Math.max(left + 1, width - 9);
  const first = days[0]?.day ?? 0;
  const start = first - 86400000;
  const duration = Math.max(1, (last?.day ?? first) - start);
  const x = (day: number) => left + ((day - start) / duration) * (right - left);
  const low = days.reduce((min, { balance }) => Math.min(min, balance), 0);
  const high = days.reduce((max, { balance }) => Math.max(max, balance), 0);
  const padding = Math.max(1, (high - low) * 0.08);
  const y = (cents: number) =>
    8 + ((high + padding - cents) / (high - low + 2 * padding)) * 84;
  const dates = days.length > 1 ? [days[0], last!] : last ? [last] : [];
  const annotation = point
    ? point.day === last?.day
      ? 'Letzter Spieltag'
      : dateLabel.format(point.day)
    : '';
  const changes = days.map(({ change }) => change);
  // One day makes no curve, and would be the best and worst day at once.
  const comparable = days.length > 1;

  function selectNearest(offset: number) {
    let nearest = 0;
    for (let i = 1; i < days.length; i++) {
      if (
        Math.abs(x(days[i].day) - offset) <=
        Math.abs(x(days[nearest].day) - offset)
      )
        nearest = i;
    }
    setSelectedDay(days[nearest]?.day);
  }

  return (
    <View style={s.container}>
      {title ? (
        <AppText accessibilityRole="header" style={s.heading}>
          {title}
        </AppText>
      ) : null}
      <View style={s.headline}>
        <AppText
          selectable
          style={[s.balance, summary.balance < 0 && s.negative]}
        >
          {money(summary.balance)}
        </AppText>
        <View style={s.results}>
          <AppText style={s.resultsCount}>
            {summary.count} {summary.count === 1 ? unit[0] : unit[1]}
          </AppText>
          <AppText style={s.resultsRate}>
            {rate(summary.wins, summary.count)} gewonnen
          </AppText>
        </View>
      </View>
      {comparable && point ? (
        <View style={s.chart}>
          <Pressable
            accessibilityRole="adjustable"
            accessibilityLabel="Spielbilanz im Verlauf"
            accessibilityValue={{
              text: `${dateLabel.format(point.day)}, kumuliert ${money(point.balance)}, Spieltag ${money(point.change)}`,
            }}
            accessibilityActions={[
              { name: 'decrement' },
              { name: 'increment' },
            ]}
            onAccessibilityAction={({ nativeEvent }) => {
              const offset = nativeEvent.actionName === 'increment' ? 1 : -1;
              setSelectedDay(
                days[Math.max(0, Math.min(days.length - 1, index + offset))]
                  .day,
              );
            }}
            onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
            onPress={({ nativeEvent }) => selectNearest(nativeEvent.locationX)}
          >
            <View pointerEvents="none" accessible={false}>
              <Svg
                width="100%"
                height={118}
                viewBox={`0 0 ${width} 118`}
                accessible={false}
              >
                <Line
                  x1={left}
                  x2={right}
                  y1={y(0)}
                  y2={y(0)}
                  stroke={authColors.textSecondary}
                  strokeDasharray="3 4"
                />
                <Line
                  x1={x(point.day)}
                  x2={x(point.day)}
                  y1={y(point.balance)}
                  y2={95}
                  stroke={authColors.borderGold}
                  strokeDasharray="3 4"
                />
                {[
                  0,
                  ...[high, low].filter(
                    (value) => Math.abs(y(value) - y(0)) >= 15,
                  ),
                ].map((value) => (
                  <SvgText
                    key={value}
                    x={left - 8}
                    y={y(value) + 4}
                    textAnchor="end"
                    fontSize={11}
                    fontFamily={chartFont}
                    fill={
                      value < 0
                        ? authColors.errorText
                        : authColors.textMutedGreen
                    }
                  >
                    {value === 0 ? '0 €' : money(value)}
                  </SvgText>
                ))}
                <Polyline
                  points={[
                    `${left},${y(0)}`,
                    ...days.map(
                      ({ day, balance }) => `${x(day)},${y(balance)}`,
                    ),
                  ].join(' ')}
                  stroke={authColors.goldHighlight}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  fill="none"
                />
                <Circle
                  cx={x(point.day)}
                  cy={y(point.balance)}
                  r={4}
                  fill={authColors.goldHighlight}
                />
                {dates.map(({ day }, i) => (
                  <SvgText
                    key={day}
                    x={dates.length > 1 && i === 0 ? left : right}
                    y={113}
                    textAnchor={dates.length > 1 && i === 0 ? 'start' : 'end'}
                    fontSize={11}
                    fontFamily={chartFont}
                    fill={authColors.textMutedGreen}
                  >
                    {dateLabel.format(day)}
                  </SvgText>
                ))}
              </Svg>
            </View>
          </Pressable>
          <View style={s.caption} accessibilityLiveRegion="polite">
            <AppText style={s.note}>
              {annotation}{' '}
              <AppText
                style={[
                  s.annotationValue,
                  point.change > 0 && s.positive,
                  point.change < 0 && s.negative,
                ]}
              >
                {money(point.change)}
              </AppText>
            </AppText>
          </View>
        </View>
      ) : null}
      {undated ? (
        <AppText style={s.note}>
          Im Verlauf fehlen {undated} {undated === 1 ? 'Spiel' : 'Spiele'} ohne
          bekanntes Datum.
        </AppText>
      ) : null}
      <View style={s.figures}>
        <Figure
          label="Ø je Spiel"
          value={average(summary.balance, summary.count)}
          tone={summary.balance}
        />
        {comparable ? (
          <>
            <Figure
              label="Bester Tag"
              value={money(Math.max(...changes))}
              tone={Math.max(...changes)}
              align="center"
            />
            <Figure
              label="Schlechtester Tag"
              value={money(Math.min(...changes))}
              tone={Math.min(...changes)}
              align="flex-end"
            />
          </>
        ) : last ? (
          <Figure
            label="Letzter Spieltag"
            value={money(last.change)}
            tone={last.change}
            align="flex-end"
          />
        ) : null}
      </View>
    </View>
  );
}

function Figure({
  label,
  value,
  tone,
  align = 'flex-start',
}: {
  label: string;
  value: string;
  tone: number;
  align?: 'flex-start' | 'center' | 'flex-end';
}) {
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={[s.figure, { alignItems: align }]}
    >
      <AppText
        style={[s.figureValue, tone > 0 && s.positive, tone < 0 && s.negative]}
      >
        {value}
      </AppText>
      <AppText style={s.note}>{label}</AppText>
    </View>
  );
}

const s = StyleSheet.create({
  container: { gap: authSpacing.md },
  heading: {
    fontSize: authTypography.subtitle,
    lineHeight: 26,
    fontWeight: '800',
  },
  headline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: authSpacing.md,
  },
  balance: {
    flexShrink: 1,
    color: authColors.goldHighlight,
    fontSize: authTypography.amount,
    lineHeight: 44,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  negative: { color: authColors.errorText },
  positive: { color: authColors.accentGreen },
  results: { alignItems: 'flex-end' },
  resultsCount: {
    fontSize: authTypography.caption,
    lineHeight: 18,
    color: authColors.textMutedGreen,
  },
  resultsRate: {
    fontSize: authTypography.label,
    lineHeight: 20,
    fontWeight: '800',
  },
  chart: { gap: authSpacing.xs },
  caption: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: authSpacing.sm,
  },
  annotationValue: {
    color: authColors.goldHighlight,
    fontWeight: '800',
  },
  figures: {
    flexDirection: 'row',
    gap: authSpacing.sm,
    paddingVertical: authSpacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: authColors.listSeparator,
  },
  figure: { flex: 1, minWidth: 0, gap: 2 },
  figureValue: {
    fontSize: authTypography.button,
    lineHeight: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  note: {
    fontSize: authTypography.caption,
    lineHeight: 18,
    color: authColors.textMutedGreen,
  },
});
