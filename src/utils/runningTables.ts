import type { ArchivedGameDay, GameTable, Settlement } from '../types/game';
import { isWattenTable, supportedGameDays } from './tableMode';

export type TableGame = 'schafkopf' | 'watten';

/** Tables of one game that may be open side by side, local and shared together. */
export const MAX_RUNNING_TABLES = 5;

export function runningTableLimitMessage(game: TableGame) {
  return `Schon ${MAX_RUNNING_TABLES} ${game === 'watten' ? 'Watten' : 'Schafkopf'}-Tische offen. Schließe zuerst einen ab.`;
}

/**
 * Where a table stands: running until its evening is finished, then open
 * while a payment is unpaid, then done.
 */
export type TableStatus = 'running' | 'open' | 'done';

export function tableStatus(
  running: boolean,
  openPayments: number,
): TableStatus {
  return running ? 'running' : openPayments > 0 ? 'open' : 'done';
}

export function unpaidCount(settlements: Settlement[]) {
  return settlements.filter((payment) => !payment.isPaid).length;
}

export function tableGame(table: { mode?: unknown }): TableGame {
  return isWattenTable(table) ? 'watten' : 'schafkopf';
}

type RunningTableState = {
  currentTable: GameTable | null;
  activeGame: boolean;
  archivedGameDays: ArchivedGameDay[];
  /** The current table's payments, for its open status. */
  settlements?: Settlement[];
};
export type RemoteTable = { id: string; active: boolean; mode?: string };
/** Unpaid payments per table known from the server, ahead of local copies. */
export type OpenPaymentCounts = Record<string, number | undefined>;

/** A parked table keeps `isActive` until its evening is finished; archiving clears it. */
export function isParkedRunningTable(day: ArchivedGameDay) {
  return day.table.isActive;
}

/** Running tables, local and shared; with `game` set, only that game's. */
export function runningTableIds(
  state: RunningTableState,
  remoteTables: RemoteTable[] = [],
  game?: TableGame,
) {
  const fits = (table: { mode?: unknown }) =>
    !game || tableGame(table) === game;
  const ids = new Set<string>();
  if (
    state.activeGame &&
    state.currentTable?.isActive &&
    fits(state.currentTable)
  )
    ids.add(state.currentTable.id);
  for (const day of supportedGameDays(state.archivedGameDays))
    if (isParkedRunningTable(day) && fits(day.table)) ids.add(day.table.id);
  for (const remote of remoteTables)
    if (remote.active && fits(remote)) ids.add(remote.id);
  return ids;
}

/**
 * Tables of one game that take a place of the limit: running ones and
 * finished ones with unpaid payments.
 */
export function limitedTableIds(
  state: RunningTableState,
  remoteTables: RemoteTable[] = [],
  game: TableGame,
  openPayments: OpenPaymentCounts = {},
) {
  const ids = runningTableIds(state, remoteTables, game);
  const open = (id: string, settlements: Settlement[]) =>
    (openPayments[id] ?? unpaidCount(settlements)) > 0;
  const current = state.currentTable;
  if (
    current &&
    !state.activeGame &&
    tableGame(current) === game &&
    open(current.id, state.settlements ?? [])
  )
    ids.add(current.id);
  for (const day of supportedGameDays(state.archivedGameDays))
    if (
      !isParkedRunningTable(day) &&
      tableGame(day.table) === game &&
      open(day.table.id, day.settlements)
    )
      ids.add(day.table.id);
  for (const remote of remoteTables)
    if (tableGame(remote) === game && (openPayments[remote.id] ?? 0) > 0)
      ids.add(remote.id);
  return ids;
}

export function canStartAnotherTable(
  state: RunningTableState,
  remoteTables: RemoteTable[] | undefined,
  game: TableGame,
  openPayments?: OpenPaymentCounts,
) {
  return (
    limitedTableIds(state, remoteTables, game, openPayments).size <
    MAX_RUNNING_TABLES
  );
}
