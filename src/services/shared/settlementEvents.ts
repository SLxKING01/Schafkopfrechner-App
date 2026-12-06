import * as Crypto from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { realtimeTopic } from '../../lib/realtimeTopic';
import { supabase } from '../../lib/supabase';
import type { GameTable, Player, Settlement } from '../../types/game';
import { isCarriedPayment } from '../../utils/interimPayments';

export const paymentActionLabels = {
  report: 'Als bezahlt melden',
  confirm: 'Geld erhalten',
  undo_report: 'Meldung zurücknehmen',
  undo_confirm: 'Bestätigung zurücknehmen',
};
export type PaymentAction = keyof typeof paymentActionLabels;
export type PaymentEvent = {
  id: string;
  payment_id: string;
  action: PaymentAction;
  actor_id: string | null;
  actor_name: string;
  player_name: string;
  delegated: boolean;
  occurred_at: string;
};

type PayPalTarget = {
  paymentId: string;
  recipientId: string;
  handle: string;
  amount: number;
};

export function paymentState(payment: Settlement, events: PaymentEvent[]) {
  const history = events.filter((event) => event.payment_id === payment.id);
  const report = history.findLast(
    ({ action }) => action === 'report' || action === 'undo_report',
  );
  const confirmation = history.findLast(
    ({ action }) => action === 'confirm' || action === 'undo_confirm',
  );
  const confirmed = payment.isPaid || confirmation?.action === 'confirm';
  const reported = report?.action === 'report';
  return {
    history,
    report,
    confirmation,
    confirmed,
    reported,
    label: payment.isPaid
      ? 'Bezahlt (Altbestand)'
      : confirmed
        ? 'Eingang bestätigt'
        : reported
          ? 'Als bezahlt gemeldet'
          : 'Offen',
  };
}

export function allowedPaymentActions(
  payment: Settlement,
  state: ReturnType<typeof paymentState>,
  players: Player[],
  table: GameTable,
  actorId: string | undefined,
): PaymentAction[] {
  if (
    !actorId ||
    actorId !== table.shared?.userId ||
    payment.isPaid ||
    isCarriedPayment(table, payment.id)
  )
    return [];
  const represents = (id: string) => {
    const player = players.find((candidate) => candidate.id === id);
    return (
      !!player &&
      (player.userId
        ? player.userId === actorId
        : table.shared?.ownerId === actorId)
    );
  };
  const actions: PaymentAction[] = [];
  // Whoever stands for both sides (a guest paying the creator) only needs
  // to confirm the money; reporting it to themselves would be a second step.
  const bothSides =
    represents(payment.fromPlayerId) && represents(payment.toPlayerId);
  if (!state.confirmed && represents(payment.fromPlayerId)) {
    if (!state.reported) {
      if (!bothSides) actions.push('report');
    } else if (state.report?.actor_id === actorId) actions.push('undo_report');
  }
  if (represents(payment.toPlayerId)) {
    if (!state.confirmed) actions.push('confirm');
    else if (state.confirmation?.actor_id === actorId)
      actions.push('undo_confirm');
  }
  return actions;
}

export function useSettlementEvents(
  tableId: string | undefined,
  actorId: string | undefined,
) {
  const scope = tableId && actorId ? `${actorId}:${tableId}` : undefined;
  const [snapshot, setSnapshot] = useState<{
    scope: string;
    events: PaymentEvent[];
    links: PayPalTarget[];
  }>();
  const [failure, setFailure] = useState<{ scope: string; message: string }>();
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!scope || !tableId) return;
    let active = true;
    let loading = false;
    let queued = false;
    async function load() {
      if (loading) {
        queued = true;
        return;
      }
      loading = true;
      try {
        const { data, error } = await supabase.rpc(
          'sk_read_settlement_checkout',
          { p_table_id: tableId },
        );
        let result = data;
        if (error?.code === 'PGRST202') {
          const legacy = await supabase.rpc('sk_read_settlement_events', {
            p_table_id: tableId,
          });
          if (legacy.error) throw legacy.error;
          result = { events: legacy.data, links: [] };
        } else if (error) throw error;
        if (!Array.isArray(result?.events) || !Array.isArray(result?.links))
          throw Error();
        if (active) {
          setSnapshot({
            scope: scope!,
            events: result.events,
            links: result.links,
          });
          setFailure(undefined);
        }
      } catch {
        if (active) {
          setSnapshot(undefined);
          setFailure({
            scope: scope!,
            message: 'Zahlungsstatus konnten nicht geladen werden.',
          });
        }
      } finally {
        loading = false;
        if (queued && active) {
          queued = false;
          void load();
        }
      }
    }
    // A Realtime revision bump triggers a reload; polling is only a fallback.
    let live = false;
    let poll: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(poll);
      if (active) poll = setTimeout(tick, live ? 60000 : 15000);
    };
    const tick = () => {
      if (AppState.currentState === 'active') void load();
      schedule();
    };
    const channel = supabase
      .channel(realtimeTopic(`settlement-signal:${scope}`))
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sk_settlement_signals',
          filter: `table_id=eq.${tableId}`,
        },
        () => void load(),
      )
      .subscribe((status) => {
        const wasLive = live;
        live = status === 'SUBSCRIBED';
        if (live && !wasLive) void load();
        schedule();
      });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load();
    });
    void load();
    schedule();
    return () => {
      active = false;
      clearTimeout(poll);
      appState.remove();
      void supabase.removeChannel(channel);
    };
  }, [scope, tableId, refresh]);

  const events = snapshot?.scope === scope ? snapshot?.events : undefined;
  async function record(paymentId: string, action: PaymentAction) {
    if (!tableId || !events || writing.current) return;
    writing.current = true;
    setBusy(true);
    try {
      await recordSettlementEvent(tableId, paymentId, action, events);
    } finally {
      writing.current = false;
      setBusy(false);
      setRefresh((value) => value + 1);
    }
  }
  return {
    events,
    links: snapshot?.scope === scope ? snapshot?.links : undefined,
    busy,
    error: failure?.scope === scope ? failure?.message : undefined,
    record,
  };
}

export async function recordSettlementEvent(
  tableId: string,
  paymentId: string,
  action: PaymentAction,
  events: PaymentEvent[],
) {
  const { error } = await supabase.rpc('sk_record_settlement_event', {
    p_table_id: tableId,
    p_payment_id: paymentId,
    p_action: action,
    p_request_id: Crypto.randomUUID(),
    p_expected_event:
      events.findLast((event) => event.payment_id === paymentId)?.id ?? null,
  });
  if (error) throw new Error(error.message);
}
