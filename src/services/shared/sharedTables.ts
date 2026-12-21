import * as Crypto from 'expo-crypto';
import { create } from 'zustand';

import { supabase } from '../../lib/supabase';
import { reliableStorage } from '../../storage/reliableStorage';
import { validGameSnapshot } from '../../storage/validateGameState';
import { useAuthStore } from '../../store/authStore';
import {
  planRoundAddition,
  planWattenChange,
  useGameStore,
  type WattenChange,
} from '../../store/gameStore';
import type {
  ArchivedGameDay,
  CreateRoundPayload,
  GameRound,
  GameTable,
  Player,
  PlayerBalance,
  Settlement,
} from '../../types/game';
import { isPlayedRound } from '../../utils/accounting';
import {
  archiveFinishedGameDay,
  saveTableBeforeSwitch,
} from '../../utils/gameDayArchive';
import {
  isSupportedTable,
  UNSUPPORTED_TABLE_MESSAGE,
} from '../../utils/tableMode';
import { fingerprint, syncGameState } from '../sync/syncGameState';
import { mergeSharedRounds, rebaseInFlightRounds } from './mergeSharedRounds';

export type SharedSnapshot = {
  currentTable: GameTable;
  players: Player[];
  rounds: GameRound[];
  balances: PlayerBalance[];
  settlements: Settlement[];
  activeGame: boolean;
};
export type SharedTableRemote = {
  role?: 'read' | 'write';
  members?: { userId: string; role: 'read' | 'write' }[];
  id: string;
  payload: SharedSnapshot;
  code?: string;
  ownerId?: string;
  version: number;
  updatedAt: string;
};
type Remote = SharedTableRemote;
export type SharedTableSummary = Pick<
  Remote,
  'id' | 'ownerId' | 'role' | 'version'
> & {
  name: string;
  active: boolean;
  players: Pick<Player, 'name' | 'isPaused'>[];
  /** Set for Watten; Schafkopf tables have no mode. */
  mode?: string;
};
type Conflict = { userId: string; tableId: string; remote: Remote };
export const useSharedTableStatus = create<{
  tables: SharedTableSummary[];
  tablesUserId: string | null;
  busy: boolean;
  error: string | null;
  conflict: Conflict | null;
}>(() => ({
  tables: [],
  tablesUserId: null,
  busy: false,
  error: null,
  conflict: null,
}));

function localTable(id: string) {
  const state = useGameStore.getState();
  return state.currentTable?.id === id
    ? state.currentTable
    : state.archivedGameDays.find((day) => day.table.id === id)?.table;
}
export function sharedSnapshot(tableId?: string): SharedSnapshot | null {
  const state = useGameStore.getState();
  const archive =
    tableId && state.currentTable?.id !== tableId
      ? state.archivedGameDays.find((day) => day.table.id === tableId)
      : undefined;
  const currentTable = archive ? archive.table : state.currentTable;
  if (!currentTable || (tableId && currentTable.id !== tableId)) return null;
  const { shared: _binding, ...table } = currentTable;
  return {
    currentTable: table,
    players: archive?.players ?? state.players,
    rounds: archive?.rounds ?? state.rounds,
    balances: archive?.balances ?? state.balances,
    settlements: archive?.settlements ?? state.settlements,
    activeGame: archive ? false : state.activeGame,
  };
}
function isPresent(id: string, actor: string) {
  return (
    useAuthStore.getState().user?.id === actor &&
    localTable(id)?.shared?.userId === actor
  );
}
function userId() {
  const id = useAuthStore.getState().user?.id;
  if (!id) throw new Error('Bitte zuerst anmelden.');
  return id;
}
function assertSnapshot(snapshot: unknown): asserts snapshot is SharedSnapshot {
  // A table of a newer mode must never be opened, joined or written here.
  const table = (snapshot as { currentTable?: unknown } | null)?.currentTable;
  if (
    table &&
    typeof table === 'object' &&
    !isSupportedTable(table as { mode?: unknown })
  )
    throw Object.assign(new Error(UNSUPPORTED_TABLE_MESSAGE), {
      code: 'UNSUPPORTED_MODE',
    });
  if (
    !validGameSnapshot(snapshot) ||
    !(snapshot as SharedSnapshot)?.currentTable
  )
    throw new Error(
      'Der Tischstand ist ungültig. Lokale Daten bleiben erhalten.',
    );
}
/**
 * Whether the last answer from the server came through. Watten uses it to
 * lock counting at a shared table while offline (concept 4.1).
 */
export const useSharedConnection = create<{ offline: boolean }>(() => ({
  offline: false,
}));
export const SHARED_TABLE_OFFLINE =
  'Keine Internetverbindung. Gemeinsame Tische brauchen Internet zum Speichern. Deine Eingaben bleiben auf dem Gerät erhalten – bitte erneut versuchen, sobald du wieder online bist.';

