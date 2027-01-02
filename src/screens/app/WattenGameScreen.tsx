/**
 * Watten counting screen (concept 2.2–2.4). Each pair counts at its
 * own end of the phone (top end turned by 180°).
 * At a shared table every action is written online at once; offline only
 * one phone may go on counting (concept 4.1, services/watten/wattenActions).
 */
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { Ellipsis, Trophy } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SharedTablePanel } from '../../components/game/SharedTablePanel';
import { AppIcon } from '../../components/ui/AppIcon';
import { AppSwitch } from '../../components/ui/AppSwitch';
import { AppText } from '../../components/ui/AppText';
import { InteractionSheet } from '../../components/ui/InteractionSheet';
import {
  formatWattenAmount,
  type PartieEndInfo,
  type StandingRow,
  WattenColumn,
  WattenDoubleTapTip,
  WattenLink,
  WattenNotice,
  WattenPairingPicker,
  WattenPartieEnd,
  WattenStandings,
  WattenStandingsSheet,
  WattenTeamEnd,
} from '../../components/watten/WattenBoard';
import { WattenHistory } from '../../components/watten/WattenHistory';
import { appAlert } from '../../lib/appAlert';
import type { AppStackScreenProps } from '../../navigation/types';
import {
  useSharedConnection,
  useSharedTableStatus,
} from '../../services/shared/sharedTables';
import {
  checkWattenConnection,
  countAloneOffline,
  releaseSoloIfSynced,
  runWattenChange,
  useWattenSolo,
  wattenAccess,
} from '../../services/watten/wattenActions';
import { useAuthStore } from '../../store/authStore';
import { useGameStore, type WattenChange } from '../../store/gameStore';
import { useWattenTipsStore } from '../../store/wattenTipsStore';
import { authColors } from '../../theme/colors';
import {
  authControlSizes,
  authInteraction,
  authRadius,
  authSpacing,
} from '../../theme/spacing';
import { authTypography } from '../../theme/typography';
import type {
  GameRound,
  WattenPair,
  WattenState,
  WattenTeam,
} from '../../types/game';
import { tableAccess } from '../../utils/tableAccess';
import {
  activeHands,
  activeMarks,
  canMarkTension,
  isManualMark,
  otherTeam,
  partieOutcome,
  partieStake,
  WATTEN_MAX_STAKE,
  WATTEN_TABLE_MODE,
  wattenPairings,
  wattenScore,
  wattenStrokes,
} from '../../utils/watten';

type Props = AppStackScreenProps<'WattenGame'>;
const NO_PARTIEN: WattenState = { partien: [] };

const samePair = (a: WattenPair, b: WattenPair) =>
  (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);

// Without it, leaving before the wake lock is active rejects unhandled.
const KEEP_AWAKE = { suppressDeactivateWarnings: true };

