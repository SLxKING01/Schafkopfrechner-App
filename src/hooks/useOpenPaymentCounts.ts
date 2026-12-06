import { useEffect, useState } from 'react';

import { supabase } from '../lib/supabase';

const none: Record<string, number> = {};

/**
 * Open payments per closed shared table, as the server sees them: a payment
 * confirmed in the settlement journal no longer counts, even though its
 * legacy `isPaid` flag stays false. Tables missing from the result fall back
 * to the local count. `refresh` reloads the counts.
 */
export function useOpenPaymentCounts(
  userId: string | undefined,
  refresh: unknown,
): Record<string, number> {
  const [loaded, setLoaded] = useState<{
    userId: string;
    counts: Record<string, number>;
  }>();
  useEffect(() => {
    if (!userId || typeof supabase.rpc !== 'function') return;
    let active = true;
    void Promise.resolve(supabase.rpc('sk_read_open_payment_counts'))
      .then(({ data, error }) => {
        if (!active || error || !Array.isArray(data)) return;
        const counts: Record<string, number> = {};
        for (const row of data as { tableId: string; open: number }[])
          counts[row.tableId] = Number(row.open);
        setLoaded({ userId, counts });
      })
      // Without server counts the dashboard keeps the local count.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [userId, refresh]);
  return loaded && loaded.userId === userId ? loaded.counts : none;
}
