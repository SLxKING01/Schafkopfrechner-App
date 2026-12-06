import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { supabase } from '../lib/supabase';
import type { GameTable, Player, Settlement } from '../types/game';
import { paypalMePaymentURL } from '../utils/paypalMe';

type Handle = { recipientId: string; handle: string };

/**
 * PayPal.Me handles for the interim settlement of a running shared table.
 * The server only returns handles of players this account currently owes;
 * `revision` reloads them when the balances change.
 */
export function useInterimPayPal(
  table: GameTable,
  players: Player[],
  actorId: string | undefined,
  revision: string,
) {
  const tableId = table.shared && table.isActive ? table.id : undefined;
  const scope = tableId && actorId ? `${actorId}:${tableId}:${revision}` : '';
  const [loaded, setLoaded] = useState<{ scope: string; handles: Handle[] }>();
  useEffect(() => {
    if (!scope) return;
    let active = true;
    void Promise.resolve(
      supabase.rpc('sk_read_interim_paypal', { p_table_id: tableId }),
    )
      .then(({ data, error }) => {
        if (!active || error || !Array.isArray(data)) return;
        setLoaded({ scope, handles: data as Handle[] });
      })
      // Without handles the panel simply shows no PayPal button.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [scope, tableId]);
  const handles = loaded?.scope === scope ? loaded.handles : [];
  return (payment: Settlement) => {
    const payer = players.find((p) => p.id === payment.fromPlayerId);
    const recipient = players.find((p) => p.id === payment.toPlayerId);
    if (!actorId || payer?.userId !== actorId || !recipient?.userId)
      return null;
    const target = handles.find((h) => h.recipientId === recipient.userId);
    return target ? paypalMePaymentURL(target.handle, payment.amount) : null;
  };
}

export async function openPayPal(url: string) {
  if (Platform.OS === 'web') window.location.assign(url);
  else await Linking.openURL(url);
}
