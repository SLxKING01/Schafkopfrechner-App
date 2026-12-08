import type { CardSuit, GameRound, PlayerBalance } from '../types/game';
import {
  calculateRoundBalances,
  isPlayedRound,
  isStockBooking,
  roundWinnerIds,
  toSafeCents,
} from './accounting';
import type { OverviewTarget } from './gameOverview';

export type StatisticsSourceRound = {
  customAmounts?: PlayerBalance[];
  id: string;
  winnerId: string;
  winnerIds?: string[];
  loserIds: string[];
  amount: number;
  createdAt: string;
  gameType?: string;
  gameTypeId?: string;
  suit?: CardSuit;
  declarerId?: string;
  partnerId?: string;
  declarerWon?: boolean;
  tariffOptions?: GameRound['tariffOptions'];
  stockAction?: GameRound['stockAction'];
  misdealPlayerId?: GameRound['misdealPlayerId'];
  participantIds?: GameRound['participantIds'];
  seatOrderIds?: GameRound['seatOrderIds'];
  roundContext?: GameRound['roundContext'];
  wattenResult?: GameRound['wattenResult'];
  /** Watten: the hands of the booked Partie, if this device still has them. */
  wattenHands?: WattenHandFact[];
};
/** One Watten hand: what it was worth and the pair that won it. */
export type WattenHandFact = { points: number; winners: string[] };
export type StatisticsMode = 'schafkopf' | 'watten';
export type StatisticsRound = StatisticsSourceRound & {
  key: string;
  tableKey: string;
  type: string;
  cents: number;
  deltas: Record<string, number>;
  winners: string[];
  participants: string[];
};
export type StatisticsTable = {
  id: string;
  name: string;
  /** Watten tables get their own figures instead of game types. */
  mode: StatisticsMode;
  target: OverviewTarget;
  players: { id: string; name: string; userId?: string; guestSelf?: boolean }[];
  rounds: StatisticsRound[];
  stockBookings: number;
};
function statisticsDeclarer(r: StatisticsSourceRound) {
  if (r.declarerId) return r.declarerId;
  // Solo-family rounds store the singleton party, rather than a separate declarer.
  if (
    !['solo', 'wenz', 'farbwenz', 'geier', 'farbgeier', 'bettel'].includes(
      r.gameType ?? r.gameTypeId ?? '',
    )
  )
    return undefined;
  const winners = roundWinnerIds(r);
  if (winners.length === 1 && r.loserIds.length === 3) return winners[0];
  if (winners.length === 3 && r.loserIds.length === 1) return r.loserIds[0];
  return undefined;
}
export function createStatisticsTable(
  id: string,
  name: string,
  players: StatisticsTable['players'],
  source: StatisticsSourceRound[],
  target: OverviewTarget,
  order: 'id' | 'input',
  mode: StatisticsMode = source.some((r) => r.gameType === 'watten')
    ? 'watten'
    : 'schafkopf',
): StatisticsTable {
  return {
    id,
    name,
    mode,
    players,
    target,
    stockBookings: source.filter(isStockBooking).length,
    rounds: source.filter(isPlayedRound).map((r) => ({
      ...r,
      declarerId: statisticsDeclarer(r),
      declarerWon: statisticsDeclarer(r)
        ? roundWinnerIds(r).includes(statisticsDeclarer(r)!)
        : undefined,
      key: `${id}:${r.id}`,
      tableKey: id,
      type:
        (r.gameType ?? r.gameTypeId ?? 'sauspiel') === 'sauspiel'
          ? 'rufspiel'
          : (r.gameType ?? r.gameTypeId ?? 'rufspiel'),
      cents: toSafeCents(r.amount)!,
      winners: roundWinnerIds(r),
      participants: [...roundWinnerIds(r), ...r.loserIds],
      // Strip payout metadata: the stock is not a played win or loss.
      deltas: Object.fromEntries(
        calculateRoundBalances(
          players,
          [{ ...r, stockAction: undefined }],
          order,
        ).map((b) => [b.playerId, toSafeCents(b.amount)!]),
      ),
    })),
  };
}
export type StatisticsSubject = {
  id: string;
  name: string;
  context: string;
  memberships: { tableId: string; playerId: string }[];
};
export function statisticsSubjects(
  tables: StatisticsTable[],
): StatisticsSubject[] {
  const map = new Map<string, StatisticsSubject>();
  for (const table of tables)
    for (const player of table.players) {
      if (!table.rounds.some((r) => r.participants.includes(player.id)))
        continue;
      const id = player.userId
        ? `user:${player.userId}`
        : `${table.id}:${player.id}`;
      let subject = map.get(id);
      if (!subject) {
        subject = {
          id,
          name: player.name,
          context: table.name,
          memberships: [],
        };
        map.set(id, subject);
      }
      subject.memberships.push({ tableId: table.id, playerId: player.id });
      if (subject.memberships.length > 1)
        subject.context = `${subject.memberships.length} Tische`;
    }
  return [...map.values()];
}
export type StatisticsEntry = { round: StatisticsRound; playerId?: string };
export function subjectEntries(
  tables: StatisticsTable[],
  subject?: StatisticsSubject,
): StatisticsEntry[] {
  return tables.flatMap((table) => {
    const member = subject?.memberships.find((m) => m.tableId === table.id);
    if (subject && !member) return [];
    return table.rounds
      .filter((r) => !member || r.participants.includes(member.playerId))
      .map((round) => ({ round, playerId: member?.playerId }));
  });
}

