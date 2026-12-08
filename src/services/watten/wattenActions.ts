/**
 * Where a Watten action goes (concept 4.1):
 * - a local table: straight into the store, also offline;
 * - a shared table online: written at once on the server (versioned);
 * - a shared table offline: locked, unless this phone counts alone. Then the
 *   action stays on the phone and is sent once the connection is back.
 */
import { create } from 'zustand';

import { useAuthStore } from '../../store/authStore';
import { applyWattenChange, type WattenChange } from '../../store/gameStore';
import { useGameStore } from '../../store/gameStore';
import { tableAccess } from '../../utils/tableAccess';
import {
  saveSharedWattenChange,
  sharedSnapshot,
  syncSharedTable,
  useSharedConnection,
} from '../shared/sharedTables';
import { fingerprint } from '../sync/syncGameState';

/** The shared table this phone counts alone while offline, if any. */
export const useWattenSolo = create<{ tableId: string | null }>(() => ({
  tableId: null,
}));

export type WattenActionResult =
  | { ok: true }
  | { ok: false; offline?: boolean; message?: string };

export type WattenAccess = 'local' | 'online' | 'offline' | 'solo' | 'read';

/** How this phone may count at the open table right now. */
export function wattenAccess(
  table = useGameStore.getState().currentTable,
  offline = useSharedConnection.getState().offline,
  soloTableId = useWattenSolo.getState().tableId,
  userId = useAuthStore.getState().user?.id,
): WattenAccess {
  if (!table?.shared) return 'local';
  if (!tableAccess(table, userId).canWrite) return 'read';
  if (soloTableId === table.id) return 'solo';
  return offline ? 'offline' : 'online';
}

export async function runWattenChange(
  change: WattenChange,
  expectedPartieId?: string,
): Promise<WattenActionResult> {
  const table = useGameStore.getState().currentTable;
  if (!table) return { ok: false };
  switch (wattenAccess(table)) {
    case 'local':
      return { ok: applyWattenChange(change) };
    case 'read':
      return { ok: false, message: 'Du hast an diesem Tisch nur Leserechte.' };
    case 'offline':
      return { ok: false, offline: true };
    case 'solo': {
      if (!applyWattenChange(change, { shared: true })) return { ok: false };
      // Sent as soon as the server answers again (background sync or
      // "Erneut verbinden"); until then it stays on this phone.
      if (!useSharedConnection.getState().offline)
        void syncSharedTable()
          .then(releaseSoloIfSynced)
          .catch(() => undefined);
      return { ok: true };
    }
    case 'online':
      try {
        // The Partie the player saw when tapping; another phone may have
        // booked it meanwhile.
        await saveSharedWattenChange(
          table.id,
          change,
          expectedPartieId ?? table.watten?.current?.id,
        );
        return { ok: true };
      } catch (error) {
        if ((error as { code?: string }).code === 'NETWORK')
          return { ok: false, offline: true };
        return {
          ok: false,
          message:
            error instanceof Error
              ? error.message
              : 'Das Spiel konnte nicht gespeichert werden.',
        };
      }
  }
}

/** Count alone on this phone while the shared table is offline. */
export function countAloneOffline() {
  const table = useGameStore.getState().currentTable;
  if (table?.shared) useWattenSolo.setState({ tableId: table.id });
}

/**
 * Hand the table back to all phones once the connection is back and every
 * hand counted here has reached the server.
 */
export function releaseSoloIfSynced() {
  const { tableId } = useWattenSolo.getState();
  if (!tableId || useSharedConnection.getState().offline) return;
  const table = useGameStore.getState().currentTable;
  if (
    table?.id !== tableId ||
    !table.shared ||
    fingerprint(sharedSnapshot(tableId)) === table.shared.baseline
  )
    useWattenSolo.setState({ tableId: null });
}

/** Ask the server again, e.g. from the offline notice. */
export async function checkWattenConnection() {
  // The first call may only join a sync that started while still offline.
  await syncSharedTable().catch(() => undefined);
  await syncSharedTable().catch(() => undefined);
  releaseSoloIfSynced();
}
