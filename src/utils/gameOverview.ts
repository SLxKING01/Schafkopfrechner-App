import { gameRuleDefinitions } from '../constants/tableSettings';
import type { Game } from '../models/Game';
import type { MatchDay } from '../models/MatchDay';
import type { Player as SavedPlayer } from '../models/Player';
import type { ExitedTable } from '../services/shared/exitedTables';
import type {
  ArchivedGameDay,
  GameRound,
  GameTable,
  Player,
  PlayerBalance,
  Settlement,
} from '../types/game';
import {
  calculateRoundBalances,
  getStockBalanceCents,
  isCustomBooking,
  isPlayedRound,
  isStockBooking,
  roundWinnerIds,
  toSafeCents,
} from './accounting';
import { formatRoundGameType } from './cardSuits';
import {
  createStatisticsTable,
  type StatisticsMode,
  type StatisticsSourceRound,
  type StatisticsTable,
} from './statistics';
import { isSupportedTable, isWattenTable } from './tableMode';
import { activeHands } from './watten';

type OverviewInput = {
  currentTable: GameTable | null;
  players: Player[];
  rounds: GameRound[];
  balances: PlayerBalance[];
  settlements: Settlement[];
  activeGame: boolean;
  archivedGameDays: ArchivedGameDay[];
  games: Game[];
  savedPlayers: SavedPlayer[];
  matchDays: MatchDay[];
  activeMatchDayId: string | null;
  /** Shared tables this account lost access to, frozen at that moment. */
  exitedTables?: ExitedTable[];
};
export type OverviewTarget =
  | { kind: 'active' }
  /** A running table parked on this device while another one is open. */
  | { kind: 'running'; tableId: string }
  | { kind: 'archive'; tableId: string }
  | { kind: 'legacy'; matchDayId: string }
  /** A shared table this account no longer has access to. */
  | { kind: 'exited'; tableId: string };