export const playPositionLabels = [
  'Geber',
  'Direkt nach dem Geber',
  '2. nach dem Geber',
  '3. nach dem Geber',
  '4. nach dem Geber',
] as const;

function historicalPosition(round: StatisticsRound, playerId: string) {
  const { seatOrderIds, participantIds, roundContext } = round;
  if (!seatOrderIds || !participantIds || !roundContext) return null;
  const dealerId = roundContext.dealerIdBefore;
  const dealerIndex = seatOrderIds.indexOf(dealerId);
  const participants = new Set(participantIds);
  if (
    dealerIndex < 0 ||
    new Set(seatOrderIds).size !== seatOrderIds.length ||
    participantIds.length !== 4 ||
    participants.size !== 4 ||
    round.participants.length !== 4 ||
    new Set(round.participants).size !== 4 ||
    round.participants.some((id) => !participants.has(id)) ||
    participantIds.some((id) => !seatOrderIds.includes(id))
  )
    return null;

  if (playerId === dealerId) return 0;
  const afterDealer = [
    ...seatOrderIds.slice(dealerIndex + 1),
    ...seatOrderIds.slice(0, dealerIndex),
  ].filter((id) => participants.has(id));
  const index = afterDealer.indexOf(playerId);
  return index < 0 ? null : index + 1;
}

