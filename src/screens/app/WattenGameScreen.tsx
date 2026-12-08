/**
 * Watten counting screen (concept 2.2–2.4). Two layouts: each pair counts at
 * its own end (top end turned by 180°), or one person counts for both.
 * At a shared table every action is written online at once; offline only
 * one phone may go on counting (concept 4.1, services/watten/wattenActions).
 */
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { Check, Ellipsis } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SharedTablePanel } from '../../components/game/SharedTablePanel';
import { AppIcon } from '../../components/ui/AppIcon';
import { AppText } from '../../components/ui/AppText';
import { InteractionSheet } from '../../components/ui/InteractionSheet';
import {
  type PartieEndInfo,
  TensionChip,
  WATTEN_MORE_KEYS,
  WattenColumn,
  WattenDoubleTapTip,
  WattenKeys,
  WattenLink,
  WattenNotice,
  WattenPairingPicker,
  WattenPartieEnd,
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
import type { WattenPair, WattenState, WattenTeam } from '../../types/game';
import { tableAccess } from '../../utils/tableAccess';
import {
  activeHands,
  otherTeam,
  partieOutcome,
  WATTEN_POINT_KEYS,
  WATTEN_TABLE_MODE,
  wattenPairings,
  wattenScore,
  wattenTension,
} from '../../utils/watten';

type Props = AppStackScreenProps<'WattenGame'>;
const TEAMS: WattenTeam[] = [0, 1];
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
  const userId = useAuthStore((state) => state.user?.id);
  const offline = useSharedConnection((state) => state.offline);
  const soloTableId = useWattenSolo((state) => state.tableId);
  const conflict = useSharedTableStatus(
    (state) => state.conflict?.tableId === table?.id && !!table,
  );
  const finishGameDay = useGameStore((state) => state.finishGameDay);
  const persistGame = useGameStore((state) => state.persistGame);

  // Starts as chosen when the table was created; the menu can switch.
  const [mirrored, setMirrored] = useState(
    () =>
      useGameStore.getState().currentTable?.settings.watten?.entry !== 'single',
  );
  const [selected, setSelected] = useState<WattenTeam | null>(null);
  const [needTeam, setNeedTeam] = useState(false);
  const [more, setMore] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const showTip = useWattenTipsStore(
    (state) => state.hydrated && !state.doubleTapExplained,
  );
  const markTipSeen = useWattenTipsStore(
    (state) => state.markDoubleTapExplained,
  );

  const settings = table?.settings.watten;
  const watten = table?.watten ?? NO_PARTIEN;
  const current = watten?.current;
  const access = wattenAccess(table, offline, soloTableId, userId);
  const locked = access === 'read' || access === 'offline';
  const canManage = tableAccess(table, userId).canManage;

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
  const sheets = (
    <>
      {/* Mounted only while open, like the statistics pickers. */}
      {menuOpen ? (
        <InteractionSheet visible onClose={() => setMenuOpen(false)}>
          <View style={styles.menu}>
            {current
              ? [
                  { value: true, label: 'Jedes Team trägt selbst ein' },
                  { value: false, label: 'Einer trägt für beide ein' },
                ].map((option) => (
                  <MenuRow
                    key={option.label}
                    label={option.label}
                    checked={mirrored === option.value}
                    onPress={() => {
                      setMirrored(option.value);
                      setSelected(null);
                      setNeedTeam(false);
                      setMenuOpen(false);
                    }}
                  />
                ))
              : null}
            {current ? <View style={styles.menuSeparator} /> : null}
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
            <View style={styles.menuSeparator} />
            <MenuRow label="Zur Tischübersicht" onPress={() => void leave()} />
            {canManage ? (
              <MenuRow label="Abend beenden" onPress={endEvening} />
            ) : null}
          </View>
        </InteractionSheet>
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
    setSelected(null);
    setNeedTeam(false);
    setMore(false);
    if (!(await send({ kind: 'hand', team, points }))) return;
    const next = useGameStore.getState().currentTable?.watten?.current;
    if (next && partieOutcome(next, settings))
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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

  const previous = watten.partien.at(-1);
  const nextNumber = (previous?.number ?? 0) + 1;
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
          onPick={(index) => {
            if (locked) return;
            void send({ kind: 'start', teams: pairings[index] }).then((ok) => {
              if (ok) void Haptics.selectionAsync();
            });
          }}
          onLeave={() => void leave()}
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

  const labels = current.teams.map(pairLabel) as [string, string];
  const hands = activeHands(current);
  const score = wattenScore(current);
  const tension = wattenTension(score, settings);
  const latestId = hands.at(-1)?.id;
  const outcome = partieOutcome(current, settings);
  const info = `Partie ${current.number} · bis ${settings.targetPoints}`;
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
      latestId={latestId}
      rotated={rotated}
      selected={!mirrored && selected === team}
      onDoubleTap={locked ? undefined : () => void book(team, 2)}
      onPress={
        mirrored
          ? undefined
          : () => {
              setSelected(team);
              setNeedTeam(false);
            }
      }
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
      {mirrored ? (
        <>
          <WattenTeamEnd
            team={0}
            rotated
            label={labels[0]}
            score={score[0]}
            tense={tension[0]}
            info={info}
            canUndo={hands.some((hand) => hand.team === 0)}
            disabled={locked}
            onPick={(points) => void book(0, points)}
            onUndo={() => void undo(0)}
          />
          <View style={styles.board}>
            <View style={styles.middleLine} />
            {column(0, true)}
            {column(1, false)}
            <View style={styles.menuSlot} pointerEvents="box-none">
              {menuButton}
            </View>
          </View>
          <WattenTeamEnd
            team={1}
            label={labels[1]}
            score={score[1]}
            tense={tension[1]}
            info={info}
            canUndo={hands.some((hand) => hand.team === 1)}
            disabled={locked}
            onPick={(points) => void book(1, points)}
            onUndo={() => void undo(1)}
          />
        </>
      ) : (
        <>
          <View style={styles.top}>
            <AppText style={styles.topText}>Partie {current.number}</AppText>
            <View style={styles.spacer} />
            <AppText style={styles.topText}>
              bis {settings.targetPoints} · gespannt ab {settings.tensionAt}
            </AppText>
            {menuButton}
          </View>
          <View style={styles.heads}>
            {TEAMS.map((team) => (
              <View key={team} style={styles.head}>
                <AppText numberOfLines={1} style={styles.headName}>
                  {labels[team]}{' '}
                  <AppText style={styles.headScore}>{score[team]}</AppText>
                </AppText>
                <View style={!tension[team] && styles.hidden}>
                  <TensionChip />
                </View>
              </View>
            ))}
          </View>
          <View style={styles.board}>
            <View style={styles.middleLine} />
            {column(0, false)}
            {column(1, false)}
          </View>
          <View style={styles.controls}>
            <AppText
              testID="watten-who-won"
              style={[styles.whoWon, needTeam && styles.whoWonAlert]}
            >
              Wer hat gewonnen?
            </AppText>
            <View style={styles.segments}>
              {TEAMS.map((team) => (
                <Pressable
                  key={team}
                  testID={`watten-select-${team}`}
                  accessibilityRole="button"
                  accessibilityLabel={labels[team]}
                  accessibilityState={{ selected: selected === team }}
                  onPress={() => {
                    setSelected(team);
                    setNeedTeam(false);
                  }}
                  style={[
                    styles.segment,
                    selected === team && styles.segmentOn,
                  ]}
                >
                  <AppText
                    numberOfLines={1}
                    style={[
                      styles.segmentText,
                      selected === team && styles.segmentTextOn,
                    ]}
                  >
                    {labels[team]}
                  </AppText>
                </Pressable>
              ))}
            </View>
            <WattenKeys
              values={more ? WATTEN_MORE_KEYS : WATTEN_POINT_KEYS}
              dimmed={selected === null}
              disabled={locked}
              onPick={(points) => {
                if (selected === null) {
                  setNeedTeam(true);
                  return;
                }
                void book(selected, points);
              }}
            />
            <View style={styles.subRow}>
              <WattenLink
                testID="watten-more"
                label={more ? 'Tasten 2 bis 5' : 'Mehr Punkte, 6 bis 10'}
                icon="more"
                text={more ? '2–5' : 'mehr'}
                active={more}
                onPress={() => setMore((value) => !value)}
              />
              <WattenLink
                testID="watten-undo"
                label="Letztes Spiel zurück"
                icon="undo"
                text="letztes Spiel zurück"
                disabled={locked || hands.length === 0}
                onPress={() => void undo()}
              />
            </View>
          </View>
        </>
      )}
      {endInfo ? (
        <WattenPartieEnd
          info={endInfo}
          mirrored={mirrored}
          onBook={() => void bookPartie()}
          onUndo={() => void undo()}
        />
      ) : null}
      {showTip && !endInfo ? (
        <WattenDoubleTapTip mirrored={mirrored} onDone={markTipSeen} />
      ) : null}
      {notices}
      {sheets}
    </View>
  );
}

function MenuRow({
  label,
  checked,
  onPress,
}: {
  label: string;
  checked?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={checked === undefined ? 'button' : 'radio'}
      accessibilityLabel={label}
      accessibilityState={checked === undefined ? undefined : { checked }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        pressed && authInteraction.pressed,
      ]}
    >
      <AppText style={styles.menuText}>{label}</AppText>
      {checked ? (
        <AppIcon icon={Check} size="sm" color={authColors.goldHighlight} />
      ) : null}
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
  },
  // Just below the menu button in the middle, readable from the bottom end.
  notices: {
    position: 'absolute',
    left: authSpacing.lg,
    right: authSpacing.lg,
    top: '50%',
    marginTop: authControlSizes.counter,
    alignItems: 'center',
  },
  pickerMenu: {
    position: 'absolute',
    right: authSpacing.md,
    paddingTop: authSpacing.md,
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
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: authSpacing.sm,
    paddingHorizontal: authSpacing.lg,
    paddingTop: authSpacing.md,
  },
  topText: { fontSize: authTypography.tiny, color: authColors.textFaint },
  spacer: { flex: 1 },
  heads: { flexDirection: 'row', paddingTop: authSpacing.sm },
  head: { flex: 1, alignItems: 'center', gap: authSpacing.xs },
  headName: { fontSize: authTypography.caption, fontWeight: '600' },
  headScore: {
    fontSize: authTypography.caption,
    color: authColors.textMutedGreen,
    fontVariant: ['tabular-nums'],
  },
  hidden: { opacity: 0 },
  controls: {
    paddingHorizontal: authSpacing.md,
    paddingTop: authSpacing.md,
    paddingBottom: authSpacing.md,
    gap: authSpacing.sm,
    borderTopWidth: 1,
    borderTopColor: authColors.borderSoft,
  },
  whoWon: {
    fontSize: authTypography.tiny,
    color: authColors.textFaint,
    textAlign: 'center',
  },
  whoWonAlert: { color: authColors.goldHighlight, fontWeight: '600' },
  segments: { flexDirection: 'row', gap: authSpacing.sm },
  segment: {
    flex: 1,
    minHeight: authControlSizes.touch,
    borderRadius: authRadius.sm,
    borderWidth: 1,
    borderColor: authColors.controlSeparator,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: authSpacing.sm,
  },
  segmentOn: {
    backgroundColor: authColors.selectedSurface,
    borderColor: authColors.gold,
  },
  segmentText: { fontSize: authTypography.caption },
  segmentTextOn: { color: authColors.goldHighlight, fontWeight: '600' },
  subRow: { flexDirection: 'row', justifyContent: 'space-between' },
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
