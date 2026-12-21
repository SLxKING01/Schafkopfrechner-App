import * as crypto from 'expo-crypto';

import { reliableStorage } from '../../storage/reliableStorage';
import { useGameStore } from '../../store/gameStore';
import { useMatchDayStore } from '../../store/matchDayStore';
import { usePlayerStore } from '../../store/playerStore';
import { clearGameState } from '../persistence/clearGameState';

export const RESTORE_KEY = 'schafkopfrechner-sync-restore';

/**
 * Removes every table, round, saved player and match day of the signed-in
 * account from this device. Call it only once that data is in the cloud (or
 * the user agreed to lose it): the next account must start from an empty state.
 */
export async function resetLocalGameData() {
  useGameStore.setState({
    games: [],
    archivedGameDays: [],
    currentTable: null,
    players: [],
    rounds: [],
    balances: [],
    settlements: [],
    activeGame: false,
    tableOrderIds: [],
    lastSyncedAt: null,
    syncError: null,
    isOffline: false,
    cloudOwnerId: null,
    cloudVersion: null,
    cloudBaseline: null,
    deletedTableIds: [],
  });
  usePlayerStore.setState({ players: [] });
  const day = {
    id: crypto.randomUUID(),
    name: 'Heute',
    createdAt: new Date().toISOString(),
    isActive: true,
    isClosed: false,
  };
  useMatchDayStore.setState({ matchDays: [day], activeMatchDayId: day.id });
  await Promise.allSettled([
    clearGameState(),
    reliableStorage.removeItem(RESTORE_KEY),
  ]);
}