export function summarizePlayPositions(entries: StatisticsEntry[]) {
  const positions = playPositionLabels.map((label) => ({
    label,
    games: 0,
    wins: 0,
  }));
  let unknown = 0;
  const currentEntries = new Map(
    entries.map((entry) => [entry.round.key, entry]),
  );
  for (const { round, playerId } of currentEntries.values()) {
    if (
      !playerId ||
      !round.participants.includes(playerId) ||
      round.misdealPlayerId ||
      !isPlayedRound(round)
    )
      continue;
    const index = historicalPosition(round, playerId);
    if (index === null) {
      unknown++;
      continue;
    }
    positions[index].games++;
    if (round.winners.includes(playerId)) positions[index].wins++;
  }
  return { positions, unknown };
}
export type StatisticsSummary = {
  count: number;
  wins: number;
  knownResults: number;
  balance: number;
  value: number;
  own: number;
  ownWins: number;
  knownDeclarers: number;
  bonusKnown: number;
  leger: number;
  kontra: number;
  re: number;
  best: number | null;
  worst: number | null;
};
export function summarizeStatistics(
  entries: StatisticsEntry[],
): StatisticsSummary {
  const out: StatisticsSummary = {
    count: entries.length,
    wins: 0,
    knownResults: 0,
    balance: 0,
    value: 0,
    own: 0,
    ownWins: 0,
    knownDeclarers: 0,
    bonusKnown: 0,
    leger: 0,
    kontra: 0,
    re: 0,
    best: null,
    worst: null,
  };
  for (const { round: r, playerId } of entries) {
    out.value += r.cents;
    if (r.declarerId) out.knownDeclarers++;
    const actor = playerId ?? r.declarerId;
    if (actor) {
      out.knownResults++;
      if (r.winners.includes(actor)) out.wins++;
    }
    if (playerId) {
      const cents = r.deltas[playerId] ?? 0;
      out.balance += cents;
      out.best = Math.max(out.best ?? cents, cents);
      out.worst = Math.min(out.worst ?? cents, cents);
      if (r.declarerId === playerId) {
        out.own++;
        if (r.winners.includes(playerId)) out.ownWins++;
      }
    }
    if (r.tariffOptions) {
      out.bonusKnown++;
      if (r.tariffOptions.legerCount > 0) out.leger++;
      if (r.tariffOptions.stoss > 0) out.kontra++;
      if (r.tariffOptions.stoss > 1) out.re++;
    }
  }
  return out;
}
export function groupStatistics(
  entries: StatisticsEntry[],
  key: (r: StatisticsRound, playerId?: string) => string,
) {
  const map = new Map<string, StatisticsEntry[]>();
  for (const entry of entries) {
    const id = key(entry.round, entry.playerId);
    const group = map.get(id);
    if (group) group.push(entry);
    else map.set(id, [entry]);
  }
  return [...map]
    .map(([id, items]) => ({
      id,
      entries: items,
      summary: summarizeStatistics(items),
    }))
    .sort(
      (a, b) => b.summary.count - a.summary.count || a.id.localeCompare(b.id),
    );
}
export function tableTrend(table: StatisticsTable) {
  const balances = Object.fromEntries(table.players.map((p) => [p.id, 0]));
  const highs = { ...balances },
    lows = { ...balances };
  let previousLeader: string | null = null,
    leadChanges = 0;
  const points = [
    {
      round: 0,
      balances: { ...balances },
      source: null as StatisticsRound | null,
    },
  ];
  for (const r of table.rounds) {
    for (const p of table.players) {
      balances[p.id] += r.deltas[p.id] ?? 0;
      highs[p.id] = Math.max(highs[p.id], balances[p.id]);
      lows[p.id] = Math.min(lows[p.id], balances[p.id]);
    }
    const best = Math.max(...Object.values(balances));
    const leaders = table.players.filter((p) => balances[p.id] === best);
    // Ties are not leadership changes; count only a different sole leader.
    if (leaders.length === 1) {
      if (previousLeader && previousLeader !== leaders[0].id) leadChanges++;
      previousLeader = leaders[0].id;
    }
    points.push({ round: points.length, balances: { ...balances }, source: r });
  }
  return { points, balances, highs, lows, leadChanges };
}
export function sauspielTeams(table: StatisticsTable) {
  const eligible = table.rounds.filter((r) => r.type === 'rufspiel');
  const known = eligible.filter(
    (r) =>
      r.declarerId &&
      r.partnerId &&
      r.declarerId !== r.partnerId &&
      table.players.some((p) => p.id === r.declarerId) &&
      table.players.some((p) => p.id === r.partnerId),
  );
  return {
    total: eligible.length,
    known: known.length,
    teams: groupStatistics(
      known.map((round) => ({ round })),
      (r) => JSON.stringify([r.declarerId!, r.partnerId!].sort()),
    ).map((g) => {
      const ids = JSON.parse(g.id) as string[];
      return {
        ...g,
        ids,
        wins: g.entries.filter(({ round: r }) =>
          ids.every((id) => r.winners.includes(id)),
        ).length,
        balance: g.entries.reduce(
          (sum, { round: r }) =>
            sum + ids.reduce((a, id) => a + (r.deltas[id] ?? 0), 0),
          0,
        ),
      };
    }),
  };
}
