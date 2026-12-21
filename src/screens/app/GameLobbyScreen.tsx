import { useNavigation, useScrollToTop } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import {
  Bell,
  ChevronRight,
  Copy,
  GripVertical,
  Heart,
  Leaf,
  LogOut,
  type LucideProps,
  Mail,
  Nut,
  Pencil,
  Pin,
  Plus,
  ReceiptText,
  Spade,
  Trash2,
} from 'lucide-react-native';
import type { ComponentRef, ComponentType } from 'react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  type ListRenderItemInfo,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  NestableDraggableFlatList,
  NestableScrollContainer,
  type RenderItemParams,
} from 'react-native-draggable-flatlist';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { FadeOutLeft } from 'react-native-reanimated';

import { AuthBackground } from '../../components/auth/AuthBackground';
import { GoldButton } from '../../components/auth/GoldButton';
import { SchafkopfBackdrop } from '../../components/dashboard/SchafkopfBackdrop';
import { EmptyGameState } from '../../components/game/EmptyGameState';
import { SharedTableConflictNotice } from '../../components/game/SharedTablePanel';
import { AppIcon } from '../../components/ui/AppIcon';
import { AppText } from '../../components/ui/AppText';
import { CardShuffleLoader } from '../../components/ui/CardShuffleLoader';
import { PageHeader } from '../../components/ui/PageHeader';
import { useOpenPaymentCounts } from '../../hooks/useOpenPaymentCounts';
import { useOpenSharedTable } from '../../hooks/useOpenSharedTable';
import { useReceivedInvitations } from '../../hooks/useReceivedInvitations';
import { appAlert } from '../../lib/appAlert';
import type { AppStackParamList } from '../../navigation/types';
import { deleteTable } from '../../services/game/deleteTable';
import {
  exitSharedTable,
  isSharedTableOnDevice,
  refreshOpenedTable,
  useSharedTableStatus,
} from '../../services/shared/sharedTables';
import { useAuthStore } from '../../store/authStore';
import { useGameModeStore } from '../../store/gameModeStore';
import { useGameStore } from '../../store/gameStore';
import { useTableVisibilityStore } from '../../store/tableVisibilityStore';
import { authColors } from '../../theme/colors';
import { authControlSizes, authRadius, authSpacing } from '../../theme/spacing';
import { authTypography } from '../../theme/typography';
import type {
  GameRound,
  GameTable,
  Player,
  PlayerBalance,
} from '../../types/game';
import { isStockBooking } from '../../utils/accounting';
import { formatOverviewMoney } from '../../utils/gameOverview';
import {
  canStartAnotherTable,
  isParkedRunningTable,
  runningTableIds,
  runningTableLimitMessage,
  type TableStatus,
  tableStatus,
  unpaidCount,
} from '../../utils/runningTables';
import { isWattenTable, supportedGameDays } from '../../utils/tableMode';
import {
  areTableOrderIdsEqual,
  sanitizeTableOrderIds,
} from '../../utils/tableOrder';
import { wattenScore } from '../../utils/watten';

const screenColors = {
  background: authColors.tableBackground,
  backgroundMid: authColors.tableBackgroundMid,
  backgroundSoft: authColors.tableBackgroundSoft,
  card: authColors.tableCard,
  gold: authColors.goldHighlight,
  text: authColors.textPrimary,
  muted: authColors.textMuted,
  soft: authColors.textFaint,
  border: 'rgba(242, 201, 76, 0.28)',
  shadow: authColors.shadow,
};

const suitTheme = {
  eichel: {
    background: 'rgba(143, 94, 44, 0.22)',
    border: 'rgba(242, 201, 76, 0.26)',
    glow: 'rgba(242, 201, 76, 0.22)',
    icon: Nut,
    label: 'Eichel',
    tone: authColors.suitEichel,
  },
  gras: {
    background: 'rgba(66, 113, 82, 0.24)',
    border: 'rgba(111, 169, 114, 0.24)',
    glow: 'rgba(111, 169, 114, 0.18)',
    icon: Leaf,
    label: 'Gras',
    tone: authColors.suitGras,
  },
  herz: {
    background: 'rgba(151, 60, 55, 0.22)',
    border: 'rgba(224, 99, 92, 0.24)',
    glow: 'rgba(224, 99, 92, 0.2)',
    icon: Heart,
    label: 'Herz',
    tone: authColors.suitHerz,
  },
  schelle: {
    background: 'rgba(242, 201, 76, 0.2)',
    border: 'rgba(242, 201, 76, 0.28)',
    glow: 'rgba(242, 201, 76, 0.24)',
    icon: Bell,
    label: 'Schelle',
    tone: authColors.suitSchellen,
  },
} satisfies Record<
  SchafkopfSuit,
  {
    background: string;
    border: string;
    glow: string;
    icon: ComponentType<LucideProps>;
    label: string;
    tone: string;
  }
>;

type SchafkopfSuit = 'eichel' | 'gras' | 'herz' | 'schelle';
const suits: SchafkopfSuit[] = ['eichel', 'gras', 'herz', 'schelle'];
/** Stable per table, so each card keeps its symbol across restarts. */
function suitFor(tableId: string): SchafkopfSuit {
  let hash = 0;
  for (const char of tableId) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return suits[Math.abs(hash) % suits.length];
}
const openPaymentsLabel = (count: number) =>
  `${count} ${count === 1 ? 'Zahlung' : 'Zahlungen'} offen`;

type TablePreview = {
  id: string;
  name: string;
  /** Second line: games and players, or games and date once settled. */
  detail: string;
  status: TableStatus;
  statusLabel?: string;
  /** The signed-in player's (or guest's) own result in cents, if known. */
  balance?: number;
  suit: SchafkopfSuit;
  isCurrent?: boolean;
  hasOpenPayments?: boolean;
  /** Own tables are deleted, shared tables of others only left. */
  deletable?: boolean;
  isFavorite?: boolean;
  sortOrder?: number;
  /** Opens the Watten counting screen instead of the Schafkopf table. */
  watten?: boolean;
};

type GameLobbyNavigationProp = NativeStackNavigationProp<AppStackParamList>;
type TableRenderParams =
  | RenderItemParams<TablePreview>
  | ListRenderItemInfo<TablePreview>;

function getTableOrder(table: TablePreview, orderedIds: string[]) {
  const orderIndex = orderedIds.indexOf(table.id);

  if (orderIndex >= 0) {
    return orderIndex;
  }

  return table.sortOrder ?? Number.MAX_SAFE_INTEGER;
}

function createUniqueTables(tables: TablePreview[]) {
  const seenTableIds = new Set<string>();
  const uniqueTables: TablePreview[] = [];

  tables.forEach((table) => {
    const tableId = table.id.trim();

    if (!tableId || seenTableIds.has(tableId)) {
      return;
    }

    seenTableIds.add(tableId);
    uniqueTables.push({ ...table, id: tableId });
  });

  return uniqueTables;
}

const dayLabel = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'short',
});

function gamesLabel(games: number) {
  return `${games} ${games === 1 ? 'Spiel' : 'Spiele'}`;
}

/**
 * Second line of a Watten table: the running Partie's score while one runs,
 * else the number of booked Partien.
 */