async function command(
  action: string,
  params: Record<string, unknown> = {},
): Promise<Remote> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  let response;
  try {
    response = await supabase
      .rpc('sk_live_command', { p_action: action, ...params })
      .abortSignal(controller.signal);
  } finally {
    clearTimeout(timeout);
  }
  const { data, error } = response;
  // Without a server code the request never got an answer (offline, timeout):
  // say so in plain words instead of passing on the platform's fetch error.
  if (error && (!error.code || error.code === '20')) {
    useSharedConnection.setState({ offline: true });
    throw Object.assign(new Error(SHARED_TABLE_OFFLINE), { code: 'NETWORK' });
  }
  if (useSharedConnection.getState().offline)
    useSharedConnection.setState({ offline: false });
  if (error)
    throw Object.assign(new Error(error.message), { code: error.code });
  assertSnapshot(data?.payload);
  if (
    data.id !== data.payload.currentTable.id ||
    !Number.isSafeInteger(data.version) ||
    data.version < 1
  )
    throw new Error('Verbindungsfehler. Bitte erneut versuchen.');
  return data as Remote;
}
function isCurrent(id: string, actor: string) {
  return (
    useAuthStore.getState().user?.id === actor &&
    useGameStore.getState().currentTable?.id === id
  );
}
function binding(remote: Remote, actor: string) {
  return {
    role: remote.role ?? 'read',
    members: remote.members ?? [],
    userId: actor,
    code: remote.code,
    ownerId: remote.ownerId,
    version: remote.version,
    baseline: fingerprint(remote.payload),
    updatedAt: remote.updatedAt,
  };
}
function setBinding(remote: Remote, actor: string) {
  useGameStore.setState((state) => ({
    currentTable:
      state.currentTable?.id === remote.id
        ? { ...state.currentTable, shared: binding(remote, actor) }
        : state.currentTable,
    archivedGameDays: state.archivedGameDays.map((day) =>
      day.table.id === remote.id
        ? { ...day, table: { ...day.table, shared: binding(remote, actor) } }
        : day,
    ),
  }));
}
function apply(remote: Remote, actor: string, joining = false) {
  const state = useGameStore.getState();
  // A late answer must not bring back a table deleted in the meantime.
  if (state.deletedTableIds.includes(remote.id)) return;
  const snapshot = {
    ...remote.payload,
    currentTable: {
      ...remote.payload.currentTable,
      shared: binding(remote, actor),
    },
  };
  let archived = state.archivedGameDays.map((day) =>
    day.table.id === remote.id
      ? {
          ...day,
          table: snapshot.currentTable,
          players: remote.payload.players,
          rounds: remote.payload.rounds,
          balances: remote.payload.balances,
          settlements: remote.payload.settlements,
        }
      : day,
  );
  if (!snapshot.activeGame)
    archived = archiveFinishedGameDay(archived, snapshot);
  useGameStore.setState({
    ...(joining || state.currentTable?.id === remote.id ? snapshot : {}),
    archivedGameDays: archived,
  });
}
export async function publishSharedTable(expected?: {
  actor: string;
  tableId: string;
}) {
  if (running) await running;
  // The personal backup pauses once the table is shared, so changes made
  // before (such as creating this table) are sent now. Otherwise they would
  // stay marked as unsent while the table is open.
  const state = useGameStore.getState();
  if (state.isOffline && !state.currentTable?.shared)
    await syncGameState().catch(() => undefined);
  if (expected) {
    if (!isCurrent(expected.tableId, expected.actor))
      throw new Error('Konto oder Tisch wurde geändert. Bitte neu öffnen.');
    const meta = useGameStore.getState().currentTable?.shared;
    if (meta?.ownerId === expected.actor && meta.userId === expected.actor)
      return meta.code;
  }
  return publishSharedTableInternal();
}
async function publishSharedTableInternal() {
  const actor = userId();
  const local = sharedSnapshot();
  if (!local) throw new Error('Bitte zuerst einen Tisch erstellen.');
  if (useGameStore.getState().currentTable?.shared)
    throw new Error('Dieser Tisch ist bereits freigegeben.');
  assertSnapshot(local);
  let remote: Remote;
  try {
    remote = await command('create', {
      p_table_id: local.currentTable.id,
      p_payload: local,
      p_version: 0,
    });
  } catch (error) {
    // A timed-out create may already have committed. Recover only an identical snapshot.
    const existing = await command('read', {
      p_table_id: local.currentTable.id,
    }).catch(() => null);
    if (!existing || fingerprint(existing.payload) !== fingerprint(local))
      throw error;
    remote = existing;
  }
  if (!isCurrent(remote.id, actor)) return;
  // Keep edits made while the first upload was in progress; the next sync sends them.
  useGameStore.setState((state) => ({
    currentTable: { ...state.currentTable!, shared: binding(remote, actor) },
  }));
  useSharedTableStatus.setState({ error: null, conflict: null });
  return remote.code;
}
/** The last listing without one table, so a sync always re-reads that one. */
function knownTablesExcept(tableId: string) {
  return useSharedTableStatus
    .getState()
    .tables.filter((table) => table.id !== tableId);
}
/**
 * Whether this account's copy on the device can be shown right away. A table
 * that is finished here but running on the server was reopened: load it.
 */
