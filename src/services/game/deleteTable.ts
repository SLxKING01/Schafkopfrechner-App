import { useAuthStore } from '../../store/authStore';
import { useGameStore } from '../../store/gameStore';
import type { GameTable } from '../../types/game';
import {
  deleteSharedTable,
  refreshSharedTables,
  TABLE_DELETE_ONLY_CREATOR,
} from '../shared/sharedTables';

type RemoteTable = { id: string; ownerId?: string };

function localTable(tableId: string): GameTable | undefined {
  const state = useGameStore.getState();
  return state.currentTable?.id === tableId
    ? state.currentTable
    : state.archivedGameDays.find((day) => day.table.id === tableId)?.table;
}

/**
 * Who may delete a table: always its owner on this device, a shared table
 * only the account that created it. Everyone else can only leave it.
 */
export function canDeleteTable(
  tableId: string,
  userId: string | undefined,
  remote?: RemoteTable,
) {
  const table = localTable(tableId);
  if (!remote && !table?.shared) return !!table;
  const ownerId = remote?.ownerId ?? table?.shared?.ownerId;
  return !!userId && ownerId === userId;
}

/**
 * Deletes a table with all its games, running or not, also from the
 * statistics. A shared table is deleted on the server first, for everyone.
 */
export async function deleteTable(tableId: string, remote?: RemoteTable) {
  const actor = useAuthStore.getState().user?.id;
  const shared = !!remote || !!localTable(tableId)?.shared;
  if (!canDeleteTable(tableId, actor, remote))
    throw new Error(
      shared ? TABLE_DELETE_ONLY_CREATOR : 'Tisch nicht gefunden.',
    );
  if (shared) await deleteSharedTable(tableId);
  useGameStore.getState().deleteTable(tableId, shared);
  if (shared) await refreshSharedTables();
}