export type OverviewRound = {
  id: string;
  tableName: string;
  gameType: string;
  createdAt: string;
  amountCents: number;
  winnerName: string;
  participants: number;
  target: OverviewTarget;
};
export type OverviewPayment = {
  id: string;
  tableName: string;
  from: string;
  to: string;
  /** Accounts behind the two seats, when they are linked. */
  fromUserId?: string;
  toUserId?: string;
  amountCents: number;
  /** All payments of this table, paid ones included. */
  tablePayments: number;
  target: OverviewTarget;
};
export type OverviewPlayer = {
  id: string;
  name: string;
  tableName: string;
  rounds: number;
  wins: number;
  losses: number;
  balanceCents: number;
  target: OverviewTarget;
};
const WATTEN_LABEL = formatRoundGameType('watten');
const dateTime = (date: string) => {
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) ? timestamp : 0;
};
const localDay = (date: Date) =>
  `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
export function formatOverviewMoney(cents: number | bigint) {
  const value = BigInt(cents);
  const absolute = value < 0n ? -value : value;
  return `${value < 0n ? '-' : ''}${(absolute / 100n).toLocaleString('de-DE')},${String(absolute % 100n).padStart(2, '0')} €`;
}
export function overviewGameType(id: string) {
  return (
    gameRuleDefinitions.find((rule) => rule.id === id)?.label ??
    (id === 'sauspiel' ? 'Sauspiel' : 'Freies Spiel')
  );
}

/** Watten rounds carry the hands of their Partie, for the hand figures. */
function withWattenHands(table: GameTable, rounds: GameRound[]) {
  const partien = new Map(
    (table.watten?.partien ?? []).flatMap((partie) =>
      partie.roundId ? [[partie.roundId, partie] as const] : [],
    ),
  );
  if (!partien.size) return rounds;
  return rounds.map((round): StatisticsSourceRound => {
    const partie = partien.get(round.id);
    return partie
      ? {
          ...round,
          wattenHands: activeHands(partie).map((hand) => ({
            points: hand.points,
            winners: [...partie.teams[hand.team]],
          })),
        }
      : round;
  });
}

/**
 * Archived copies are authoritative for finished tables; never count the current copy twice.
 * With `game` set, only that game's tables count (the menu of one game).
 */
export function buildGameOverview(
  input: OverviewInput,
  now = new Date(),
  game?: StatisticsMode,
) {
  const ofGame = (table: GameTable) =>
    !game || (game === 'watten') === isWattenTable(table);
  const rounds: OverviewRound[] = [];
  const payments: OverviewPayment[] = [];
  const playerStats: OverviewPlayer[] = [];
  const statisticsTables: StatisticsTable[] = [];
  const days = new Map<
    string,
    {
      table: GameTable;
      players: Player[];
      rounds: GameRound[];
      settlements: Settlement[];
    }
  >();
  // Tables of unknown games (a newer app version) stay out.
  if (input.currentTable && isSupportedTable(input.currentTable))
    days.set(input.currentTable.id, {
      table: input.currentTable,
      players: input.players,
      rounds: input.rounds,
      settlements: input.settlements,
    });
  for (const day of input.archivedGameDays)
    if (isSupportedTable(day.table)) days.set(day.table.id, day);
  // Running tables of every game share one limit.
  let allRunningTables = 0;
  for (const [id, day] of days) {
    if (!day.table.isActive) continue;
    if (input.currentTable?.id !== id || input.activeGame) allRunningTables++;
  }
  for (const [id, day] of days) if (!ofGame(day.table)) days.delete(id);
  function addRounds(
    key: string,
    tableName: string,
    roster: { id: string; name: string; userId?: string }[],
    source: StatisticsSourceRound[],
    target: OverviewTarget,
    order: 'id' | 'input',
    mode?: StatisticsMode,
  ) {
    statisticsTables.push(
      createStatisticsTable(
        key,
        tableName,
        roster,
        source,
        target,
        order,
        mode,
      ),
    );
    const names = new Map(roster.map((player) => [player.id, player.name]));
    const balances = calculateRoundBalances(
      roster,
      source.filter((round) => !isCustomBooking(round)),
      order,
    );
    for (const [index, round] of source.entries()) {
      if (!isPlayedRound(round)) continue;
      rounds.push({
        id: `${key}:${round.id}`,
        tableName,
        gameType: formatRoundGameType(
          round.gameType ?? round.gameTypeId ?? 'sauspiel',
          round.suit,
        ),
        createdAt: round.createdAt,
        amountCents:
          toSafeCents(round.amount)! +
          (round.stockAction === 'payout'
            ? getStockBalanceCents(source.slice(0, index))
            : 0),
        winnerName:
          round.stockAction === 'deposit'
            ? 'Stock'
            : roundWinnerIds(round)
                .map((id) => names.get(id) ?? 'Unbekannt')
                .join(' & '),
        participants: roundWinnerIds(round).length + round.loserIds.length,
        target,
      });
    }
    for (const player of roster) {
      const wins = source.filter((round) =>
        roundWinnerIds(round).includes(player.id),
      ).length;
      const losses = source.filter(
        (round) => !isStockBooking(round) && round.loserIds.includes(player.id),
      ).length;
      if (wins + losses === 0) continue;
      playerStats.push({
        id: `${key}:${player.id}`,
        name: player.name,
        tableName,
        rounds: wins + losses,
        wins,
        losses,
        balanceCents: toSafeCents(
          balances.find((balance) => balance.playerId === player.id)!.amount,
        )!,
        target,
      });
    }
  }
  let completedTables = 0;
  let activeTarget: OverviewTarget | null = null;
  const runningTables: {
    table: GameTable;
    players: number;
    rounds: number;
    target: OverviewTarget;
  }[] = [];
  for (const [id, day] of days) {
    const isCurrent = input.currentTable?.id === id;
    const active = day.table.isActive && input.activeGame && isCurrent;
    const parked = day.table.isActive && !isCurrent;
    const target: OverviewTarget = active
      ? { kind: 'active' }
      : parked
        ? { kind: 'running', tableId: id }
        : { kind: 'archive', tableId: id };
    if (active) activeTarget = target;
    else if (!parked) completedTables++;
    if (active || parked)
      runningTables.push({
        table: day.table,
        players: day.players.length,
        rounds: day.rounds.filter(isPlayedRound).length,
        target,
      });
    const watten = isWattenTable(day.table);
    addRounds(
      `table:${id}`,
      day.table.name,
      day.players,
      watten ? withWattenHands(day.table, day.rounds) : day.rounds,
      target,
      'id',
      watten ? 'watten' : 'schafkopf',
    );
    // During play these are provisional balances, not finalized payment requests.
    if (active || parked) continue;
    const seats = new Map(day.players.map((player) => [player.id, player]));
    for (const payment of day.settlements.filter((payment) => !payment.isPaid))
      payments.push({
        id: `${id}:${payment.id}`,
        tableName: day.table.name,
        from: seats.get(payment.fromPlayerId)?.name ?? 'Unbekannt',
        to: seats.get(payment.toPlayerId)?.name ?? 'Unbekannt',
        fromUserId: seats.get(payment.fromPlayerId)?.userId,
        toUserId: seats.get(payment.toPlayerId)?.userId,
        amountCents: toSafeCents(payment.amount)!,
        tablePayments: day.settlements.length,
        target,
      });
  }
  // Evenings at tables this account lost access to stay in its statistics.
  for (const exited of input.exitedTables ?? []) {
    if (days.has(exited.tableId)) continue;
    const exitedWatten = exited.rounds.some(
      (round) => round.gameType === WATTEN_LABEL || round.gameType === 'watten',
    );
    if (game && (game === 'watten') !== exitedWatten) continue;
    completedTables++;
    addRounds(
      `table:${exited.tableId}`,
      exited.name,
      exited.players,
      exited.rounds,
      { kind: 'exited', tableId: exited.tableId },
      'id',
    );
  }
  // Older offline games remain visible; they have no stored paid/unpaid payment status.
  // They are all Schafkopf.
  for (const day of game === 'watten' ? [] : input.matchDays) {
    const games = input.games.filter(
      (entry) => (entry.matchDayId ?? input.activeMatchDayId) === day.id,
    );
    if (!games.length) continue;
    addRounds(
      `legacy:${day.id}`,
      day.name,
      input.savedPlayers,
      games,
      { kind: 'legacy', matchDayId: day.id },
      'input',
    );
  }
  rounds.sort(
    (a, b) =>
      dateTime(b.createdAt) - dateTime(a.createdAt) || a.id.localeCompare(b.id),
  );
  const today = rounds.filter(
    (round) => localDay(new Date(round.createdAt)) === localDay(now),
  );
  const typeCounts = new Map<string, number>();
  // The favourite Schafkopf game; Watten has no game types.
  for (const round of rounds)
    if (round.gameType !== WATTEN_LABEL)
      typeCounts.set(round.gameType, (typeCounts.get(round.gameType) ?? 0) + 1);
  const favoriteType =
    [...typeCounts].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    )[0]?.[0] ?? '–';
  return {
    asOf: now.getTime(),
    statisticsTables,
    rounds,
    payments,
    playerStats,
    completedTables,
    activeTarget,
    activeTable: activeTarget ? input.currentTable : null,
    /** Running tables of all games, for the shared limit. */
    allRunningTables,
    /** The open table first, then parked ones by name. */
    runningTables: runningTables.sort(
      (a, b) =>
        Number(b.target.kind === 'active') -
          Number(a.target.kind === 'active') ||
        a.table.name.localeCompare(b.table.name),
    ),
    todayRounds: today.length,
    roundValueCents: rounds.reduce(
      (sum, round) => sum + BigInt(round.amountCents),
      0n,
    ),
    openPaymentCents: payments.reduce(
      (sum, payment) => sum + BigInt(payment.amountCents),
      0n,
    ),
    favoriteType,
  };
}