export function isSharedTableOnDevice(tableId: string, remoteActive: boolean) {
  const actor = useAuthStore.getState().user?.id;
  if (!actor || localTable(tableId)?.shared?.userId !== actor) return false;
  const state = useGameStore.getState();
  return (
    !remoteActive || (state.currentTable?.id === tableId && state.activeGame)
  );
}
/** Catches up after a table was opened from its copy on the device. */
export async function refreshOpenedTable() {
  try {
    await syncSharedTable(await refreshSharedTables());
  } catch {
    // The regular sync retries and reports a lasting problem.
  }
}
export async function openSharedTable(tableId: string) {
  // Unchanged tables are skipped: opening one must not wait for all others.
  await syncSharedTable(knownTablesExcept(tableId));
  const actor = userId();
  const state = useGameStore.getState();
  if (
    state.currentTable?.id === tableId &&
    state.currentTable.shared?.userId === actor
  )
    return;
  // A table parked on this device keeps its unsent changes; resume it, then sync.
  const parked = state.archivedGameDays.find(
    (day) => day.table.id === tableId && day.table.isActive,
  );
  if (parked?.table.shared?.userId === actor) {
    if (!useGameStore.getState().resumeTable(tableId))
      throw new Error('Der Tisch wurde geändert. Bitte neu öffnen.');
    await syncSharedTable(knownTablesExcept(tableId));
    return;
  }
  // A restored cloud backup can hold this very table from before it was shared.
  // That unbound copy may only be replaced once the shared state is known to contain it.
  const staleCopy =
    state.currentTable?.id === tableId &&
    state.currentTable.shared?.userId !== actor;
  const before = fingerprint(sharedSnapshot());
  const remote = await command('read', { p_table_id: tableId });
  if (
    staleCopy &&
    state.activeGame &&
    !state.rounds.every((round) =>
      remote.payload.rounds.some((shared) => shared.id === round.id),
    )
  )
    throw new Error(
      'Auf diesem Gerät gibt es Runden dieses Tisches, die im gemeinsamen Tisch fehlen. Lokale Daten bleiben erhalten.',
    );
  if (
    useAuthStore.getState().user?.id !== actor ||
    fingerprint(sharedSnapshot()) !== before
  )
    throw new Error('Konto oder Tisch hat sich geändert. Bitte erneut öffnen.');
  const backupKey = `shared-before-open:${actor}:${Date.now()}`;
  await reliableStorage.setItem(backupKey, JSON.stringify(sharedSnapshot()));
  if (!(await reliableStorage.confirmWrite(backupKey)))
    throw new Error('Lokale Sicherung fehlgeschlagen.');
  if (
    useAuthStore.getState().user?.id !== actor ||
    fingerprint(sharedSnapshot()) !== before
  )
    throw new Error('Der Tisch wurde geändert. Bitte neu öffnen.');
  // Another running table is parked with its pending changes, never dropped:
  // it stays under "Tische", and parked shared tables keep syncing from there.
  if (!staleCopy)
    useGameStore.setState((latest) => ({
      archivedGameDays: saveTableBeforeSwitch(latest.archivedGameDays, latest),
    }));
  apply(remote, actor, true);
  useSharedTableStatus.setState({ error: null, conflict: null });
}

