import * as Crypto from 'expo-crypto';

import { useAuthStore } from '../../store/authStore';
import { useGameStore } from '../../store/gameStore';
import { fingerprint } from '../sync/syncGameState';
import {
  publishSharedTable,
  sharedSnapshot,
  syncSharedTable,
} from './sharedTables';
import { executeInvitation } from './tableInvitations';

export type SeatedFriend = { playerId: string; friendId: string; name: string };

function readyTable(actor: string, tableId: string) {
  const table = useGameStore.getState().currentTable;
  return table?.id === tableId &&
    table.shared?.userId === actor &&
    table.shared.ownerId === actor &&
    fingerprint(sharedSnapshot()) === table.shared.baseline
    ? table.shared
    : null;
}

/**
 * Sends a table invitation (role "Lesen") to every friend seated while the
 * table was created, so nobody has to open the invitation page for that.
 * Returns the names of friends whose invitation could not be sent.
 */
export async function inviteSeatedFriends(
  actor: string,
  tableId: string,
  seats: SeatedFriend[],
): Promise<string[]> {
  if (!seats.length) return [];
  try {
    await syncSharedTable();
    const table = useGameStore.getState().currentTable;
    if (table?.id === tableId && !table.shared)
      await publishSharedTable({ actor, tableId });
    if (!readyTable(actor, tableId)) await syncSharedTable();
  } catch {
    return seats.map((seat) => seat.name);
  }
  const failed: string[] = [];
  for (const [index, seat] of seats.entries()) {
    const shared = readyTable(actor, tableId);
    if (useAuthStore.getState().user?.id !== actor || !shared) {
      failed.push(...seats.slice(index).map((rest) => rest.name));
      break;
    }
    try {
      await executeInvitation(actor, {
        action: 'send',
        id: Crypto.randomUUID(),
        tableId,
        recipientId: seat.friendId,
        playerId: seat.playerId,
        role: 'read',
        version: shared.version,
      });
    } catch {
      // A stored pending command blocks further sends until it is resolved
      // on the invitations page.
      failed.push(...seats.slice(index).map((rest) => rest.name));
      break;
    }
  }
  return failed;
}
