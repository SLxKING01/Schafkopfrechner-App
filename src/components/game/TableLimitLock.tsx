import { Layers } from 'lucide-react-native';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { appAlert } from '../../lib/appAlert';
import { useSharedTableStatus } from '../../services/shared/sharedTables';
import { useAuthStore } from '../../store/authStore';
import { useGameStore } from '../../store/gameStore';
import { authColors as c, authTextStyles } from '../../theme';
import { formEntering } from '../../theme/motion';
import { authControlSizes, authRadius, authSpacing } from '../../theme/spacing';
import { getStockBalanceCents, isStockBooking } from '../../utils/accounting';
import {
  limitedTableIds,
  MAX_RUNNING_TABLES,
  type TableGame,
  unpaidCount,
} from '../../utils/runningTables';
import { activeHands } from '../../utils/watten';
import { AppIcon } from '../ui/AppIcon';
import { AppText } from '../ui/AppText';

type LockedTable = {
  id: string;
  name: string;
  detail: string;
  /** Running here: finished right on this page. Otherwise it is opened. */
  action: 'finish' | 'payments' | 'shared';
};

function games(n: number, watten: boolean) {
  if (watten) return `${n} ${n === 1 ? 'Partie' : 'Partien'}`;
  return `${n} ${n === 1 ? 'Spiel' : 'Spiele'}`;
}

/**
 * Shown instead of the Neuer Tisch form while this game already has five
 * tables open. Finishing one of them unlocks the form right away.
 */