export async function setSharedTableRole(
  targetUserId: string,
  role: 'read' | 'write',
) {
  await syncSharedTable();
  const actor = userId();
  const table = useGameStore.getState().currentTable;
  if (
    !table?.shared ||
    table.shared.userId !== actor ||
    table.shared.ownerId !== actor
  )
    throw new Error('Nur der Ersteller kann Zugriffsrechte ändern.');
  if (fingerprint(sharedSnapshot()) !== table.shared.baseline)
    throw new Error(
      'Bitte zuerst die ausstehenden Tischänderungen synchronisieren.',
    );
  const remote = await command('set_role', {
    p_table_id: table.id,
    p_version: table.shared.version,
    p_payload: { userId: targetUserId, role },
  });
  if (isCurrent(table.id, actor)) setBinding(remote, actor);
}
let refreshing: Promise<SharedTableSummary[] | undefined> | null = null;
export function refreshSharedTables() {
  if (refreshing) return refreshing;
  refreshing = discoverSharedTables().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function exitSharedTable(tableId: string, userId: string) {
  const { error } = await supabase.rpc('sk_exit_table', {
    p_id: Crypto.randomUUID(),
    p_table_id: tableId,
    p_user_id: userId,
  });
  if (error) throw new Error(error.message);
  await refreshSharedTables();
}

/** Deletes a shared table for everyone at it; only its creator may. */
export async function deleteSharedTable(tableId: string) {
  const { error } = await supabase.rpc('sk_delete_table', {
    p_table_id: tableId,
  });
  if (error && (!error.code || error.code === '20')) {
    useSharedConnection.setState({ offline: true });
    throw new Error(SHARED_TABLE_OFFLINE);
  }
  if (error)
    throw new Error(
      error.code === '42501'
        ? TABLE_DELETE_ONLY_CREATOR
        : 'Der Tisch konnte nicht gelöscht werden.',
    );
}
export const TABLE_DELETE_ONLY_CREATOR =
  'Nur wer den Tisch erstellt hat, kann ihn löschen.';

export async function saveSharedTableCorrection(
  day: ArchivedGameDay,
  expectedEvent: string | null,
) {
  const actor = userId();
  const { shared, ...table } = day.table;
  if (shared?.ownerId !== actor || shared.userId !== actor)
    throw new Error('Nur der Ersteller kann den Abschluss korrigieren.');
  const payload: SharedSnapshot = {
    currentTable: table,
    players: day.players,
    rounds: day.rounds,
    balances: day.balances,
    settlements: day.settlements,
    activeGame: false,
  };
  assertSnapshot(payload);
  const { data, error } = await supabase.rpc('sk_correct_closed_table', {
    p_table_id: table.id,
    p_version: shared.version,
    p_event_id: expectedEvent,
    p_payload: payload,
  });
  if (error) throw new Error(error.message);
  assertSnapshot(data?.payload);
  if (data.id !== table.id || data.payload.currentTable.id !== table.id)
    throw new Error('Verbindungsfehler. Bitte erneut versuchen.');
  if (isPresent(table.id, actor)) apply(data, actor);
}
async function hideForeignSharedCache(actor: string) {
  const state = useGameStore.getState();
  const foreignCurrent =
    state.currentTable?.shared && state.currentTable.shared.userId !== actor;
  const foreignArchives = state.archivedGameDays.filter(
    (day) => day.table.shared && day.table.shared.userId !== actor,
  );
  if (!foreignCurrent && !foreignArchives.length) return;
  const key = `shared-account-cache:${state.currentTable?.shared?.userId ?? 'previous'}:${Date.now()}`;
  await reliableStorage.setItem(
    key,
    JSON.stringify({
      current: foreignCurrent ? state : null,
      archived: foreignArchives,
    }),
  );
  if (!(await reliableStorage.confirmWrite(key)))
    throw new Error('Lokale Kontosicherung fehlgeschlagen.');
  if (
    useAuthStore.getState().user?.id !== actor ||
    useGameStore.getState().currentTable !== state.currentTable ||
    useGameStore.getState().archivedGameDays !== state.archivedGameDays
  )
    return;
  useGameStore.setState((latest) => ({
    ...(foreignCurrent
      ? {
          currentTable: null,
          players: [],
          rounds: [],
          balances: [],
          settlements: [],
          activeGame: false,
        }
      : {}),
    archivedGameDays: latest.archivedGameDays.filter(
      (day) =>
        !foreignArchives.some((foreign) => foreign.table.id === day.table.id),
    ),
  }));
}
async function discoverSharedTables() {
  const actor = useAuthStore.getState().user?.id;
  if (!actor) return;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    await hideForeignSharedCache(actor);
    if (useAuthStore.getState().user?.id !== actor) return;
    const observedState = useGameStore.getState();
    const observedBinding = observedState.currentTable?.shared;
    const { data, error } = await supabase
      .from('sk_live_tables')
      .select(
        'id,version,owner_id,name:payload->currentTable->>name,mode:payload->currentTable->>mode,active:payload->activeGame,table_active:payload->currentTable->isActive,players:payload->players,sk_live_members(role)',
      )
      .order('updated_at', { ascending: false })
      .abortSignal(controller.signal);
    if (error) throw error;
    if (useAuthStore.getState().user?.id !== actor) return;
    // Tables of a newer mode stay on the server untouched and are not listed.
    const rows = (data ?? []).filter((row) =>
      isSupportedTable({ mode: row.mode ?? undefined }),
    );
    const tables: SharedTableSummary[] = rows.map((row) => {
      if (typeof row.name !== 'string' || !Array.isArray(row.players))
        throw new Error('Tisch konnte nicht geladen werden.');
      return {
        id: row.id,
        version: row.version,
        ownerId: row.owner_id,
        name: row.name,
        ...(typeof row.mode === 'string' ? { mode: row.mode } : {}),
        active: row.active === true && row.table_active === true,
        players: row.players.map((player) => {
          if (
            !player ||
            typeof player !== 'object' ||
            Array.isArray(player) ||
            !('name' in player) ||
            typeof player.name !== 'string'
          )
            throw new Error('Tisch konnte nicht geladen werden.');
          return {
            name: player.name,
            isPaused: 'isPaused' in player && player.isPaused === true,
          };
        }),
        role: row.sk_live_members?.[0]?.role === 'write' ? 'write' : 'read',
      };
    });
    useSharedTableStatus.setState({ tables, tablesUserId: actor });
    const refreshRole = (value: GameTable | null) => {
      const remote = tables.find((candidate) => candidate.id === value?.id);
      if (
        !value?.shared ||
        value.shared.userId !== actor ||
        !remote ||
        (value.shared.role === remote.role &&
          value.shared.ownerId === remote.ownerId)
      )
        return value;
      return {
        ...value,
        shared: { ...value.shared, role: remote.role, ownerId: remote.ownerId },
      };
    };
    // Permission notifications must take effect even while a content conflict is open.
    useGameStore.setState((state) => ({
      currentTable: refreshRole(state.currentTable),
      archivedGameDays: state.archivedGameDays.map((day) => ({
        ...day,
        table: refreshRole(day.table)!,
      })),
    }));
    const state = useGameStore.getState();
    const table = state.currentTable;
    const missing =
      table?.shared &&
      table.shared === observedBinding &&
      (table.shared.userId !== actor ||
        !tables.some((candidate) => candidate.id === table.id));
    const hiddenArchives = state.archivedGameDays.filter(
      (day) =>
        day.table.shared &&
        observedState.archivedGameDays.some(
          (observed) =>
            observed.table.id === day.table.id &&
            observed.table.shared === day.table.shared,
        ) &&
        (day.table.shared.userId !== actor ||
          !tables.some((candidate) => candidate.id === day.table.id)),
    );
    if (missing || hiddenArchives.length) {
      const key = `shared-removed-access:${table?.shared?.userId ?? actor}:${Date.now()}`;
      await reliableStorage.setItem(
        key,
        JSON.stringify({
          current: missing ? state : null,
          archived: hiddenArchives,
        }),
      );
      if (!(await reliableStorage.confirmWrite(key)))
        throw new Error('Lokale Sicherung fehlgeschlagen.');
      if (
        useAuthStore.getState().user?.id !== actor ||
        (missing && useGameStore.getState().currentTable !== table) ||
        useGameStore.getState().archivedGameDays !== state.archivedGameDays
      )
        return;
      useGameStore.setState((latest) => ({
        ...(missing
          ? {
              currentTable: null,
              players: [],
              rounds: [],
              balances: [],
              settlements: [],
              activeGame: false,
            }
          : {}),
        archivedGameDays: latest.archivedGameDays.filter(
          (day) =>
            !hiddenArchives.some((hidden) => hidden.table.id === day.table.id),
        ),
      }));
    }
    return tables;
  } catch (reason) {
    if (useAuthStore.getState().user?.id === actor)
      useSharedTableStatus.setState({
        error:
          reason instanceof Error
            ? reason.message
            : 'Gemeinsame Tische konnten nicht geladen werden.',
      });
  } finally {
    clearTimeout(timeout);
  }
}
let running: Promise<void> | null = null;

