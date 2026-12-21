import { useEffect, useState, useSyncExternalStore } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { appAlert } from '../../lib/appAlert';
import {
  captureGameState,
  type CloudGameState,
  getSyncConflict,
  resolveSyncConflict,
  subscribeSyncConflict,
} from '../../services/sync/syncGameState';
import {
  getStorageIssues,
  reliableStorage,
  subscribeStorageIssues,
} from '../../storage/reliableStorage';
import { useAuthStore } from '../../store/authStore';
import { useGameStore } from '../../store/gameStore';
import { authColors } from '../../theme/colors';
import { authTypography } from '../../theme/typography';
import { getStockBalanceCents, isPlayedRound } from '../../utils/accounting';
import { formatOverviewMoney } from '../../utils/gameOverview';
import { GoldButton } from '../auth/GoldButton';
import { AppText } from '../ui/AppText';

/**
 * Device and cloud save problems. As `dot` it is only a gold dot (next to
 * the table title); tapping it explains the problem or opens the comparison.
 */
export function SyncStatus({ dot = false }: { dot?: boolean } = {}) {
  const conflict = useSyncExternalStore(
    subscribeSyncConflict,
    getSyncConflict,
    getSyncConflict,
  );
  const issues = useSyncExternalStore(
    subscribeStorageIssues,
    getStorageIssues,
    getStorageIssues,
  );
  const userId = useAuthStore((state) => state.user?.id);
  const rounds = useGameStore((state) => state.rounds);
  const table = useGameStore((state) => state.currentTable);
  const syncError = useGameStore((state) => state.syncError);
  const [deviceCheck, setDeviceCheck] = useState<{
    rounds: typeof rounds;
    table: typeof table;
    issues: typeof issues;
    saved: boolean;
  } | null>(null);
  const deviceNotSaved =
    deviceCheck?.rounds === rounds &&
    deviceCheck?.table === table &&
    deviceCheck?.issues === issues
      ? !deviceCheck.saved
      : false;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let disposed = false;
    void reliableStorage
      .confirmWrite('schafkopfrechner-games')
      .then((saved) => {
        if (!disposed) setDeviceCheck({ rounds, table, issues, saved });
      });
    return () => {
      disposed = true;
    };
  }, [rounds, table, issues]);
  const ownConflict = conflict?.ownerId === userId ? conflict : null;
  async function choose(choice: 'local' | 'remote') {
    if (!ownConflict || busy) return;
    setBusy(true);
    setError('');
    try {
      await resolveSyncConflict(choice, ownConflict);
      setOpen(false);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : ((reason as { message?: string })?.message ??
              'Übernahme fehlgeschlagen. Bitte erneut prüfen.'),
      );
    } finally {
      setBusy(false);
    }
  }
  function summary(title: string, snapshot: CloudGameState) {
    return (
      <View style={styles.summary}>
        <AppText style={styles.gold}>{title}</AppText>
        <AppText>
          {snapshot.currentTable?.name ?? 'Kein aktueller Tisch'}
        </AppText>
        <AppText>
          {snapshot.rounds.filter(isPlayedRound).length} Spiele am Tisch ·{' '}
          {snapshot.archivedGameDays?.length ?? 0} archivierte Tische ·{' '}
          {snapshot.games.length} ältere Spiele
        </AppText>
        <AppText>
          {snapshot.players.map(({ name }) => name).join(', ') ||
            'Keine Tischspieler'}
        </AppText>
        <AppText>
          Stock: {formatOverviewMoney(getStockBalanceCents(snapshot.rounds))}
        </AppText>
        {snapshot.players.map((player) => (
          <AppText key={player.id}>
            {player.name}:{' '}
            {formatOverviewMoney(
              Math.round(
                (snapshot.balances.find(
                  ({ playerId }) => playerId === player.id,
                )?.amount ?? 0) * 100,
              ),
            )}
          </AppText>
        ))}
      </View>
    );
  }
  const problem = !!(deviceNotSaved || ownConflict || (userId && syncError));
  const pressDot = () => {
    if (ownConflict) {
      setError('');
      setOpen(true);
    } else if (userId && syncError)
      appAlert('Cloud-Abgleich fehlgeschlagen', undefined, [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Erneut versuchen',
          onPress: () => void useGameStore.getState().syncNow(),
        },
      ]);
    else appAlert('Auf Gerät noch nicht gesichert');
  };
  return (
    <>
      {dot && problem ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            ownConflict
              ? 'Cloud-Konflikt: Sicherungsfassungen vergleichen'
              : userId && syncError
                ? 'Cloud-Abgleich fehlgeschlagen'
                : 'Auf Gerät noch nicht gesichert'
          }
          hitSlop={14}
          onPress={pressDot}
          style={styles.dotButton}
        >
          <View style={styles.dot} />
        </Pressable>
      ) : null}
      {!dot && problem ? (
        <View accessibilityLiveRegion="polite" style={styles.status}>
          {deviceNotSaved ? (
            <AppText style={styles.caption}>
              Auf Gerät noch nicht gesichert
            </AppText>
          ) : null}
          {userId && (ownConflict || syncError) ? (
            <AppText style={styles.caption}>
              {ownConflict
                ? 'Cloud-Konflikt: keine Fassung überschrieben'
                : 'Cloud-Abgleich fehlgeschlagen'}
            </AppText>
          ) : null}
          {ownConflict ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sicherungsfassungen vergleichen"
              style={styles.action}
              onPress={() => {
                setError('');
                setOpen(true);
              }}
            >
              <AppText style={styles.gold}>Fassungen vergleichen</AppText>
            </Pressable>
          ) : userId && syncError ? (
            <Pressable
              accessibilityRole="button"
              style={styles.action}
              onPress={() => {
                void useGameStore.getState().syncNow();
              }}
            >
              <AppText style={styles.gold}>
                Cloud-Abgleich erneut versuchen
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <Modal
        transparent
        visible={open && !!ownConflict}
        animationType="fade"
        onRequestClose={() => {
          if (!busy) setOpen(false);
        }}
      >
        <View style={styles.modal}>
          <ScrollView
            style={styles.dialog}
            contentContainerStyle={styles.content}
          >
            <AppText variant="title">Sicherungsfassungen vergleichen</AppText>
            <AppText>
              Es wird eine vollständige Fassung übernommen. Runden werden nicht
              automatisch vermischt. Beide Fassungen werden vorher auf diesem
              Gerät gesichert.
            </AppText>
            {ownConflict ? (
              <>
                {summary('Dieses Gerät', captureGameState())}
                {summary('Cloud', ownConflict.remote)}
              </>
            ) : null}
            {error ? <AppText style={styles.error}>{error}</AppText> : null}
            <GoldButton
              title="Gerätefassung verwenden"
              disabled={busy}
              loading={busy}
              onPress={() => {
                void choose('local');
              }}
            />
            <GoldButton
              title="Cloud-Fassung verwenden"
              disabled={busy}
              onPress={() => {
                void choose('remote');
              }}
            />
            <Pressable
              accessibilityRole="button"
              style={styles.action}
              disabled={busy}
              onPress={() => setOpen(false)}
            >
              <AppText>Abbrechen</AppText>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}
const styles = StyleSheet.create({
  status: { gap: 2, paddingVertical: 4 },
  dotButton: { padding: 4 },
  dot: {
    backgroundColor: authColors.goldHighlight,
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  caption: {
    color: authColors.textMutedGreen,
    fontSize: authTypography.control,
  },
  gold: { color: authColors.goldHighlight, fontWeight: '700' },
  action: { minHeight: 44, justifyContent: 'center' },
  modal: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  dialog: {
    maxHeight: '90%',
    backgroundColor: authColors.tableBackgroundMid,
    borderRadius: 20,
  },
  content: { gap: 16, padding: 20 },
  summary: {
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    borderColor: authColors.inputBorder,
  },
  error: { color: authColors.errorText },
});