export function WattenGameScreen({ navigation }: Props) {
  // The phone lies on the table for a long time while counting.
  useKeepAwake(undefined, KEEP_AWAKE);
  const insets = useSafeAreaInsets();
  const table = useGameStore((state) => state.currentTable);
  const players = useGameStore((state) => state.players);
  const rounds = useGameStore((state) => state.rounds);
  const balances = useGameStore((state) => state.balances);
  const userId = useAuthStore((state) => state.user?.id);
  const offline = useSharedConnection((state) => state.offline);
  const soloTableId = useWattenSolo((state) => state.tableId);
  const conflict = useSharedTableStatus(
    (state) => state.conflict?.tableId === table?.id && !!table,
  );
  const finishGameDay = useGameStore((state) => state.finishGameDay);
  const persistGame = useGameStore((state) => state.persistGame);

  const [menuOpen, setMenuOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [standingsOpen, setStandingsOpen] = useState(false);
  /** The Partie just booked, while its standings are shown. */
  const [standingsFor, setStandingsFor] = useState<string | null>(null);
  /** A raised amount for the next Partie; null = the table amount. */
  const [nextStake, setNextStake] = useState<number | null>(null);
  const showTip = useWattenTipsStore(
    (state) => state.hydrated && !state.doubleTapExplained,
  );
  const markTipSeen = useWattenTipsStore(
    (state) => state.markDoubleTapExplained,
  );
  const sumPoints = useWattenTipsStore((state) => state.sumPoints);
  const setSumPoints = useWattenTipsStore((state) => state.setSumPoints);

  const settings = table?.settings.watten;
  const watten = table?.watten ?? NO_PARTIEN;
  const current = watten?.current;
  const access = wattenAccess(table, offline, soloTableId, userId);
  const locked = access === 'read' || access === 'offline';
  const canManage = tableAccess(table, userId).canManage;

  // A Partie ends here or on another phone: show where the evening stands.
  const runningId = current?.id;
  const lastRunning = useRef(runningId);
  useEffect(() => {
    const ended = lastRunning.current;
    lastRunning.current = runningId;
    if (!ended || runningId) return;
    const booked = useGameStore
      .getState()
      .currentTable?.watten?.partien.find((entry) => entry.id === ended);
    if (booked?.roundId) {
      setStandingsFor(ended);
      setStandingsOpen(false);
      setNextStake(null);
    }
  }, [runningId]);

  // Back online with every hand sent: all phones may count again.
  useEffect(() => {
    releaseSoloIfSynced();
  }, [offline, table?.shared?.baseline, soloTableId]);

  /** Send one action; explains why when it was not counted. */
  const send = useCallback(async (change: WattenChange) => {
    const result = await runWattenChange(change);
    if (!result.ok && result.message)
      appAlert('Nicht eingetragen', result.message);
    return result.ok;
  }, []);
  const name = useCallback(
    (id: string) => players.find((player) => player.id === id)?.name ?? '?',
    [players],
  );
  const pairLabel = useCallback(
    (pair: WattenPair) => pair.map(name).join(' · '),
    [name],
  );
  const pairings = useMemo(() => {
    try {
      return wattenPairings(players.map((player) => player.id));
    } catch {
      return [];
    }
  }, [players]);

  const leave = useCallback(async () => {
    setMenuOpen(false);
    try {
      await persistGame();
    } catch {
      appAlert('Speichern fehlgeschlagen', 'Bitte versuch es noch einmal.');
      return;
    }
    navigation.navigate('AppTabs', { screen: 'GameLobby' });
  }, [navigation, persistGame]);

  const finish = useCallback(() => {
    const tableId = useGameStore.getState().currentTable?.id;
    if (!finishGameDay()) {
      appAlert(
        'Abschluss nicht möglich',
        useGameStore.getState().finishError ??
          'Bitte prüfe den Tisch und versuch es noch einmal.',
      );
      return;
    }
    if (tableId) navigation.navigate('Settlement', { tableId });
  }, [finishGameDay, navigation]);

  const endEvening = useCallback(() => {
    setMenuOpen(false);
    const running = useGameStore.getState().currentTable?.watten?.current;
    const score = running ? wattenScore(running) : null;
    if (running && score && activeHands(running).length > 0) {
      appAlert(
        `Laufende Partie ${score[0]} : ${score[1]}`,
        'Spielstand speichern oder verwerfen? Beim Speichern bleibt der Tisch offen und ihr könnt später weiterspielen. Eine verworfene Partie bringt kein Geld.',
        [
          { text: 'Abbrechen', style: 'cancel' },
          {
            text: 'Verwerfen',
            style: 'destructive',
            onPress: () => {
              void send({ kind: 'discard' }).then((ok) => ok && finish());
            },
          },
          { text: 'Spielstand speichern', onPress: () => void leave() },
        ],
      );
      return;
    }
    appAlert('Abend beenden?', 'Danach geht es zur Abrechnung.', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Abend beenden',
        onPress: () => {
          if (!running) finish();
          else void send({ kind: 'discard' }).then((ok) => ok && finish());
        },
      },
    ]);
  }, [finish, leave, send]);

  const deleteHand = useCallback(
    (handId: string, label: string) =>
      appAlert('Spiel löschen?', `${label} zählt danach nicht mehr.`, [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Löschen',
          style: 'destructive',
          onPress: () => {
            void send({ kind: 'delete', handId }).then((ok) => {
              if (ok) void Haptics.selectionAsync();
            });
          },
        },
      ]),
    [send],
  );
  const openFromMenu = useCallback((open: () => void) => {
    setMenuOpen(false);
    open();
  }, []);
  const finished = watten.partien.filter((entry) => entry.roundId);
  /**
   * The rows of the two pairs, or nothing once the pairs changed or partners
   * stand differently, for example after an interim payment.
   */
  const mergePairs = (rows: StandingRow[]): StandingRow[] | undefined => {
    const teams = finished[0]?.teams;
    if (
      !teams ||
      rows.length !== 4 ||
      !finished.every((entry) =>
        entry.teams.some((pair) => samePair(pair, teams[0])),
      )
    )
      return undefined;
    const cents = (amount = 0) => Math.round(amount * 100);
    const merged = teams.flatMap((pair) => {
      const [a, b] = pair.map((id) => rows.find((row) => row.id === id));
      return a &&
        b &&
        a.wins === b.wins &&
        cents(a.amount) === cents(b.amount) &&
        cents(a.delta) === cents(b.delta)
        ? [{ ...a, id: pair.join('-'), names: [...a.names, ...b.names] }]
        : [];
    });
    return merged.length === 2 ? merged : undefined;
  };
  /**
   * Best first; with a round also what that round changed. Pairs that stayed
   * together all evening share one line.
   */
  const standingRows = (round?: GameRound): StandingRow[] => {
    const winners = round?.winnerIds ?? [];
    const losers = round?.loserIds ?? [];
    const cents = (amount: number) => Math.round(amount * 100);
    const totalCents = cents(round?.amount ?? 0);
    const single = players.map(
      (player): StandingRow => ({
        id: player.id,
        names: [player.name],
        rank: 0,
        wins: finished.filter((entry) =>
          rounds
            .find((item) => item.id === entry.roundId)
            ?.winnerIds?.includes(player.id),
        ).length,
        amount:
          balances.find((entry) => entry.playerId === player.id)?.amount ?? 0,
        delta: !round
          ? undefined
          : winners.includes(player.id)
            ? totalCents / Math.max(1, winners.length) / 100
            : losers.includes(player.id)
              ? -totalCents / Math.max(1, losers.length) / 100
              : 0,
      }),
    );
    const rows = (mergePairs(single) ?? single).sort(
      (a, b) => cents(b.amount) - cents(a.amount) || b.wins - a.wins,
    );
    // Equal money, equal place.
    for (const row of rows)
      row.rank =
        1 +
        rows.filter((other) => cents(other.amount) > cents(row.amount)).length;
    return rows;
  };
  const sheets = (
    <>
      {/* Mounted only while open, like the statistics pickers. */}
      {menuOpen ? (
        <InteractionSheet visible onClose={() => setMenuOpen(false)}>
          <View style={styles.menu}>
            <MenuRow
              label="Spielverlauf"
              onPress={() => openFromMenu(() => setHistoryOpen(true))}
            />
            <MenuRow
              label="Regeln & Tarife"
              onPress={() =>
                openFromMenu(() => navigation.navigate('EditTable'))
              }
            />
            <View style={styles.menuRow}>
              <AppText style={styles.menuText}>Punkte aufsummieren</AppText>
              <AppSwitch
                accessibilityLabel="Punkte aufsummieren"
                value={sumPoints}
                onValueChange={setSumPoints}
                trackColor={{
                  false: authColors.controlSeparator,
                  true: authColors.gold,
                }}
                ios_backgroundColor={authColors.controlSeparator}
                thumbColor={authColors.textPrimary}
              />
            </View>
            <View style={styles.menuSeparator} />
            <MenuRow label="Zur Tischübersicht" onPress={() => void leave()} />
            {canManage ? (
              <MenuRow label="Abend beenden" onPress={endEvening} />
            ) : null}
          </View>
        </InteractionSheet>
      ) : null}
      {standingsOpen ? (
        <WattenStandingsSheet
          rows={standingRows()}
          partien={finished.length}
          onClose={() => setStandingsOpen(false)}
        />
      ) : null}
      {historyOpen ? (
        <WattenHistory
          watten={watten}
          rounds={rounds}
          pairLabel={pairLabel}
          onDeleteHand={deleteHand}
          onClose={() => setHistoryOpen(false)}
        />
      ) : null}
    </>
  );

  if (!table || table.mode !== WATTEN_TABLE_MODE || !settings) {
    return (
      <View style={[styles.screen, styles.empty, { paddingTop: insets.top }]}>
        <AppText style={styles.emptyText}>Kein Watten-Tisch geöffnet.</AppText>
        <WattenLink
          label="Zur Tischübersicht"
          text="Zur Tischübersicht"
          onPress={() =>
            navigation.navigate('AppTabs', { screen: 'GameLobby' })
          }
        />
      </View>
    );
  }

  const book = async (team: WattenTeam, points: number) => {
    if (!(await send({ kind: 'hand', team, points }))) return;
    const next = useGameStore.getState().currentTable?.watten?.current;
    if (next && partieOutcome(next, settings))
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };
  const mark = async (team: WattenTeam) => {
    if (await send({ kind: 'mark', team }))
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };
  const undo = async (team?: WattenTeam) => {
    if (await send({ kind: 'undo', team })) void Haptics.selectionAsync();
  };
  const bookPartie = async () => {
    if (await send({ kind: 'book' }))
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else if (access === 'local')
      appAlert(
        'Partie nicht gewertet',
        'Die Partie konnte nicht gebucht werden. Bitte versuch es noch einmal.',
      );
  };
  const notice =
    access === 'read' ? (
      <WattenNotice text="Nur lesen: An diesem Tisch trägt ein anderes Handy ein." />
    ) : access === 'offline' ? (
      <WattenNotice
        text="Keine Verbindung. Am gemeinsamen Tisch kann nur mit Internet eingetragen werden."
        action={{
          label: 'Ohne Internet auf diesem Handy weiterzählen',
          onPress: () =>
            appAlert(
              'Auf diesem Handy weiterzählen?',
              'Nur ein Handy darf jetzt eintragen. Die anderen tragen nichts ein, bis die Verbindung zurück ist.',
              [
                { text: 'Abbrechen', style: 'cancel' },
                { text: 'Weiterzählen', onPress: countAloneOffline },
              ],
            ),
        }}
        secondary={{
          label: 'Erneut verbinden',
          onPress: () => void checkWattenConnection(),
        }}
      />
    ) : access === 'solo' ? (
      <WattenNotice
        text={
          offline
            ? 'Ohne Internet: Nur dieses Handy zählt. Die Spiele werden nachgeschickt, sobald die Verbindung zurück ist.'
            : 'Die Spiele dieses Handys werden gerade nachgeschickt.'
        }
        secondary={{
          label: 'Erneut verbinden',
          onPress: () => void checkWattenConnection(),
        }}
      />
    ) : null;
  const notices = (
    <View style={styles.notices} pointerEvents="box-none">
      {notice}
      {conflict ? <SharedTablePanel issuesOnly /> : null}
    </View>
  );

  const menuButton = (
    <Pressable
      testID="watten-menu"
      accessibilityRole="button"
      accessibilityLabel="Menü"
      hitSlop={authSpacing.sm}
      onPress={() => setMenuOpen(true)}
      style={({ pressed }) => [
        styles.menuButton,
        pressed && authInteraction.pressed,
      ]}
    >
      <AppIcon icon={Ellipsis} size="sm" color={authColors.textMuted} />
    </Pressable>
  );

  const standingsButton = (
    <Pressable
      testID="watten-open-standings"
      accessibilityRole="button"
      accessibilityLabel="Zwischenstand"
      hitSlop={authSpacing.sm}
      onPress={() => setStandingsOpen(true)}
      style={({ pressed }) => [
        styles.menuButton,
        pressed && authInteraction.pressed,
      ]}
    >
      <AppIcon icon={Trophy} size="sm" color={authColors.goldHighlight} />
    </Pressable>
  );

  const previous = watten.partien.at(-1);
  const nextNumber = (previous?.number ?? 0) + 1;
  const bookedRound =
    !current && previous?.id === standingsFor && previous.roundId
      ? rounds.find((round) => round.id === previous.roundId)
      : undefined;
  if (previous && bookedRound) {
    const score = wattenScore(previous);
    const winner: WattenTeam = score[1] > score[0] ? 1 : 0;
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <WattenStandings
          number={previous.number}
          winnerLabel={pairLabel(previous.teams[winner])}
          score={[score[winner], score[otherTeam(winner)]]}
          rows={standingRows(bookedRound)}
          onNext={() => setStandingsFor(null)}
          onEndEvening={canManage ? endEvening : undefined}
        />
        <View style={[styles.pickerMenu, { top: insets.top }]}>
          {menuButton}
        </View>
        {notices}
        {sheets}
      </View>
    );
  }
  if (!current) {
    const lastIndex = previous
      ? pairings.findIndex(([a]) =>
          previous.teams.some((team) => samePair(team, a)),
        )
      : -1;
    const lastScore = previous?.roundId ? wattenScore(previous) : null;
    const lastWinner = lastScore ? (lastScore[1] > lastScore[0] ? 1 : 0) : 0;
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <WattenPairingPicker
          number={nextNumber}
          options={pairings.map(([a, b]) => ({
            left: pairLabel(a),
            right: pairLabel(b),
          }))}
          lastIndex={lastIndex >= 0 ? lastIndex : undefined}
          lastPartie={
            previous && lastScore
              ? {
                  winnerLabel: pairLabel(previous.teams[lastWinner]),
                  score: [
                    lastScore[lastWinner],
                    lastScore[otherTeam(lastWinner)],
                  ],
                }
              : undefined
          }
          stake={
            locked
              ? undefined
              : {
                  value: nextStake ?? settings.stakePerLoser,
                  min: settings.stakePerLoser,
                  max: Math.max(WATTEN_MAX_STAKE, settings.stakePerLoser),
                  onChange: (value) =>
                    setNextStake(
                      Math.round(value * 100) >
                        Math.round(settings.stakePerLoser * 100)
                        ? value
                        : null,
                    ),
                }
          }
          onPick={(index) => {
            if (locked) return;
            void send({
              kind: 'start',
              teams: pairings[index],
              ...(nextStake !== null ? { stake: nextStake } : {}),
            }).then((ok) => {
              if (!ok) return;
              setNextStake(null);
              void Haptics.selectionAsync();
            });
          }}
          onLeave={() => void leave()}
          onEndEvening={canManage ? endEvening : undefined}
        />
        <View style={[styles.pickerMenu, { top: insets.top }]}>
          {standingsButton}
          {menuButton}
        </View>
        {notices}
        {sheets}
      </View>
    );
  }

  const labels = current.teams.map(pairLabel) as [string, string];
  const hands = activeHands(current);
  const score = wattenScore(current);
  const strokes = wattenStrokes(current, settings);
  const canMark = locked ? [false, false] : canMarkTension(current, settings);
  const marks = activeMarks(current);
  const hasEntries = (team: WattenTeam) =>
    hands.some((hand) => hand.team === team) ||
    marks.some((entry) => entry.team === team);
  const outcome = partieOutcome(current, settings);
  // A raised amount is named where the pair looks: "bis 15 · 1,00 €".
  const raised = current.stake !== undefined;
  const info = `bis ${settings.targetPoints}${raised ? ` · ${formatWattenAmount(partieStake(current, settings))}` : ''}`;
  const endInfo: PartieEndInfo | null = outcome
    ? {
        number: current.number,
        winnerLabel: labels[outcome.winner],
        loserLabel: labels[otherTeam(outcome.winner)],
        score: [score[outcome.winner], score[otherTeam(outcome.winner)]],
        reason: outcome.reason,
        factor: outcome.factor,
        amountPerPlayer: outcome.amountPerPlayer,
      }
    : null;
  const column = (team: WattenTeam, rotated: boolean) => (
    <WattenColumn
      key={team}
      team={team}
      label={labels[team]}
      hands={hands.filter((hand) => hand.team === team)}
      sum={sumPoints}
      rotated={rotated}
      stroke={strokes[team]}
      glow={!isManualMark(settings)}
      onDoubleTap={locked ? undefined : () => void book(team, 2)}
    />
  );

  return (
    <View
      testID="watten-screen"
      style={[
        styles.screen,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <WattenTeamEnd
        team={0}
        rotated
        label={labels[0]}
        score={score[0]}
        tense={strokes[0]}
        info={info}
        canUndo={hasEntries(0)}
        canMark={canMark[0]}
        disabled={locked}
        onPick={(points) => void book(0, points)}
        onUndo={() => void undo(0)}
        onMark={() => void mark(0)}
      />
      <View style={styles.board}>
        <View style={styles.middleLine} />
        {column(0, true)}
        {column(1, false)}
        <View style={styles.menuSlot} pointerEvents="box-none">
          {standingsButton}
          {menuButton}
        </View>
      </View>
      <WattenTeamEnd
        team={1}
        label={labels[1]}
        score={score[1]}
        tense={strokes[1]}
        info={info}
        canUndo={hasEntries(1)}
        canMark={canMark[1]}
        disabled={locked}
        onPick={(points) => void book(1, points)}
        onUndo={() => void undo(1)}
        onMark={() => void mark(1)}
      />
      {endInfo ? (
        <WattenPartieEnd
          info={endInfo}
          onBook={() => void bookPartie()}
          onUndo={() => void undo()}
        />
      ) : null}
      {showTip && !endInfo ? <WattenDoubleTapTip onDone={markTipSeen} /> : null}
      {notices}
      {sheets}
    </View>
  );
}

function MenuRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        pressed && authInteraction.pressed,
      ]}
    >
      <AppText style={styles.menuText}>{label}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: authColors.tableBackground },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: authSpacing.md,
  },
  emptyText: { color: authColors.textMuted },
  board: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: authSpacing.sm,
  },
  middleLine: {
    position: 'absolute',
    left: '50%',
    top: authSpacing.sm,
    bottom: authSpacing.sm,
    width: 2,
    marginLeft: -1,
    borderRadius: 1,
    backgroundColor: authColors.borderGold,
  },
  menuSlot: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: authSpacing.lg,
  },
  // Just below the buttons in the middle, readable from the bottom end.
  notices: {
    position: 'absolute',
    left: authSpacing.lg,
    right: authSpacing.lg,
    top: '50%',
    marginTop: authControlSizes.counter + authSpacing.lg,
    alignItems: 'center',
  },
  pickerMenu: {
    position: 'absolute',
    right: authSpacing.md,
    paddingTop: authSpacing.md,
    flexDirection: 'row',
    gap: authSpacing.lg,
  },
  menuButton: {
    width: authControlSizes.counter,
    height: authControlSizes.counter,
    borderRadius: authRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: authColors.tableBackground,
    borderWidth: 1,
    borderColor: authColors.borderGold,
  },
  menu: { paddingHorizontal: authSpacing.lg, paddingBottom: authSpacing.xl },
  menuRow: {
    minHeight: authControlSizes.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  menuText: { fontSize: authTypography.body },
  menuSeparator: {
    height: 1,
    backgroundColor: authColors.borderSoft,
    marginVertical: authSpacing.sm,
  },
});