export type ParallelRoundReview = {
  remote: SharedTableRemote;
  rounds: { round: GameRound; actorName: string }[];
};
export type SharedRoundResult =
  | { review: ParallelRoundReview }
  | { roundId: string; eventId?: string };

/** Serialize with background sync. The versioned save is the final check:
 * a concurrent writer forces a fresh read and a new review, never a blind merge. */
export function saveSharedRound(
  tableId: string,
  payload: CreateRoundPayload,
  roundId: string,
  knownRoundIds: string[],
  opening: { table: GameTable; players: Player[] },
): Promise<SharedRoundResult> {
  const previous = running;
  const actorAtRequest = useAuthStore.getState().user?.id;
  let mayHaveCommitted = false;
  const task = (async (): Promise<SharedRoundResult> => {
    if (previous) await previous;
    const actor = actorAtRequest;
    const assertContext = () => {
      if (!actor || !isCurrent(tableId, actor) || !isPresent(tableId, actor))
        throw new Error(
          'Konto oder Tisch hat sich geändert. Deine Eingabe bleibt erhalten.',
        );
    };
    if (!actor) throw new Error('Bitte zuerst anmelden.');
    assertContext();
    await synchronize(tableId);
    assertContext();
    if (useSharedTableStatus.getState().conflict?.tableId === tableId)
      throw new Error(
        'Bitte zuerst den Tischkonflikt klären. Deine Eingabe bleibt erhalten.',
      );
    const local = sharedSnapshot(tableId)!;
    if (fingerprint(local) !== localTable(tableId)?.shared?.baseline)
      throw new Error(
        'Ausstehende Tischänderungen konnten nicht übertragen werden. Deine Eingabe bleibt erhalten.',
      );
    const localKey = fingerprint(local);
    const known = new Set(knownRoundIds);
    for (let attempt = 0; attempt < 3; attempt++) {
      const remote = await command('read', { p_table_id: tableId });
      assertContext();
      const accepted = remote.payload.currentTable.roundHistory?.find(
        (event) => event.roundId === roundId && event.action === 'created',
      );
      // A timed-out response may already have committed, even if later deleted.
      if (accepted) {
        if (fingerprint(sharedSnapshot(tableId)) === localKey)
          apply(remote, actor);
        return { roundId, eventId: accepted.id };
      }
      if (remote.ownerId !== actor && remote.role !== 'write')
        throw new Error(
          'Du hast nur Leserechte. Deine Eingabe bleibt erhalten.',
        );
      const creations = new Map(
        remote.payload.currentTable.roundHistory
          ?.filter((event) => event.action === 'created')
          .map((event) => [event.roundId, event.actor]),
      );
      const additions = isPlayedRound(payload)
        ? remote.payload.rounds.flatMap((round) => {
            const author = creations.get(round.id);
            if (
              known.has(round.id) ||
              !isPlayedRound(round) ||
              round.misdealPlayerId ||
              (author?.kind === 'account' && author.id === actor)
            )
              return [];
            return [
              { round, actorName: author?.name ?? 'Ein anderer Teilnehmer' },
            ];
          })
        : [];
      if (additions.length)
        return {
          review: {
            remote,
            rounds: additions,
          },
        };
      if (
        fingerprint(opening.players) !== fingerprint(remote.payload.players) ||
        fingerprint(opening.table.settings) !==
          fingerprint(remote.payload.currentTable.settings)
      )
        throw new Error(
          'Besetzung, Sitzordnung oder Regeln haben sich geändert. Deine Eingabe bleibt erhalten; bitte den Tisch prüfen.',
        );
      const patch = planRoundAddition(
        { ...useGameStore.getState(), ...remote.payload },
        { ...payload, participationRevision: undefined },
        roundId,
      );
      if (!patch)
        throw new Error(
          'Die Eingabe passt nicht mehr zum aktuellen Tischstand. Bitte Besetzung, Leger, Tarif und Stock prüfen. Deine Eingabe bleibt erhalten.',
        );
      const candidate: SharedSnapshot = {
        ...remote.payload,
        currentTable: patch.currentTable!,
        rounds: patch.rounds!,
        balances: patch.balances!,
        settlements: patch.settlements!,
      };
      assertSnapshot(candidate);
      try {
        mayHaveCommitted = true;
        const saved = await command('save', {
          p_table_id: tableId,
          p_version: remote.version,
          p_payload: candidate,
        });
        assertContext();
        if (fingerprint(sharedSnapshot(tableId)) === localKey)
          apply(saved, actor);
        else
          useSharedTableStatus.setState({
            conflict: { userId: actor, tableId, remote: saved },
            error:
              'Das Spiel ist gemeinsam gespeichert. Weitere lokale Änderungen bleiben bis zur Klärung erhalten.',
          });
        return {
          roundId,
          eventId: saved.payload.currentTable.roundHistory?.find(
            (event) => event.roundId === roundId && event.action === 'created',
          )?.id,
        };
      } catch (error) {
        if (
          !['PT409', '40001'].includes((error as { code?: string }).code ?? '')
        )
          throw error;
        mayHaveCommitted = false;
      }
    }
    throw new Error(
      'Der Tisch wird gerade geändert. Bitte erneut speichern. Deine Eingabe bleibt erhalten.',
    );
  })().catch((error: unknown) => {
    throw Object.assign(
      error instanceof Error ? error : new Error('Speichern fehlgeschlagen.'),
      { mayHaveCommitted },
    );
  });
  const gate = task
    .then(
      () => {},
      () => {},
    )
    .finally(() => {
      if (running === gate) running = null;
    });
  running = gate;
  return task;
}