export function TableLimitLock({
  game,
  openingId = null,
  onOpenTable,
  onOpenSettlement,
  onOpenShared,
}: {
  game: TableGame;
  /** The shared table being loaded right now. */
  openingId?: string | null;
  /** Opens a running table to finish it there. */
  onOpenTable: (watten: boolean) => void;
  onOpenSettlement: (tableId: string) => void;
  onOpenShared: (tableId: string) => void;
}) {
  const watten = game === 'watten';
  const userId = useAuthStore((state) => state.user?.id);
  const currentTable = useGameStore((state) => state.currentTable);
  const activeGame = useGameStore((state) => state.activeGame);
  const archivedGameDays = useGameStore((state) => state.archivedGameDays);
  const settlements = useGameStore((state) => state.settlements);
  const rounds = useGameStore((state) => state.rounds);
  const players = useGameStore((state) => state.players);
  const sharedTables = useSharedTableStatus((state) =>
    state.tablesUserId === userId ? state.tables : null,
  );

  const tables = useMemo(() => {
    const ids = limitedTableIds(
      { currentTable, activeGame, archivedGameDays, settlements },
      sharedTables ?? [],
      game,
    );
    const list: LockedTable[] = [];
    const add = (table: LockedTable) => {
      if (ids.has(table.id) && !list.some((item) => item.id === table.id))
        list.push(table);
    };
    const played = (list: Parameters<typeof isStockBooking>[0][]) =>
      list.filter((round) => !isStockBooking(round)).length;
    if (currentTable)
      add({
        id: currentTable.id,
        name: currentTable.name,
        detail: activeGame
          ? `${games(played(rounds), watten)} · ${players.length} Spieler`
          : `${unpaidCount(settlements)} Zahlungen offen`,
        action: activeGame ? 'finish' : 'payments',
      });
    for (const day of archivedGameDays)
      add({
        id: day.table.id,
        name: day.table.name,
        detail: day.table.isActive
          ? `${games(played(day.rounds), watten)} · ${day.players.length} Spieler`
          : `${unpaidCount(day.settlements)} Zahlungen offen`,
        action: day.table.isActive ? 'finish' : 'payments',
      });
    for (const remote of sharedTables ?? [])
      add({
        id: remote.id,
        name: remote.name,
        detail: `Gemeinsam · ${remote.players.length} Spieler`,
        action: remote.active ? 'shared' : 'payments',
      });
    return list;
  }, [
    activeGame,
    archivedGameDays,
    currentTable,
    game,
    players.length,
    rounds,
    settlements,
    sharedTables,
    watten,
  ]);

  const finish = (table: LockedTable) => {
    const store = useGameStore.getState();
    const isCurrent = store.currentTable?.id === table.id && store.activeGame;
    if (!isCurrent && !store.resumeTable(table.id)) {
      appAlert('Tisch nicht gefunden', 'Bitte versuch es noch einmal.');
      return;
    }
    const state = useGameStore.getState();
    const partie = state.currentTable?.watten?.current;
    // A pot or a running Partie needs a decision only the table can ask for.
    if (
      getStockBalanceCents(state.rounds) > 0 ||
      (partie && activeHands(partie).length > 0)
    ) {
      onOpenTable(!!state.currentTable?.watten);
      return;
    }
    if (!state.finishGameDay())
      appAlert(
        'Abschluss nicht möglich',
        useGameStore.getState().finishError ??
          'Bitte öffne den Tisch und schließe ihn dort ab.',
      );
  };

  const press = (table: LockedTable) => {
    if (table.action === 'payments') return onOpenSettlement(table.id);
    if (table.action === 'shared') return onOpenShared(table.id);
    appAlert('Tisch abschließen?', `„${table.name}“ wird abgerechnet.`, [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Abschließen', onPress: () => finish(table) },
    ]);
  };

  return (
    <Animated.View entering={formEntering} style={styles.root}>
      <View style={styles.head}>
        <AppIcon icon={Layers} size="xl" color={c.goldHighlight} />
        <AppText accessibilityRole="header" style={styles.title}>
          {`Schon ${MAX_RUNNING_TABLES} Tische offen`}
        </AppText>
        <AppText style={styles.text}>
          Schließe einen ab, dann geht es weiter.
        </AppText>
      </View>
      <View style={styles.box}>
        {tables.map((table, index) => (
          <View
            key={table.id}
            style={[styles.row, index > 0 && styles.rowLine]}
          >
            <View style={styles.copy}>
              <AppText style={styles.name} numberOfLines={1}>
                {table.name}
              </AppText>
              <AppText style={styles.detail} numberOfLines={1}>
                {table.detail}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${table.name} ${
                table.action === 'finish' ? 'abschließen' : 'öffnen'
              }`}
              accessibilityState={{ busy: table.id === openingId }}
              disabled={openingId !== null}
              hitSlop={6}
              onPress={() => press(table)}
              style={({ pressed }) => [
                styles.action,
                pressed && styles.pressed,
              ]}
            >
              {table.id === openingId ? (
                <ActivityIndicator color={c.goldHighlight} size="small" />
              ) : (
                <AppText style={styles.actionText}>
                  {table.action === 'finish' ? 'Abschließen' : 'Öffnen'}
                </AppText>
              )}
            </Pressable>
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { gap: authSpacing.lg },
  head: {
    alignItems: 'center',
    gap: authSpacing.sm,
    paddingVertical: authSpacing.lg,
  },
  title: {
    ...authTextStyles.subtitle,
    color: c.textPrimary,
    textAlign: 'center',
  },
  text: { ...authTextStyles.caption, textAlign: 'center' },
  box: {
    backgroundColor: c.surfaceElevated,
    borderColor: c.borderSoft,
    borderRadius: authRadius.lg,
    borderWidth: 1,
    paddingHorizontal: authSpacing.lg,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: authSpacing.md,
    minHeight: authControlSizes.touch + authSpacing.md,
  },
  rowLine: {
    borderTopColor: c.borderSoft,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  name: { ...authTextStyles.body, color: c.textPrimary, fontWeight: '700' },
  detail: { ...authTextStyles.caption },
  action: {
    borderColor: c.borderGold,
    borderRadius: authRadius.pill,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: authSpacing.md,
  },
  actionText: {
    ...authTextStyles.caption,
    color: c.goldHighlight,
    fontWeight: '800',
  },
  pressed: { opacity: 0.8 },
});
