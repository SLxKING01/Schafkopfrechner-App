import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { supabase } from '../../lib/supabase';
import type { GameRound } from '../../types/game';
import { isValidRound } from '../../utils/accounting';

/**
 * A shared table this account no longer has access to (removed by the
 * creator or left), frozen as it was at that moment. It keeps the evening in
 * the player's own statistics and balance.
 */
export type ExitedTable = {
  tableId: string;
  playerId: string;
  exitedAt: string;
  name: string;
  players: { id: string; name: string; userId?: string }[];
  rounds: GameRound[];
};

const none: ExitedTable[] = [];

function parse(value: unknown, userId: string): ExitedTable[] | null {
  if (!Array.isArray(value)) return null;
  const tables: ExitedTable[] = [];
  for (const item of value as Partial<ExitedTable>[]) {
    if (
      !item ||
      typeof item.tableId !== 'string' ||
      typeof item.playerId !== 'string' ||
      typeof item.name !== 'string' ||
      typeof item.exitedAt !== 'string' ||
      !Array.isArray(item.players) ||
      !Array.isArray(item.rounds) ||
      !item.players.every(
        (p) => p && typeof p.id === 'string' && typeof p.name === 'string',
      )
    )
      continue;
    const players = item.players.map(({ id, name, userId: owner }) =>
      owner === userId ? { id, name, userId } : { id, name },
    );
    tables.push({
      ...(item as ExitedTable),
      players,
      // A round that no longer fits the roster is left out, not the table.
      rounds: item.rounds.filter(
        (round) =>
          !!round &&
          typeof round.id === 'string' &&
          typeof round.createdAt === 'string' &&
          isValidRound(round, players),
      ),
    });
  }
  return tables;
}

export async function readExitedTables(
  userId: string,
): Promise<ExitedTable[] | null> {
  if (typeof supabase.rpc !== 'function') return null;
  const { data, error } = await supabase.rpc('sk_exited_table_history');
  return error ? null : parse(data, userId);
}

/** Exited tables of the signed-in account; reloads when the app returns. */
export function useExitedTables(userId: string | undefined): ExitedTable[] {
  const [loaded, setLoaded] = useState<{
    userId: string;
    tables: ExitedTable[];
  }>();
  useEffect(() => {
    if (!userId) return;
    let active = true;
    const load = () =>
      readExitedTables(userId)
        .then((tables) => {
          if (active && tables) setLoaded({ userId, tables });
        })
        // Without the server copy the statistics simply lack these evenings.
        .catch(() => undefined);
    void load();
    const subscription = AppState.addEventListener?.('change', (state) => {
      if (state === 'active') void load();
    });
    return () => {
      active = false;
      subscription?.remove();
    };
  }, [userId]);
  return loaded && loaded.userId === userId ? loaded.tables : none;
}