export const WATTEN_PARTIE_GONE =
  'Die Partie wurde gerade auf einem anderen Handy gewertet. Dein Spiel wurde nicht eingetragen.';
export const WATTEN_PARTIE_STARTED =
  'Auf einem anderen Handy wurde die nächste Partie schon begonnen.';

/**
 * One Watten action at a shared table, written at once with the version as
 * compare value (concept 4.1). After a version conflict the new state is read
 * and the action applied again, but only while it is still the same Partie.
 * Serialized with background sync like saveSharedRound.
 */
export function saveSharedWattenChange(
  tableId: string,
  change: WattenChange,
  expectedPartieId?: string,
): Promise<void> {
  const previous = running;
  const actor = useAuthStore.getState().user?.id;
  const task = (async () => {
    if (previous) await previous;
    const assertContext = () => {
      if (!actor || !isCurrent(tableId, actor) || !isPresent(tableId, actor))
        throw new Error('Konto oder Tisch hat sich geändert.');
    };
    if (!actor) throw new Error('Bitte zuerst anmelden.');
    assertContext();
    await synchronize(tableId);
    assertContext();
    if (useSharedTableStatus.getState().conflict?.tableId === tableId)
      throw new Error('Bitte zuerst den Tischkonflikt klären.');
    const localKey = fingerprint(sharedSnapshot(tableId));
    if (localKey !== localTable(tableId)?.shared?.baseline)
      throw new Error(
        'Ausstehende Tischänderungen konnten nicht übertragen werden. Bitte erneut versuchen.',
      );
    const take = (remote: Remote) => {
      if (fingerprint(sharedSnapshot(tableId)) === localKey)
        apply(remote, actor);
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      const remote = await command('read', { p_table_id: tableId });
      assertContext();
      if (remote.ownerId !== actor && remote.role !== 'write')
        throw new Error('Du hast nur Leserechte.');
      const watten = remote.payload.currentTable.watten;
      const open = watten?.current;
      if (change.kind === 'start' && open) {
        take(remote);
        throw new Error(WATTEN_PARTIE_STARTED);
      }
      if (
        change.kind !== 'start' &&
        expectedPartieId !== undefined &&
        open?.id !== expectedPartieId
      ) {
        take(remote);
        // Booking an already booked Partie is no failure: it is done.
        if (
          change.kind === 'book' &&
          watten?.partien.some((p) => p.id === expectedPartieId && p.roundId)
        )
          return;
        throw new Error(WATTEN_PARTIE_GONE);
      }
      const patch = planWattenChange(
        {
          currentTable: remote.payload.currentTable,
          activeGame: remote.payload.activeGame,
          players: remote.payload.players,
          rounds: remote.payload.rounds,
        },
        change,
        { shared: true },
      );
      if (!patch?.currentTable) {
        take(remote);
        throw new Error(
          'Das Spiel passt nicht mehr zum aktuellen Stand und wurde nicht eingetragen.',
        );
      }
      const candidate: SharedSnapshot = {
        ...remote.payload,
        currentTable: patch.currentTable,
        ...(patch.rounds
          ? {
              rounds: patch.rounds,
              balances: patch.balances!,
              settlements: patch.settlements!,
            }
          : {}),
      };
      assertSnapshot(candidate);
      try {
        const saved = await command('save', {
          p_table_id: tableId,
          p_version: remote.version,
          p_payload: candidate,
        });
        assertContext();
        take(saved);
        return;
      } catch (error) {
        if (
          !['PT409', '40001'].includes((error as { code?: string }).code ?? '')
        )
          throw error;
      }
    }
    throw new Error(
      'Der Tisch wird gerade auf einem anderen Handy geändert. Bitte noch einmal tippen.',
    );
  })();
  const gate = task
    .then(
      () => {},
      () => {},
    )
    .finally(() => {
      if (running === gate) running = null;
    });
  running = gate;
  return task;
}

