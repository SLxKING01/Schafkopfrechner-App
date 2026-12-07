import type { ArchivedGameDay, GameTable } from '../types/game';
import { supportedGameDays } from './tableMode';

/** Tables that may run side by side on one device, local and shared together. */
export const MAX_RUNNING_TABLES = 5;

export const RUNNING_TABLE_LIMIT_MESSAGE = `Es laufen bereits ${MAX_RUNNING_TABLES} Tische. Schließe zuerst einen ab.`;

type RunningTableState = {
  currentTable: GameTable | null;
  activeGame: boolean;
  archivedGameDays: ArchivedGameDay[];
};

/** A parked table keeps `isActive` until its evening is finished; archiving clears it. */
export function isParkedRunningTable(day: ArchivedGameDay) {
  return day.table.isActive;
}

export function runningTableIds(
  state: RunningTableState,
  remoteTables: { id: string; active: boolean }[] = [],
) {
  const ids = new Set<string>();
  if (state.activeGame && state.currentTable?.isActive)
    ids.add(state.currentTable.id);
  for (const day of supportedGameDays(state.archivedGameDays))
    if (isParkedRunningTable(day)) ids.add(day.table.id);
  for (const remote of remoteTables) if (remote.active) ids.add(remote.id);
  return ids;
}

export function canStartAnotherTable(
  state: RunningTableState,
  remoteTables?: { id: string; active: boolean }[],
) {
  return runningTableIds(state, remoteTables).size < MAX_RUNNING_TABLES;
}
