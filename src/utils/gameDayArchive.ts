import type {
  ArchivedGameDay,
  GameRound,
  GameTable,
  Player,
  PlayerBalance,
  Settlement,
} from '../types/game';

type GameDayState = {
  currentTable: GameTable | null;
  players: Player[];
  rounds: GameRound[];
  balances: PlayerBalance[];
  settlements: Settlement[];
  activeGame: boolean;
};

/** Append once per table. Existing history is immutable except payment status. */
export function archiveFinishedGameDay(
  archived: ArchivedGameDay[],
  state: GameDayState,
  completedAt: string | null = null,
): ArchivedGameDay[] {
  if (
    !state.currentTable ||
    state.activeGame ||
    archived.some(({ table }) => table.id === state.currentTable!.id)
  )
    return archived;
  const day: ArchivedGameDay = {
    table: { ...state.currentTable, isActive: false },
    players: state.players,
    rounds: state.rounds,
    balances: state.balances,
    settlements: state.settlements,
    completedAt,
  };
  // A closed evening must never retain mutable references to the next table.
  return [JSON.parse(JSON.stringify(day)) as ArchivedGameDay, ...archived];
}

/** Deleted tables are remembered, newest last, up to this many. */
export const MAX_DELETED_TABLE_IDS = 500;

/**
 * Deleted tables of every device together. A backup that still holds one of
 * them must not bring it back.
 */
export function mergeDeletedTableIds(...lists: (unknown[] | undefined)[]) {
  const ids = new Set<string>();
  for (const list of lists)
    for (const id of list ?? []) if (typeof id === 'string') ids.add(id);
  return [...ids].slice(-MAX_DELETED_TABLE_IDS);
}

export function withoutDeletedTables(
  archived: ArchivedGameDay[],
  deletedTableIds: string[],
) {
  if (!deletedTableIds.length) return archived;
  const deleted = new Set(deletedTableIds);
  return archived.filter(({ table }) => !deleted.has(table.id));
}

/** Archives cannot disappear when restoring an older backup without this field. */
export function mergeGameDayArchives(
  local: ArchivedGameDay[],
  incoming: ArchivedGameDay[] = [],
) {
  const incomingIds = new Set(incoming.map(({ table }) => table.id));
  return [
    ...incoming,
    ...local.filter(({ table }) => !incomingIds.has(table.id)),
  ];
}

export function saveTableBeforeSwitch(
  archived: ArchivedGameDay[],
  state: GameDayState,
): ArchivedGameDay[] {
  if (!state.activeGame || !state.currentTable) {
    return archiveFinishedGameDay(archived, state);
  }
  const { currentTable, players, rounds, balances, settlements } = state;
  return [
    {
      table: currentTable,
      players,
      rounds,
      balances,
      settlements,
      completedAt: null,
    },
    ...archived.filter(({ table }) => table.id !== currentTable.id),
  ];
}