export function syncSharedTable(
  discovered?: SharedTableSummary[],
): Promise<void> {
  if (running) return running;
  const job = (async () => {
    let state = useGameStore.getState();
    const actor = useAuthStore.getState().user?.id;
    if (
      actor &&
      state.currentTable &&
      !state.currentTable.shared &&
      state.activeGame &&
      state.players.some((player) => player.userId === actor)
    ) {
      try {
        await publishSharedTableInternal();
      } catch (error) {
        useSharedTableStatus.setState({
          error:
            error instanceof Error
              ? error.message
              : 'Tisch noch nicht übertragen.',
        });
      }
      state = useGameStore.getState();
    }
    const ids = new Set([
      state.currentTable?.id,
      ...state.archivedGameDays.map((day) => day.table.id),
    ]);
    const versions = new Map(
      discovered?.map(({ id, version }) => [id, version]),
    );
    for (const id of ids) {
      if (!id) continue;
      const binding = localTable(id)?.shared;
      if (
        binding &&
        binding.userId === actor &&
        useSharedTableStatus.getState().tablesUserId === actor &&
        versions.get(id) === binding.version &&
        fingerprint(sharedSnapshot(id)) === binding.baseline
      )
        continue;
      await synchronize(id);
    }
  })().finally(() => {
    if (running === job) running = null;
  });
  running = job;
  return job;
}
async function synchronize(tableId: string) {
  const table = localTable(tableId);
  const meta = table?.shared;
  const actor = useAuthStore.getState().user?.id;
  if (!table || !meta || !actor || actor !== meta.userId) return;
  if (useSharedTableStatus.getState().conflict?.tableId === table.id) return;
  useSharedTableStatus.setState({ busy: true });
  try {
    let remote = await command('read', { p_table_id: table.id });
    for (let attempt = 0; attempt < 3; attempt++) {
      if (!isPresent(table.id, actor)) return;
      const currentMeta = localTable(table.id)?.shared;
      if (!currentMeta || currentMeta.userId !== actor) return;
      const local = sharedSnapshot(table.id)!;
      assertSnapshot(local);
      const localKey = fingerprint(local);
      const remoteKey = fingerprint(remote.payload);
      if (remote.ownerId !== actor && remote.role !== 'write') {
        if (localKey === remoteKey || localKey === currentMeta.baseline) {
          apply(remote, actor);
          useSharedTableStatus.setState({ error: null });
        } else {
          // Keep the draft/snapshot, but revoke local writing immediately.
          useGameStore.setState((state) => ({
            currentTable:
              state.currentTable?.id === table.id
                ? {
                    ...state.currentTable,
                    shared: { ...currentMeta, role: 'read' },
                  }
                : state.currentTable,
            archivedGameDays: state.archivedGameDays.map((day) =>
              day.table.id === table.id
                ? {
                    ...day,
                    table: {
                      ...day.table,
                      shared: { ...currentMeta, role: 'read' },
                    },
                  }
                : day,
            ),
          }));
          useSharedTableStatus.setState({
            conflict: { userId: actor, tableId: table.id, remote },
            error:
              'Dein Schreibrecht wurde entzogen. Deine Eingaben bleiben auf diesem Gerät erhalten. Bitte den aktuellen Tischstand prüfen.',
          });
        }
        return;
      }
      if (localKey === remoteKey || localKey === currentMeta.baseline) {
        apply(remote, actor);
        break;
      }
      let candidate = local;
      if (remote.version !== currentMeta.version) {
        let merged: SharedSnapshot | null = null;
        try {
          merged = mergeSharedRounds(
            JSON.parse(currentMeta.baseline),
            local,
            remote.payload,
          );
        } catch {
          /* Older or invalid baseline: keep both versions for review. */
        }
        if (merged) candidate = merged;
        else {
          useSharedTableStatus.setState({
            conflict: { userId: actor, tableId: table.id, remote },
            error:
              'Der Tisch oder ein Spiel wurde inzwischen auf einem anderen Handy geändert. Deine Eingaben bleiben erhalten. Lade den aktuellen Stand, prüfe die Änderung und bearbeite das Spiel erneut.',
          });
          return;
        }
      }
      try {
        const saved =
          fingerprint(candidate) === remoteKey
            ? remote
            : await command('save', {
                p_table_id: table.id,
                p_version: remote.version,
                p_payload: candidate,
              });
        if (!isPresent(table.id, actor)) return;
        const latest = sharedSnapshot(table.id)!;
        if (fingerprint(latest) === localKey) apply(saved, actor);
        else if (fingerprint(candidate) === localKey) setBinding(saved, actor);
        else {
          const rebased = rebaseInFlightRounds(local, latest, saved.payload);
          if (rebased) apply({ ...saved, payload: rebased }, actor);
          // Keep the actual accepted baseline, including unsent edits made in flight.
          setBinding(saved, actor);
          if (!rebased)
            useSharedTableStatus.setState({
              conflict: { userId: actor, tableId: table.id, remote: saved },
              error:
                'Während des Abgleichs wurde der Tisch bearbeitet. Deine Änderungen bleiben lokal erhalten. Bitte den aktuellen Stand prüfen.',
            });
        }
        break;
      } catch (error) {
        if (
          !['PT409', '40001'].includes((error as { code?: string }).code ?? '')
        )
          throw error;
        // A writer won the compare-and-swap after our read. Re-read and rebase,
        // never retry the old whole-table snapshot against a newer version.
        if (attempt === 2)
          throw new Error(
            'Der Tisch wird gerade auf einem anderen Handy geändert. Deine Eingaben bleiben erhalten. Bitte erneut synchronisieren.',
          );
        remote = await command('read', { p_table_id: table.id });
      }
    }
    if (!useSharedTableStatus.getState().conflict)
      useSharedTableStatus.setState({ error: null });
  } catch (error) {
    if (isPresent(table.id, actor))
      useSharedTableStatus.setState({
        error:
          error instanceof Error
            ? error.message
            : 'Tisch konnte nicht abgeglichen werden.',
      });
  } finally {
    useSharedTableStatus.setState({ busy: false });
  }
}
export async function loadSharedTableAfterConflict() {
  if (running) await running;
  const conflict = useSharedTableStatus.getState().conflict;
  if (!conflict || !isPresent(conflict.tableId, conflict.userId)) return;
  const before = sharedSnapshot(conflict.tableId);
  const key = `shared-conflict-backup:${conflict.userId}:${conflict.tableId}:${Date.now()}`;
  await reliableStorage.setItem(key, JSON.stringify(before));
  if (!(await reliableStorage.confirmWrite(key)))
    throw new Error(
      'Lokale Sicherung fehlgeschlagen. Änderungen bleiben erhalten.',
    );
  const remote = await command('read', { p_table_id: conflict.tableId });
  if (
    !isPresent(conflict.tableId, conflict.userId) ||
    fingerprint(sharedSnapshot(conflict.tableId)) !== fingerprint(before)
  )
    throw new Error(
      'Der lokale Stand wurde inzwischen geändert. Bitte erneut laden.',
    );
  apply(remote, conflict.userId);
  useSharedTableStatus.setState({ conflict: null, error: null });
}