function wattenDetail(table: GameTable, rounds: GameRound[], names: string) {
  const current = table.watten?.current;
  if (table.isActive && current) {
    const [a, b] = wattenScore(current);
    return `Watten · Partie ${current.number} · ${a} : ${b}`;
  }
  const count = rounds.length;
  return `Watten · ${count} ${count === 1 ? 'Partie' : 'Partien'} · ${names}`;
}

/** The seat of the signed-in account, or the guest's own seat. */
function ownBalance(
  players: Player[],
  balances: PlayerBalance[],
  userId: string | undefined,
) {
  const own = players.filter((player) =>
    userId ? player.userId === userId : player.guestSelf,
  );
  if (own.length !== 1) return undefined;
  const amount = balances.find(
    (balance) => balance.playerId === own[0].id,
  )?.amount;
  return amount === undefined ? undefined : Math.round(amount * 100);
}

const GROUPS = [
  { title: 'Laufend', label: 'Laufende Tische' },
  { title: 'Offen', label: 'Tische mit offenen Zahlungen' },
  { title: 'Fertig', label: 'Fertige Tische' },
] as const;

function groupOf(table: TablePreview) {
  return table.status === 'running' ? 0 : table.status === 'open' ? 1 : 2;
}

export function GameLobbyScreen() {
  // Tapping the active Tische tab scrolls whichever list is shown back up.
  const listRef = useRef<FlatList<TablePreview>>(null);
  const groupedRef = useRef<ComponentRef<typeof NestableScrollContainer>>(null);
  useScrollToTop(listRef);
  // The draggable container is typed as gesture-handler's ScrollView class,
  // but at run time it is a plain scroll view with scrollTo.
  useScrollToTop(groupedRef as Parameters<typeof useScrollToTop>[0]);
  const navigation = useNavigation<GameLobbyNavigationProp>();
  const userId = useAuthStore((state) => state.user?.id);
  const shared = useSharedTableStatus();
  const remoteTables = useMemo(
    () => (shared.tablesUserId === userId ? shared.tables : []),
    [shared.tablesUserId, shared.tables, userId],
  );
  const currentTable = useGameStore((state) => state.currentTable);
  const players = useGameStore((state) => state.players);
  const rounds = useGameStore((state) => state.rounds);
  const balances = useGameStore((state) => state.balances);
  const settlements = useGameStore((state) => state.settlements);
  const archivedGameDays = useGameStore((state) => state.archivedGameDays);
  const activeGame = useGameStore((state) => state.activeGame);
  const tableOrderIds = useGameStore((state) => state.tableOrderIds);
  const setPersistedTableOrderIds = useGameStore(
    (state) => state.setTableOrderIds,
  );
  const [renameTable, setRenameTable] = useState<TablePreview | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [isRenameFocused, setIsRenameFocused] = useState(false);
  const [leaveTableCandidate, setLeaveTableCandidate] =
    useState<TablePreview | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState('');
  const visibility = useTableVisibilityStore();
  const {
    hydrate: hydrateVisibility,
    hideTable,
    renameTable: saveTableName,
    togglePinned,
  } = visibility;
  const scope = userId ? `user:${userId}` : 'guest';
  const removedTableIds = visibility.hiddenByScope[scope];
  const tableNames = visibility.namesByScope[scope];
  const pinnedTableIds = visibility.pinnedByScope[scope];
  useEffect(() => {
    void hydrateVisibility();
  }, [hydrateVisibility]);
  const receivedInvitations = useReceivedInvitations().length;
  const [focusCount, setFocusCount] = useState(0);
  useEffect(
    () =>
      navigation.addListener?.('focus', () =>
        setFocusCount((count) => count + 1),
      ),
    [navigation],
  );
  const openPaymentsRefresh = useMemo(
    () => [focusCount, archivedGameDays],
    [focusCount, archivedGameDays],
  );
  const serverOpenPayments = useOpenPaymentCounts(userId, openPaymentsRefresh);
  const game = useGameModeStore((s) => s.game);
  const [activeReorderTableId, setActiveReorderTableId] = useState<
    string | null
  >(null);

  const baseTables = useMemo(() => {
    const playerNames = (list: Pick<Player, 'name'>[]) =>
      list.map((player) => player.name).join(', ');
    const tables: TablePreview[] = [];
    if (currentTable) {
      const games = rounds.filter((round) => !isStockBooking(round)).length;
      const openPayments = unpaidCount(settlements);
      const status = tableStatus(activeGame, openPayments);
      tables.push({
        id: currentTable.id,
        isCurrent: true,
        detail: isWattenTable(currentTable)
          ? wattenDetail(currentTable, rounds, playerNames(players))
          : `${gamesLabel(games)} · ${playerNames(players)}`,
        watten: isWattenTable(currentTable),
        status,
        statusLabel:
          status === 'running'
            ? 'Läuft'
            : status === 'open'
              ? openPaymentsLabel(openPayments)
              : undefined,
        balance: ownBalance(players, balances, userId),
        name: currentTable.name,
        hasOpenPayments: !activeGame && openPayments > 0,
        deletable:
          !currentTable.shared || currentTable.shared.ownerId === userId,
        isFavorite: currentTable.isFavorite,
        sortOrder: currentTable.sortOrder ?? 0,
        suit: suitFor(currentTable.id),
      });
    }

    const archivedTables: TablePreview[] = supportedGameDays(
      archivedGameDays,
    ).map((day) => {
      // A parked running table has only provisional balances, no payments yet.
      const openPayments = day.table.isActive
        ? 0
        : (serverOpenPayments[day.table.id] ?? unpaidCount(day.settlements));
      const games = day.rounds.filter((round) => !isStockBooking(round)).length;
      const status = tableStatus(day.table.isActive, openPayments);
      const lastDate = Date.parse(
        day.completedAt ?? day.rounds.at(-1)?.createdAt ?? '',
      );
      return {
        id: day.table.id,
        name: day.table.name,
        watten: isWattenTable(day.table),
        detail: isWattenTable(day.table)
          ? wattenDetail(day.table, day.rounds, playerNames(day.players))
          : status === 'done' && Number.isFinite(lastDate)
            ? `${gamesLabel(games)} · ${dayLabel.format(lastDate)}`
            : `${gamesLabel(games)} · ${playerNames(day.players)}`,
        status,
        statusLabel:
          status === 'running'
            ? 'Läuft'
            : status === 'open'
              ? openPaymentsLabel(openPayments)
              : undefined,
        balance: ownBalance(day.players, day.balances, userId),
        suit: suitFor(day.table.id),
        isCurrent: false,
        hasOpenPayments: openPayments > 0,
        deletable: !day.table.shared || day.table.shared.ownerId === userId,
        isFavorite: day.table.isFavorite,
        sortOrder: day.table.sortOrder,
      };
    });
    const automaticTables: TablePreview[] = remoteTables.map((remote) => {
      const openPayments = remote.active
        ? 0
        : (serverOpenPayments[remote.id] ?? 0);
      const status = tableStatus(remote.active, openPayments);
      return {
        id: remote.id,
        name: remote.name,
        detail: `${isWattenTable(remote) ? 'Watten · ' : ''}Gemeinsamer Tisch · ${playerNames(remote.players)}`,
        status,
        statusLabel:
          status === 'running'
            ? 'Läuft'
            : status === 'open'
              ? openPaymentsLabel(openPayments)
              : undefined,
        suit: suitFor(remote.id),
        isCurrent: remote.id === currentTable?.id,
        hasOpenPayments: openPayments > 0,
        deletable: !!userId && remote.ownerId === userId,
        watten: isWattenTable(remote),
      };
    });
    // Prefer the archived snapshot for a completed table, without duplicating it.
    return createUniqueTables(
      activeGame
        ? [...tables, ...automaticTables, ...archivedTables]
        : [...automaticTables, ...archivedTables, ...tables],
    );
  }, [
    activeGame,
    archivedGameDays,
    balances,
    currentTable,
    players,
    remoteTables,
    rounds,
    serverOpenPayments,
    settlements,
    userId,
  ]);

  const availableTableIds = useMemo(
    () => baseTables.map((table) => table.id),
    [baseTables],
  );
  const safeTableOrderIds = useMemo(
    () => sanitizeTableOrderIds(tableOrderIds, availableTableIds),
    [availableTableIds, tableOrderIds],
  );

  useEffect(() => {
    if (
      !Array.isArray(tableOrderIds) ||
      !areTableOrderIdsEqual(tableOrderIds, safeTableOrderIds)
    ) {
      setPersistedTableOrderIds(safeTableOrderIds);
    }
  }, [safeTableOrderIds, setPersistedTableOrderIds, tableOrderIds]);

  const runningIds = useMemo(
    () =>
      runningTableIds(
        { activeGame, archivedGameDays, currentTable },
        remoteTables,
      ),
    [activeGame, archivedGameDays, currentTable, remoteTables],
  );

  const visibleTables = useMemo(() => {
    const sorted = baseTables
      // Only the game chosen on the start screen.
      .filter((table) => !!table.watten === (game === 'watten'))
      .map((table) => ({
        ...table,
        isFavorite:
          (pinnedTableIds ?? []).includes(table.id) || table.isFavorite,
        name: tableNames?.[table.id] ?? table.name,
        sortOrder: getTableOrder(table, safeTableOrderIds),
      }))
      .filter(
        (table) =>
          (table.isCurrent && activeGame) ||
          runningIds.has(table.id) ||
          table.hasOpenPayments ||
          !removedTableIds?.includes(table.id),
      )
      .sort(
        (first, second) =>
          groupOf(first) - groupOf(second) ||
          Number(!!second.isFavorite) - Number(!!first.isFavorite) ||
          first.sortOrder - second.sortOrder,
      );
    return sorted;
  }, [
    activeGame,
    baseTables,
    game,
    pinnedTableIds,
    removedTableIds,
    runningIds,
    safeTableOrderIds,
    tableNames,
  ]);

  // Without a table the screen leads with one action: create the first one.
  const isEmpty = visibility.hydrated && visibleTables.length === 0;

  // Only one group is shown at a time; at first the first one with tables.
  const [pickedGroup, setPickedGroup] = useState<number | null>(null);
  const groupCounts = useMemo(
    () =>
      GROUPS.map(
        (_, group) =>
          visibleTables.filter((table) => groupOf(table) === group).length,
      ),
    [visibleTables],
  );
  const shownGroup =
    pickedGroup ??
    Math.max(
      0,
      groupCounts.findIndex((count) => count > 0),
    );
  const shownTables = useMemo(
    () => visibleTables.filter((table) => groupOf(table) === shownGroup),
    [shownGroup, visibleTables],
  );
  const firstId = shownTables[0]?.id;
  const lastId = shownTables.at(-1)?.id;

  const visibleTableIds = useMemo(
    () => visibleTables.map((table) => table.id),
    [visibleTables],
  );

  const openCreateTable = useCallback(() => {
    if (game === 'watten')
      navigation.navigate('CreateTable', { mode: 'watten' });
    else navigation.navigate('CreateTable');
  }, [game, navigation]);

  const { openingId, openShared } = useOpenSharedTable(navigation);
  const openTable = useCallback(
    (table: TablePreview) => {
      // Another table is still loading; switching now would get in its way.
      if (openingId) return;
      const game = table.watten ? 'WattenGame' : 'ActiveGame';
      if (useGameStore.getState().resumeTable(table.id)) {
        navigation.navigate(game);
        return;
      }
      const remote = remoteTables.find(
        (candidate) => candidate.id === table.id,
      );
      if (remote && !isSharedTableOnDevice(table.id, remote.active)) {
        void openShared(table.id);
        return;
      }
      // The copy on this device opens at once and catches up meanwhile.
      if (remote) void refreshOpenedTable();
      if (table.id === currentTable?.id && activeGame) {
        navigation.navigate(game);
      } else if (
        archivedGameDays.some((day) => day.table.id === table.id) ||
        table.id === currentTable?.id
      ) {
        navigation.navigate('Settlement', { tableId: table.id });
      } else {
        appAlert(
          'Tisch nicht verfügbar',
          'Dieser Tisch ist auf diesem Gerät nicht mehr gespeichert.',
        );
      }
    },
    [
      activeGame,
      archivedGameDays,
      currentTable?.id,
      navigation,
      openShared,
      openingId,
      remoteTables,
    ],
  );

  const copyTable = useCallback(
    (table: TablePreview) => {
      const isLocal =
        table.id === currentTable?.id ||
        archivedGameDays.some((day) => day.table.id === table.id);
      if (!isLocal) {
        appAlert(
          'Vorlage nicht möglich',
          'Gemeinsame Tische können keine Vorlage sein.',
        );
        return;
      }
      const game = table.watten ? 'watten' : 'schafkopf';
      if (
        !canStartAnotherTable(
          { activeGame, archivedGameDays, currentTable, settlements },
          remoteTables,
          game,
        )
      ) {
        appAlert('Zu viele Tische', runningTableLimitMessage(game));
        return;
      }
      navigation.navigate('CreateTable', { templateTableId: table.id });
    },
    [
      activeGame,
      archivedGameDays,
      currentTable,
      navigation,
      remoteTables,
      settlements,
    ],
  );

  const leaveTable = useCallback(
    (table: TablePreview) => {
      // Own tables are deleted after a question, running or not.
      if (table.deletable) {
        setLeaveError('');
        setLeaveTableCandidate(table);
        return;
      }
      const remote = remoteTables.find(
        (candidate) => candidate.id === table.id,
      );
      const shared = !!userId && !!remote?.ownerId && remote.ownerId !== userId;
      const running =
        (activeGame && table.id === currentTable?.id) ||
        archivedGameDays.some(
          (day) => day.table.id === table.id && isParkedRunningTable(day),
        );
      if (!shared && (running || table.hasOpenPayments)) {
        appAlert(
          'Verlassen nicht möglich',
          running
            ? 'Schließe zuerst den Spielabend ab.'
            : 'Es sind noch Zahlungen offen.',
        );
        return;
      }
      setLeaveError('');
      setLeaveTableCandidate(table);
    },
    [activeGame, archivedGameDays, currentTable?.id, remoteTables, userId],
  );

  const toggleFavoriteTable = useCallback(
    (table: TablePreview) => {
      void togglePinned(scope, table.id).catch((error: Error) =>
        appAlert('Nicht gespeichert', error.message),
      );
    },
    [scope, togglePinned],
  );

  const reorderTables = useCallback(
    (nextTables: TablePreview[]) => {
      // Tables keep their group; pinned ones stay on top within it.
      const ordered = GROUPS.flatMap((_, group) => {
        const inGroup = nextTables.filter((table) => groupOf(table) === group);
        return [
          ...inGroup.filter((table) => table.isFavorite),
          ...inGroup.filter((table) => !table.isFavorite),
        ].map((table) => table.id);
      });
      const nextTableOrderIds = sanitizeTableOrderIds(ordered, visibleTableIds);
      // The other game's tables are not shown here; keep their order.
      const shown = new Set(visibleTableIds);

      setPersistedTableOrderIds([
        ...nextTableOrderIds,
        ...safeTableOrderIds.filter((id) => !shown.has(id)),
      ]);
    },
    [safeTableOrderIds, setPersistedTableOrderIds, visibleTableIds],
  );

  const handleDragBegin = useCallback((table: TablePreview | undefined) => {
    if (table) {
      setActiveReorderTableId(table.id);
    }

    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync();
    }
  }, []);

  const handleDragEnd = useCallback(
    (group: number, data: TablePreview[]) => {
      reorderTables([
        ...data,
        ...visibleTables.filter((table) => groupOf(table) !== group),
      ]);
      setActiveReorderTableId(null);
    },
    [reorderTables, visibleTables],
  );

  const closeLeaveTable = useCallback(() => {
    if (!leaving) setLeaveTableCandidate(null);
  }, [leaving]);

  const leaveRemote = remoteTables.find(
    (remote) => remote.id === leaveTableCandidate?.id,
  );
  const canLeaveShared =
    !!userId && !!leaveRemote?.ownerId && leaveRemote.ownerId !== userId;
  const confirmLeaveTable = useCallback(async () => {
    if (!leaveTableCandidate || leaving) return;
    const tableId = leaveTableCandidate.id;
    if (leaveTableCandidate.deletable) {
      setLeaving(true);
      setLeaveError('');
      try {
        await deleteTable(tableId, leaveRemote);
        setLeaveTableCandidate(null);
      } catch (reason) {
        setLeaveError(
          reason instanceof Error
            ? reason.message
            : 'Der Tisch konnte nicht gelöscht werden.',
        );
      } finally {
        setLeaving(false);
      }
      return;
    }
    if (canLeaveShared && userId) {
      setLeaving(true);
      setLeaveError('');
      try {
        await exitSharedTable(tableId, userId);
        setLeaveTableCandidate(null);
        navigation.navigate('PersonalSettlements');
      } catch {
        setLeaveError('Der Tisch konnte nicht verlassen werden.');
      } finally {
        setLeaving(false);
      }
      return;
    }
    setLeaveTableCandidate(null);
    if (
      (tableId === currentTable?.id && activeGame) ||
      leaveTableCandidate.hasOpenPayments
    )
      return;
    void hideTable(scope, tableId).catch((error: Error) =>
      appAlert('Tisch nicht entfernt', error.message),
    );
  }, [
    activeGame,
    canLeaveShared,
    currentTable?.id,
    leaveRemote,
    leaveTableCandidate,
    leaving,
    hideTable,
    navigation,
    scope,
    userId,
  ]);

  const openRenameTable = useCallback((table: TablePreview) => {
    setRenameTable(table);
    setRenameValue(table.name);
  }, []);

  const closeRenameTable = useCallback(() => {
    setRenameTable(null);
    setRenameValue('');
    setIsRenameFocused(false);
  }, []);

  const saveRenameTable = useCallback(() => {
    if (!renameTable) {
      return;
    }

    const nextName = renameValue.trim();

    if (!nextName) {
      return;
    }

    const original = baseTables.find((table) => table.id === renameTable.id);
    // Typing the table's own name again removes the personal label.
    void saveTableName(
      scope,
      renameTable.id,
      nextName === original?.name ? '' : nextName,
    ).catch((error: Error) => appAlert('Nicht gespeichert', error.message));
    closeRenameTable();
  }, [
    baseTables,
    closeRenameTable,
    renameTable,
    renameValue,
    saveTableName,
    scope,
  ]);

  const renderTableItem = useCallback(
    (params: TableRenderParams) => (
      <View>
        <TableCard
          table={params.item}
          first={params.item.id === firstId}
          last={params.item.id === lastId}
          canReorder={'drag' in params}
          isDraggingAny={activeReorderTableId !== null}
          isOpening={params.item.id === openingId}
          isReordering={'isActive' in params ? params.isActive : false}
          onCopy={copyTable}
          onDrag={'drag' in params ? params.drag : undefined}
          onLeave={leaveTable}
          onPress={openTable}
          onToggleFavorite={toggleFavoriteTable}
          onRename={openRenameTable}
        />
      </View>
    ),
    [
      activeReorderTableId,
      copyTable,
      firstId,
      lastId,
      leaveTable,
      openRenameTable,
      openTable,
      openingId,
      toggleFavoriteTable,
    ],
  );

  const listHeader = (
    <>
      <PageHeader
        title="Tische"
        action={
          userId ? (
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  receivedInvitations
                    ? `Einladungen, ${receivedInvitations} neu`
                    : 'Einladungen'
                }
                onPress={() => navigation.navigate('TableInvitations')}
                style={({ pressed }) => [
                  styles.roundButton,
                  pressed && styles.pressed,
                ]}
              >
                <AppIcon icon={Mail} size="md" color={screenColors.gold} />
                {receivedInvitations ? (
                  <View style={styles.roundBadge}>
                    <AppText style={styles.shortcutBadgeText}>
                      {receivedInvitations}
                    </AppText>
                  </View>
                ) : null}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Frühere Abrechnungen"
                onPress={() => navigation.navigate('PersonalSettlements')}
                style={({ pressed }) => [
                  styles.roundButton,
                  pressed && styles.pressed,
                ]}
              >
                <AppIcon
                  icon={ReceiptText}
                  size="md"
                  color={screenColors.gold}
                />
              </Pressable>
            </View>
          ) : undefined
        }
      />
      <SharedTableConflictNotice />
      {!isEmpty ? (
        <View accessibilityRole="tablist" style={styles.tabs}>
          {GROUPS.map((group, index) => (
            <Pressable
              key={group.title}
              accessibilityRole="tab"
              accessibilityState={{ selected: shownGroup === index }}
              accessibilityLabel={`${group.label}: ${groupCounts[index]}`}
              onPress={() => setPickedGroup(index)}
              style={[styles.tab, shownGroup === index && styles.tabSelected]}
            >
              <AppText
                numberOfLines={1}
                style={[
                  styles.tabText,
                  shownGroup === index && styles.tabTextSelected,
                ]}
              >
                {`${group.title} ${groupCounts[index]}`}
              </AppText>
            </Pressable>
          ))}
        </View>
      ) : null}
    </>
  );

  return (
    <AuthBackground
      backgroundPattern={<SchafkopfBackdrop />}
      withEdgeBorder={false}
    >
      {!visibility.hydrated ? (
        <View style={styles.loading} accessibilityLiveRegion="polite">
          <CardShuffleLoader accessibilityLabel="Tische werden geladen" />
          <AppText style={styles.loadingText}>Tische werden geladen …</AppText>
        </View>
      ) : Platform.OS === 'web' || shownTables.length < 2 ? (
        <FlatList
          ref={listRef}
          contentContainerStyle={styles.content}
          data={shownTables}
          keyExtractor={(table) => table.id}
          keyboardShouldPersistTaps="handled"
          renderItem={renderTableItem}
          showsVerticalScrollIndicator={false}
          style={styles.scroller}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={
            !isEmpty ? (
              <AppText style={styles.groupEmpty}>Keine Tische</AppText>
            ) : (
              <View style={styles.empty}>
                <EmptyGameState
                  icon={Spade}
                  title="Noch kein Tisch"
                  message="Erstelle deinen ersten Tisch. Tische, zu denen du eingeladen wirst, erscheinen hier automatisch."
                  action={
                    <GoldButton
                      title="Neuer Tisch"
                      accessibilityLabel="Neuen Tisch erstellen"
                      icon={
                        <AppIcon
                          icon={Plus}
                          size="sm"
                          weight="strong"
                          color={authColors.onGold}
                        />
                      }
                      onPress={openCreateTable}
                    />
                  }
                />
                {userId ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        receivedInvitations
                          ? `Einladungen, ${receivedInvitations} neu`
                          : 'Einladungen'
                      }
                      onPress={() => navigation.navigate('TableInvitations')}
                      style={({ pressed }) => [
                        styles.emptyHint,
                        pressed && styles.tablePressed,
                      ]}
                    >
                      <AppIcon
                        icon={Mail}
                        size="md"
                        color={screenColors.gold}
                      />
                      <View style={styles.emptyHintCopy}>
                        <AppText style={styles.shortcutTitle} numberOfLines={1}>
                          Einladungen
                        </AppText>
                        <AppText style={styles.emptyHintText}>
                          Jemand hat dich an seinen Tisch eingeladen?
                        </AppText>
                      </View>
                      {receivedInvitations ? (
                        <View style={styles.shortcutBadge}>
                          <AppText style={styles.shortcutBadgeText}>
                            {receivedInvitations}
                          </AppText>
                        </View>
                      ) : null}
                      <AppIcon
                        icon={ChevronRight}
                        size="md"
                        color={authColors.textMutedGreen}
                      />
                    </Pressable>
                    {/* Past settlements can outlive every visible table. */}
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel="Frühere Abrechnungen"
                      hitSlop={8}
                      onPress={() => navigation.navigate('PersonalSettlements')}
                      style={({ pressed }) => [
                        styles.emptyLink,
                        pressed && styles.pressed,
                      ]}
                    >
                      <AppText style={styles.emptyLinkText}>
                        Frühere Abrechnungen
                      </AppText>
                    </Pressable>
                  </>
                ) : null}
              </View>
            )
          }
        />
      ) : (
        <NestableScrollContainer
          ref={groupedRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={styles.scroller}
        >
          {listHeader}
          <View style={styles.tableBox}>
            <NestableDraggableFlatList
              activationDistance={16}
              animationConfig={{ damping: 22, mass: 0.72, stiffness: 185 }}
              autoscrollSpeed={110}
              autoscrollThreshold={120}
              data={shownTables}
              dragItemOverflow
              extraData={activeReorderTableId}
              keyExtractor={(table) => table.id}
              keyboardShouldPersistTaps="handled"
              renderItem={renderTableItem}
              onDragBegin={(index) => handleDragBegin(shownTables[index])}
              onDragEnd={({ data }) => handleDragEnd(shownGroup, data)}
              onRelease={() => setActiveReorderTableId(null)}
            />
          </View>
        </NestableScrollContainer>
      )}

      {visibility.hydrated && !isEmpty ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Neuen Tisch erstellen"
          onPress={openCreateTable}
          style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
        >
          <AppIcon
            icon={Plus}
            size="xl"
            weight="strong"
            color={authColors.onGold}
          />
        </Pressable>
      ) : null}

      <RenameTableSheet
        isFocused={isRenameFocused}
        tableName={renameTable?.name ?? ''}
        value={renameValue}
        visible={renameTable !== null}
        onCancel={closeRenameTable}
        onChangeText={setRenameValue}
        onFocusChange={setIsRenameFocused}
        onSave={saveRenameTable}
      />
      <LeaveTableSheet
        tableName={leaveTableCandidate?.name ?? ''}
        deleting={!!leaveTableCandidate?.deletable}
        shared={canLeaveShared || !!leaveRemote}
        busy={leaving}
        error={leaveError}
        isActive={Boolean(
          (activeGame && leaveTableCandidate?.id === currentTable?.id) ||
          leaveTableCandidate?.hasOpenPayments,
        )}
        visible={leaveTableCandidate !== null}
        onCancel={closeLeaveTable}
        onConfirm={confirmLeaveTable}
      />
    </AuthBackground>
  );
}

type TableCardProps = {
  canReorder?: boolean;
  /** First and last row of the box get its rounded corners. */
  first?: boolean;
  last?: boolean;
  isDraggingAny: boolean;
  /** Being loaded from the server right now. */
  isOpening: boolean;
  isReordering: boolean;
  table: TablePreview;
  onCopy: (table: TablePreview) => void;
  onDrag?: () => void;
  onLeave: (table: TablePreview) => void;
  onPress: (table: TablePreview) => void;
  onRename: (table: TablePreview) => void;
  onToggleFavorite: (table: TablePreview) => void;
};

const TableCard = memo(function TableCard({
  canReorder = true,
  first = true,
  last = true,
  isDraggingAny,
  isOpening,
  isReordering,
  table,
  onCopy,
  onDrag,
  onLeave,
  onPress,
  onRename,
  onToggleFavorite,
}: TableCardProps) {
  const suit = suitTheme[table.suit];
  const SuitIcon = suit.icon;

  return (
    <Animated.View
      exiting={FadeOutLeft.duration(260)}
      style={isReordering && styles.draggingCardWrap}
    >
      <View>
        <ReanimatedSwipeable
          enabled={Platform.OS !== 'web' && !isDraggingAny}
          friction={1.7}
          leftThreshold={42}
          overshootLeft={false}
          overshootRight={false}
          rightThreshold={52}
          renderLeftActions={(_, __, swipeableMethods) => (
            <Pressable
              accessibilityLabel={`${table.name} favorisieren`}
              accessibilityRole="button"
              onPress={() => {
                swipeableMethods.close();
                onToggleFavorite(table);
              }}
              style={({ pressed }) => [
                styles.favoriteAction,
                pressed && styles.swipePressed,
              ]}
            >
              <AppIcon
                icon={Pin}
                size="lg"
                weight="strong"
                color={authColors.onGold}
                fill={table.isFavorite ? authColors.onGold : 'transparent'}
              />
              <AppText style={styles.favoriteActionText}>
                {table.isFavorite ? 'Gepinnt' : 'Pinnen'}
              </AppText>
            </Pressable>
          )}
          renderRightActions={(_, __, swipeableMethods) => (
            <View style={styles.swipeActions}>
              <Pressable
                accessibilityLabel={`${table.name} als Vorlage nutzen`}
                accessibilityRole="button"
                onPress={() => {
                  swipeableMethods.close();
                  onCopy(table);
                }}
                style={({ pressed }) => [
                  styles.swipeAction,
                  styles.copyAction,
                  pressed && styles.swipePressed,
                ]}
              >
                <AppIcon
                  icon={Copy}
                  size="md"
                  weight="strong"
                  color={screenColors.text}
                />
                <AppText style={styles.swipeText}>Als Vorlage</AppText>
              </Pressable>
              <Pressable
                accessibilityLabel={`${table.name} umbenennen`}
                accessibilityRole="button"
                onPress={() => {
                  swipeableMethods.close();
                  onRename(table);
                }}
                style={({ pressed }) => [
                  styles.swipeAction,
                  styles.renameAction,
                  pressed && styles.swipePressed,
                ]}
              >
                <AppIcon
                  icon={Pencil}
                  size="md"
                  weight="strong"
                  color={screenColors.text}
                />
                <AppText style={styles.swipeText}>Umbenennen</AppText>
              </Pressable>
              <Pressable
                accessibilityLabel={`${table.name} ${table.deletable ? 'löschen' : 'verlassen'}`}
                accessibilityRole="button"
                onPress={() => {
                  swipeableMethods.close();
                  onLeave(table);
                }}
                style={({ pressed }) => [
                  styles.swipeAction,
                  styles.leaveAction,
                  pressed && styles.swipePressed,
                ]}
              >
                <AppIcon
                  icon={table.deletable ? Trash2 : LogOut}
                  size="md"
                  weight="strong"
                  color={screenColors.text}
                />
                <AppText style={styles.swipeText}>
                  {table.deletable ? 'Löschen' : 'Verlassen'}
                </AppText>
              </Pressable>
            </View>
          )}
          containerStyle={[
            styles.swipeContainer,
            first && styles.rowFirst,
            last && styles.rowLast,
          ]}
        >
          <View
            style={[
              styles.tableCard,
              !first && styles.tableRowLine,
              first && styles.rowFirst,
              last && styles.rowLast,
              table.isCurrent && styles.tableCardCurrent,
              table.isFavorite && styles.tableCardFavorite,
              isReordering && styles.tableCardDragging,
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${table.name} öffnen`}
              accessibilityState={{ busy: isOpening }}
              disabled={isDraggingAny && !isReordering}
              onPress={() => onPress(table)}
              style={({ pressed }) => [
                styles.tableTapTarget,
                pressed &&
                  (!isDraggingAny || isReordering) &&
                  styles.tablePressed,
              ]}
            >
              <View
                style={[
                  styles.tableSymbol,
                  {
                    backgroundColor: suit.background,
                    borderColor: suit.border,
                  },
                ]}
              >
                <AppIcon
                  icon={SuitIcon}
                  size="md"
                  weight="strong"
                  color={suit.tone}
                />
              </View>
              <View style={styles.tableBody}>
                <View style={styles.tableTitleRow}>
                  <AppText style={styles.tableName} numberOfLines={1}>
                    {table.name}
                  </AppText>
                  {table.isFavorite ? (
                    <AppIcon
                      icon={Pin}
                      size="xs"
                      weight="strong"
                      color={screenColors.gold}
                      accessibilityLabel="Angepinnt"
                    />
                  ) : null}
                </View>
                <Text numberOfLines={1} style={styles.tablePlayers}>
                  {table.detail}
                </Text>
                {table.status === 'open' && table.statusLabel ? (
                  <View
                    style={[
                      styles.statusBadge,
                      table.status === 'open' && styles.statusBadgeOpen,
                    ]}
                  >
                    <AppText
                      style={[
                        styles.statusText,
                        table.status === 'open' && styles.statusTextOpen,
                      ]}
                    >
                      {table.statusLabel}
                    </AppText>
                  </View>
                ) : null}
              </View>
              {isOpening ? (
                <ActivityIndicator color={screenColors.gold} size="small" />
              ) : table.balance !== undefined ? (
                <View style={styles.balance}>
                  <AppText
                    style={[
                      styles.balanceValue,
                      table.balance > 0 && styles.balancePositive,
                      table.balance < 0 && styles.balanceNegative,
                    ]}
                  >
                    {`${table.balance > 0 ? '+' : ''}${formatOverviewMoney(table.balance)}`}
                  </AppText>
                  <AppText style={styles.balanceLabel}>deine Bilanz</AppText>
                </View>
              ) : null}
            </Pressable>
            {canReorder ? (
              <Pressable
                accessibilityLabel={`${table.name} verschieben`}
                accessibilityRole="button"
                disabled={(isDraggingAny && !isReordering) || !onDrag}
                hitSlop={8}
                delayLongPress={180}
                onLongPress={onDrag}
                style={({ pressed }) => [
                  styles.dragHandle,
                  pressed && styles.dragHandlePressed,
                ]}
              >
                <AppIcon
                  icon={GripVertical}
                  size="md"
                  weight="strong"
                  color={screenColors.gold}
                />
              </Pressable>
            ) : null}
          </View>
        </ReanimatedSwipeable>
      </View>
    </Animated.View>
  );
});

type RenameTableSheetProps = {
  isFocused: boolean;
  tableName: string;
  value: string;
  visible: boolean;
  onCancel: () => void;
  onChangeText: (value: string) => void;
  onFocusChange: (focused: boolean) => void;
  onSave: () => void;
};

function RenameTableSheet({
  isFocused,
  tableName,
  value,
  visible,
  onCancel,
  onChangeText,
  onFocusChange,
  onSave,
}: RenameTableSheetProps) {
  const canSave = value.trim().length > 0;

  return (
    <Modal
      animationType="fade"
      onRequestClose={onCancel}
      transparent
      visible={visible}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalRoot}
      >
        <Animated.View style={styles.modalBackdrop}>
          <Pressable
            accessibilityRole="button"
            onPress={onCancel}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>

        <Animated.View style={styles.dialogCard}>
          <AppText style={styles.sheetTitle}>Umbenennen</AppText>
          <AppText style={styles.sheetSubtitle}>
            Gib {tableName || 'diesem Tisch'} einen neuen Namen.
          </AppText>

          <TextInput
            autoCapitalize="words"
            autoCorrect={false}
            keyboardAppearance="dark"
            onBlur={() => onFocusChange(false)}
            onChangeText={onChangeText}
            onFocus={() => onFocusChange(true)}
            placeholder="Tischname"
            placeholderTextColor="rgba(245, 245, 245, 0.34)"
            returnKeyType="done"
            selectionColor={screenColors.gold}
            style={[styles.renameInput, isFocused && styles.renameInputFocus]}
            value={value}
            onSubmitEditing={canSave ? onSave : undefined}
          />

          <View style={styles.sheetActions}>
            <Pressable
              accessibilityRole="button"
              onPress={onCancel}
              style={({ pressed }) => [
                styles.sheetButton,
                styles.cancelButton,
                pressed && styles.sheetButtonPressed,
              ]}
            >
              <AppText style={styles.cancelButtonText}>Abbrechen</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!canSave}
              onPress={onSave}
              style={({ pressed }) => [
                styles.sheetButton,
                styles.saveButton,
                !canSave && styles.saveButtonDisabled,
                pressed && canSave && styles.sheetButtonPressed,
              ]}
            >
              <AppText style={styles.saveButtonText}>Speichern</AppText>
            </Pressable>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

type LeaveTableSheetProps = {
  tableName: string;
  /** Deleting an own table instead of leaving one. */
  deleting: boolean;
  shared: boolean;
  busy: boolean;
  error: string;
  isActive: boolean;
  visible: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

function LeaveTableSheet({
  tableName,
  deleting,
  shared,
  busy,
  error,
  isActive,
  visible,
  onCancel,
  onConfirm,
}: LeaveTableSheetProps) {
  return (
    <Modal
      animationType="fade"
      onRequestClose={onCancel}
      transparent
      visible={visible}
    >
      <View style={styles.modalRoot}>
        <Animated.View style={styles.modalBackdrop}>
          <Pressable
            accessibilityRole="button"
            onPress={onCancel}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>

        <Animated.View style={styles.dialogCard}>
          <View style={styles.leaveIcon}>
            <AppIcon
              icon={deleting ? Trash2 : LogOut}
              size="lg"
              weight="strong"
              color={authColors.errorText}
            />
          </View>
          <AppText style={styles.sheetTitle}>
            {deleting ? 'Tisch löschen?' : 'Tisch verlassen?'}
          </AppText>
          <AppText style={styles.sheetSubtitle}>
            {deleting
              ? `„${tableName || 'Dieser Tisch'}“ wird mit allen Spielen gelöscht, auch aus der Statistik.`
              : `Möchtest du ${tableName || 'diesen Tisch'} wirklich verlassen?`}
          </AppText>
          <AppText style={styles.leaveHint}>
            {deleting
              ? shared
                ? 'Für alle am Tisch. Das lässt sich nicht rückgängig machen.'
                : 'Das lässt sich nicht rückgängig machen.'
              : shared
                ? 'Deine Zahlungen findest du danach unter „Frühere Abrechnungen“.'
                : isActive
                  ? 'Er bleibt sichtbar, bis der Spielabend abgeschlossen und alles bezahlt ist.'
                  : 'Er wird aus deiner Übersicht entfernt.'}
          </AppText>
          {error ? <AppText accessibilityRole="alert">{error}</AppText> : null}

          <View style={styles.sheetActions}>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={onCancel}
              style={({ pressed }) => [
                styles.sheetButton,
                styles.cancelButton,
                pressed && styles.sheetButtonPressed,
              ]}
            >
              <AppText style={styles.cancelButtonText}>Abbrechen</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={onConfirm}
              style={({ pressed }) => [
                styles.sheetButton,
                styles.leaveConfirmButton,
                pressed && styles.sheetButtonPressed,
              ]}
            >
              <AppText style={styles.leaveConfirmText}>
                {deleting
                  ? busy
                    ? 'Wird gelöscht …'
                    : 'Löschen'
                  : busy
                    ? 'Wird verlassen …'
                    : 'Verlassen'}
              </AppText>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: {
    // The last row stays clear of the plus and the tab bar.
    paddingBottom: 216,
    paddingHorizontal: authSpacing.xl,
  },
  scroller: {
    flex: 1,
  },
  headerActions: { flexDirection: 'row', gap: authSpacing.sm },
  roundButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(26, 45, 36, 0.72)',
    borderColor: screenColors.border,
    borderRadius: authRadius.pill,
    borderWidth: 1,
    height: authControlSizes.touch,
    justifyContent: 'center',
    width: authControlSizes.touch,
  },
  pressed: {
    opacity: 0.76,
    transform: [{ scale: 0.97 }],
  },
  headerSymbols: {
    height: 0,
    position: 'relative',
  },
  headerSuit: {
    color: 'rgba(242, 201, 76, 0.055)',
    fontSize: 96,
    fontWeight: '800',
    position: 'absolute',
  },
  headerSuitLeft: {
    left: 92,
    top: -72,
    transform: [{ rotate: '-13deg' }],
  },
  headerSuitRight: {
    right: 8,
    top: -88,
    transform: [{ rotate: '12deg' }],
  },
  roundBadge: {
    backgroundColor: screenColors.gold,
    borderRadius: authRadius.pill,
    minWidth: 18,
    paddingHorizontal: 4,
    position: 'absolute',
    right: -4,
    top: -4,
  },
  tabs: {
    backgroundColor: authColors.surfaceElevated,
    borderColor: authColors.borderSoft,
    borderRadius: authRadius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    marginBottom: authSpacing.md,
    marginTop: authSpacing.lg,
    padding: 4,
  },
  tab: {
    alignItems: 'center',
    borderRadius: authRadius.pill,
    flex: 1,
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: authSpacing.sm,
  },
  tabSelected: { backgroundColor: authColors.gold },
  tabText: {
    color: authColors.textSecondary,
    fontSize: authTypography.label,
    fontWeight: '700',
  },
  tabTextSelected: { color: authColors.onGold },
  groupEmpty: {
    color: authColors.textSecondary,
    fontSize: authTypography.label,
    marginTop: authSpacing.lg,
    textAlign: 'center',
  },
  tableBox: { marginTop: 0 },
  shortcutBadge: {
    backgroundColor: screenColors.gold,
    borderRadius: authRadius.pill,
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  shortcutBadgeText: {
    color: '#17150B',
    fontSize: authTypography.caption,
    fontWeight: '800',
    textAlign: 'center',
  },
  empty: {
    gap: authSpacing.md,
    marginTop: authSpacing.lg,
  },
  emptyHint: {
    alignItems: 'center',
    backgroundColor: authColors.tableCard,
    borderColor: 'rgba(245,245,245,0.09)',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: authSpacing.md,
    minHeight: authControlSizes.touch + 12,
    paddingHorizontal: authSpacing.md,
    paddingVertical: authSpacing.sm,
  },
  emptyHintCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  emptyHintText: {
    color: authColors.textSecondary,
    fontSize: authTypography.caption,
  },
  emptyLink: {
    alignSelf: 'center',
    paddingVertical: authSpacing.sm,
  },
  emptyLinkText: {
    color: authColors.textSecondary,
    fontSize: authTypography.caption,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  shortcutTitle: {
    color: screenColors.text,
    flex: 1,
    fontSize: authTypography.control,
    fontWeight: '700',
  },
  loading: {
    alignItems: 'center',
    flex: 1,
    gap: authSpacing.md,
    justifyContent: 'center',
  },
  loadingText: { color: screenColors.muted, fontSize: authTypography.label },
  draggingCardWrap: {
    elevation: 18,
    shadowColor: screenColors.gold,
    shadowOffset: { height: 22, width: 0 },
    shadowOpacity: 0.36,
    shadowRadius: 30,
    transform: [{ scale: 1.02 }],
    zIndex: 50,
  },
  swipeContainer: { overflow: 'hidden' },
  rowFirst: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTopWidth: 1,
  },
  rowLast: {
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    borderBottomWidth: 1,
  },
  tableRowLine: {
    borderTopColor: 'rgba(245,245,245,0.07)',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  swipeActions: {
    alignItems: 'stretch',
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'flex-end',
    paddingLeft: 4,
    width: 216,
  },
  swipeAction: {
    alignItems: 'center',
    borderRadius: 14,
    gap: 7,
    justifyContent: 'center',
    width: 68,
    alignSelf: 'stretch',
  },
  favoriteAction: {
    alignItems: 'center',
    backgroundColor: authColors.gold,
    borderRadius: 14,
    gap: 7,
    justifyContent: 'center',
    marginRight: 4,
    width: 68,
    alignSelf: 'stretch',
  },
  favoriteActionText: {
    color: authColors.onGold,
    fontSize: authTypography.micro,
    fontWeight: '600',
  },
  copyAction: { backgroundColor: '#27473E' },
  renameAction: { backgroundColor: '#4D482F' },
  leaveAction: { backgroundColor: authColors.dangerSurface },
  swipePressed: {
    opacity: 0.82,
    transform: [{ scale: 0.97 }],
  },
  swipeText: {
    color: screenColors.text,
    fontSize: authTypography.micro,
    fontWeight: '600',
    textAlign: 'center',
  },
  tableCard: {
    alignItems: 'center',
    backgroundColor: authColors.tableCard,
    borderColor: 'rgba(245,245,245,0.09)',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    flexDirection: 'row',
    gap: 8,
    minHeight: 64,
    paddingVertical: authSpacing.sm,
    paddingLeft: 14,
    paddingRight: authSpacing.sm,
  },
  tableTapTarget: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: authSpacing.md,
    minWidth: 0,
  },
  tablePressed: {
    opacity: 0.88,
    transform: [{ scale: 0.982 }],
  },
  tableCardDragging: {
    borderColor: 'rgba(242, 201, 76, 0.52)',
    elevation: 18,
    shadowColor: screenColors.gold,
    shadowOffset: { height: 20, width: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 30,
  },
  tableCardCurrent: {
    backgroundColor: authColors.tableCard,
    borderColor: 'rgba(231,198,92,0.27)',
  },
  tableCardFavorite: {
    borderColor: 'rgba(242, 201, 76, 0.28)',
    shadowColor: screenColors.gold,
    shadowOpacity: 0.18,
  },
  tableSymbol: {
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  tableBody: {
    alignItems: 'flex-start',
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  statusBadge: {
    backgroundColor: 'rgba(111, 169, 114, 0.18)',
    borderRadius: authRadius.pill,
    marginTop: 2,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  statusBadgeOpen: { backgroundColor: 'rgba(242, 201, 76, 0.16)' },
  statusText: {
    color: authColors.accentGreen,
    fontSize: authTypography.tiny,
    fontWeight: '800',
  },
  statusTextOpen: { color: screenColors.gold },
  balance: { alignItems: 'flex-end', gap: 2 },
  balanceValue: {
    color: screenColors.text,
    fontSize: authTypography.label,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
  },
  balancePositive: { color: authColors.accentGreen },
  balanceNegative: { color: authColors.errorText },
  balanceLabel: { color: screenColors.soft, fontSize: authTypography.tiny },
  dragHandle: {
    alignItems: 'center',
    backgroundColor: 'rgba(242, 201, 76, 0.1)',
    borderColor: 'rgba(242, 201, 76, 0.2)',
    borderRadius: 15,
    borderWidth: 1,
    height: 42,
    justifyContent: 'center',
    width: 34,
  },
  dragHandlePressed: {
    backgroundColor: 'rgba(242, 201, 76, 0.18)',
    transform: [{ scale: 0.96 }],
  },
  tableTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: authSpacing.xs,
  },
  tableName: {
    color: screenColors.text,
    flexShrink: 1,
    fontSize: authTypography.body,
    fontWeight: '700',
    lineHeight: 21,
  },
  tablePlayers: {
    alignSelf: 'stretch',
    color: screenColors.muted,
    fontSize: authTypography.control,
    fontWeight: '400',
    lineHeight: 17,
  },
  fab: {
    alignItems: 'center',
    backgroundColor: screenColors.gold,
    borderRadius: 27,
    bottom: 132,
    height: 54,
    justifyContent: 'center',
    position: 'absolute',
    right: 24,
    width: 54,
  },
  fabPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.96 }],
  },
  modalRoot: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: authSpacing.xl,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
  },
  dialogCard: {
    backgroundColor: authColors.tableCard,
    borderColor: 'rgba(242, 201, 76, 0.18)',
    borderRadius: 32,
    borderWidth: 1,
    gap: authSpacing.md,
    maxWidth: 390,
    padding: authSpacing.xl,
    shadowColor: screenColors.shadow,
    shadowOffset: { height: 20, width: 0 },
    shadowOpacity: 0.38,
    shadowRadius: 30,
    width: '100%',
  },
  sheetTitle: {
    color: screenColors.text,
    fontSize: authTypography.metric,
    fontWeight: '900',
  },
  sheetSubtitle: {
    color: screenColors.muted,
    fontSize: authTypography.caption,
    lineHeight: 20,
  },
  leaveIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(105, 43, 44, 0.34)',
    borderColor: 'rgba(223, 160, 160, 0.2)',
    borderRadius: 24,
    borderWidth: 1,
    height: 52,
    justifyContent: 'center',
    width: 52,
  },
  leaveHint: {
    color: screenColors.soft,
    fontSize: authTypography.control,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: -authSpacing.xs,
  },
  renameInput: {
    backgroundColor: authColors.tableBackgroundMid,
    borderColor: 'rgba(245, 245, 245, 0.1)',
    borderRadius: 22,
    borderWidth: 1,
    color: screenColors.text,
    fontSize: authTypography.button,
    fontWeight: '700',
    minHeight: 58,
    paddingHorizontal: authSpacing.lg,
  },
  renameInputFocus: {
    borderColor: screenColors.gold,
    shadowColor: screenColors.gold,
    shadowOffset: { height: 0, width: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: authSpacing.md,
    marginTop: authSpacing.sm,
  },
  sheetButton: {
    alignItems: 'center',
    borderRadius: authRadius.pill,
    flex: 1,
    justifyContent: 'center',
    minHeight: 54,
  },
  cancelButton: {
    backgroundColor: authColors.borderSoft,
    borderColor: 'rgba(245, 245, 245, 0.1)',
    borderWidth: 1,
  },
  saveButton: {
    backgroundColor: screenColors.gold,
    shadowColor: screenColors.gold,
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
  },
  saveButtonDisabled: {
    opacity: 0.42,
  },
  leaveConfirmButton: {
    backgroundColor: authColors.dangerSurface,
    shadowColor: authColors.dangerSurface,
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
  },
  sheetButtonPressed: {
    opacity: 0.84,
    transform: [{ scale: 0.98 }],
  },
  cancelButtonText: {
    color: screenColors.muted,
    fontSize: authTypography.body,
    fontWeight: '900',
  },
  saveButtonText: {
    color: authColors.onGold,
    fontSize: authTypography.body,
    fontWeight: '900',
  },
  leaveConfirmText: {
    color: screenColors.text,
    fontSize: authTypography.body,
    fontWeight: '900',
  },
});
