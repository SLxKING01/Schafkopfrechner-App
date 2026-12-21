import { normalizeTableSettings } from '../constants/tableSettings';
import type { Game } from '../models/Game';
import type {
  ArchivedGameDay,
  GameRound,
  GameTable,
  Player,
} from '../types/game';
import {
  calculateRoundBalances,
  getStockBalanceCents,
  hasUniquePlayerIds,
  isValidRound,
  toSafeCents,
} from '../utils/accounting';
import { outstandingBalances } from '../utils/interimPayments';
import { roundHistoryFingerprint } from '../utils/roundHistory';
import { isValidRoundMetadata } from '../utils/roundTariff';
import { replayStockRules } from '../utils/stockRules';
import { isSupportedTable, isWattenTable } from '../utils/tableMode';
import { WATTEN_PLAYER_COUNT } from '../utils/watten';
import {
  isValidWattenRound,
  isValidWattenSettings,
  isValidWattenState,
} from './validateWatten';

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
const text = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;
function players(value: unknown): value is Player[] {
  return (
    Array.isArray(value) &&
    value.every(
      (p) =>
        record(p) &&
        text(p.id) &&
        text(p.name) &&
        (p.isPaused === undefined || typeof p.isPaused === 'boolean'),
    ) &&
    hasUniquePlayerIds(value)
  );
}
function identified(value: unknown): value is Record<string, unknown>[] {
  return (
    Array.isArray(value) &&
    value.every((v) => record(v) && text(v.id)) &&
    new Set(value.map((v) => v.id)).size === value.length
  );
}
/** A table written by a newer app version in a mode this version does not know. */
function unsupportedTable(value: unknown): value is Record<string, unknown> {
  return record(value) && !isSupportedTable(value);
}
/**
 * Only the shape needed to keep, list and identify the table is checked. Its
 * content follows rules of a newer version and is passed on unchanged.
 */
function opaqueTable(value: Record<string, unknown>) {
  return (
    text(value.mode) &&
    text(value.id) &&
    text(value.name) &&
    typeof value.isActive === 'boolean'
  );
}
function opaqueDay(value: Record<string, unknown>) {
  return (
    opaqueTable(value.currentTable as Record<string, unknown>) &&
    typeof value.activeGame === 'boolean' &&
    ['players', 'rounds', 'balances', 'settlements'].every((key) =>
      Array.isArray(value[key]),
    )
  );
}
function table(value: unknown): value is GameTable {
  if (unsupportedTable(value)) return opaqueTable(value);
  return (
    record(value) &&
    text(value.id) &&
    text(value.name) &&
    typeof value.isActive === 'boolean' &&
    text(value.createdAt) &&
    settings(value.settings) &&
    validRoundHistory(value.roundHistory, value.id)
  );
}

function validRoundHistory(value: unknown, tableId: string): boolean {
  if (value === undefined) return true; // Older tables have no invented history.
  if (!identified(value)) return false;
  const latest = new Map<string, GameRound | undefined>();
  return value.every((event, index) => {
    if (
      !text(event.roundId) ||
      event.sequence !== index + 1 ||
      !text(event.occurredAt) ||
      !Number.isFinite(Date.parse(event.occurredAt)) ||
      !record(event.actor) ||
      !text(event.actor.name) ||
      !(
        event.actor.kind === 'local' ||
        (event.actor.kind === 'account' && text(event.actor.id))
      ) ||
      !players(event.players) ||
      (event.causeRoundId !== undefined && !text(event.causeRoundId)) ||
      (event.undoOfEventId !== undefined &&
        (!text(event.undoOfEventId) ||
          !value
            .slice(0, index)
            .some(
              (prior) =>
                prior.id === event.undoOfEventId &&
                prior.roundId === event.roundId,
            ))) ||
      [event.turnBefore, event.turnAfter].some(
        (turn) =>
          turn !== undefined &&
          (!record(turn) ||
            !text(turn.signature) ||
            (turn.dealerId !== undefined && !text(turn.dealerId)) ||
            !Array.isArray(turn.legerPlayerIds) ||
            !turn.legerPlayerIds.every(text) ||
            typeof turn.turboRamsch !== 'boolean'),
      ) ||
      !['created', 'updated', 'deleted', 'restored'].includes(
        String(event.action),
      ) ||
      (event.roundOrderIds !== undefined &&
        (!Array.isArray(event.roundOrderIds) ||
          !event.roundOrderIds.every(text) ||
          new Set(event.roundOrderIds).size !== event.roundOrderIds.length ||
          !event.roundOrderIds.includes(event.roundId)))
    )
      return false;
    const snapshot = (r: unknown) =>
      record(r) &&
      r.id === event.roundId &&
      r.tableId === tableId &&
      text(r.createdAt) &&
      settings(r.settingsSnapshot) &&
      isValidRound(r as unknown as GameRound, event.players as Player[]) &&
      isValidRoundMetadata(r as unknown as GameRound);
    if (
      event.action === 'created' || event.action === 'restored'
        ? event.before !== undefined || !snapshot(event.after)
        : event.action === 'deleted'
          ? !snapshot(event.before) || event.after !== undefined
          : !snapshot(event.before) || !snapshot(event.after)
    )
      return false;
    if (
      event.action === 'restored' &&
      (!latest.has(event.roundId) || latest.get(event.roundId) !== undefined)
    )
      return false;
    if (latest.has(event.roundId)) {
      const previous = latest.get(event.roundId);
      if (
        previous
          ? !event.before ||
            roundHistoryFingerprint(previous) !==
              roundHistoryFingerprint(event.before as GameRound)
          : event.before !== undefined
      )
        return false;
    }
    latest.set(event.roundId, event.after as GameRound | undefined);
    return true;
  });
}
function settings(value: unknown): boolean {
  return (
    record(value) &&
    (value.misdealPenaltyEnabled === undefined ||
      typeof value.misdealPenaltyEnabled === 'boolean') &&
    (value.stockStakeConfigured === undefined ||
      typeof value.stockStakeConfigured === 'boolean') &&
    (value.gameRules === undefined ||
      (record(value.gameRules) &&
        Object.values(value.gameRules).every(
          (rule) =>
            record(rule) &&
            record(rule.bonuses) &&
            ['laufende', 'schneider', 'schwarz', 'stoss', 'leger'].every(
              (key) =>
                typeof rule.bonuses === 'object' &&
                rule.bonuses !== null &&
                typeof (rule.bonuses as Record<string, unknown>)[key] ===
                  'boolean',
            ) &&
            Number.isInteger(rule.laufendeMin) &&
            Number.isInteger(rule.laufendeMax) &&
            (rule.laufendeMin as number) >= 1 &&
            (rule.laufendeMax as number) <= 14 &&
            (rule.laufendeMax as number) >= (rule.laufendeMin as number) &&
            typeof rule.ramschJungfrau === 'boolean' &&
            typeof rule.ramschDurchmarsch === 'boolean',
        ))) &&
    ['games', 'bonusRules'].every((key) => {
      const entries = value[key];
      return (
        record(entries) &&
        Object.values(entries).every(
          (entry) =>
            record(entry) &&
            typeof entry.enabled === 'boolean' &&
            (entry.mode === 'price' || entry.mode === 'multiplier') &&
            typeof entry.value === 'number' &&
            Number.isFinite(entry.value) &&
            entry.value >= 0,
        )
      );
    })
  );
}
/**
 * A Watten table: valid rules, four players, a valid Partie history and one
 * matching money round per booked Partie. Other tables carry no Watten data.
 */
function wattenDay(table: GameTable, roster: Player[], rounds: GameRound[]) {
  if (!isWattenTable(table))
    return (
      table.watten === undefined &&
      table.settings.watten === undefined &&
      rounds.every(
        (r) => r.gameType !== 'watten' && r.wattenResult === undefined,
      )
    );
  const state = table.watten ?? { partien: [] };
  if (
    !isValidWattenSettings(table.settings.watten) ||
    roster.length !== WATTEN_PLAYER_COUNT ||
    !isValidWattenState(
      state,
      roster.map((p) => p.id),
    )
  )
    return false;
  const roundIds = new Set(rounds.map((r) => r.id));
  return (
    rounds.every(
      (r) => r.gameType === 'watten' && isValidWattenRound(r, state),
    ) && state.partien.every((p) => !p.roundId || roundIds.has(p.roundId))
  );
}
function day(value: unknown): boolean {
  if (record(value) && unsupportedTable(value.currentTable))
    return opaqueDay(value);
  if (
    !record(value) ||
    !players(value.players) ||
    !identified(value.rounds) ||
    !Array.isArray(value.balances) ||
    !identified(value.settlements)
  )
    return false;
  if (
    typeof value.activeGame !== 'boolean' ||
    !(value.currentTable === null || table(value.currentTable))
  )
    return false;
  if (
    value.currentTable === null &&
    (value.activeGame ||
      value.rounds.length ||
      value.players.length ||
      value.settlements.length ||
      value.balances.length)
  )
    return false;
  if (value.currentTable && value.currentTable.isActive !== value.activeGame)
    return false;
  if (
    value.currentTable &&
    !wattenDay(
      value.currentTable,
      value.players,
      value.rounds as unknown as GameRound[],
    )
  )
    return false;
  if (
    value.currentTable?.placedLegerPlayerIds !== undefined &&
    (!Array.isArray(value.currentTable.placedLegerPlayerIds) ||
      new Set(value.currentTable.placedLegerPlayerIds).size !==
        value.currentTable.placedLegerPlayerIds.length ||
      !value.currentTable.placedLegerPlayerIds.every(
        (id) =>
          value.players instanceof Array &&
          value.players.some((p) => p.id === id),
      ))
  )
    return false;
  const roster = value.players;
  const ids = new Set(roster.map((p) => p.id));
  if (
    !value.rounds.every(
      (r) =>
        r.tableId === (value.currentTable as GameTable)?.id &&
        text(r.createdAt) &&
        text(r.gameType) &&
        settings(r.settingsSnapshot) &&
        isValidRound(r as unknown as GameRound, roster) &&
        isValidRoundMetadata(r as unknown as GameRound),
    )
  )
    return false;
  if (value.currentTable) {
    const history = (value.currentTable as GameTable).roundHistory ?? [];
    const latest = new Map(history.map((event) => [event.roundId, event]));
    const currentById = new Map(
      (value.rounds as unknown as GameRound[]).map((round) => [
        round.id,
        round,
      ]),
    );
    for (const [id, event] of latest) {
      const current = currentById.get(id);
      if (
        event.after
          ? !current ||
            roundHistoryFingerprint(event.after) !==
              roundHistoryFingerprint(current)
          : !!current
      )
        return false;
    }
  }
  try {
    const storedRounds = value.rounds as unknown as GameRound[];
    const replayed = replayStockRules(
      storedRounds,
      value.currentTable as GameTable | null,
    );
    if (
      replayed.some(
        (r, i) =>
          r.stockRulesVersion === 1 &&
          (r.stockAction !== storedRounds[i].stockAction ||
            r.stockBeforeCents !== storedRounds[i].stockBeforeCents ||
            r.stockAfterCents !== storedRounds[i].stockAfterCents),
      )
    )
      return false;
    const expected = calculateRoundBalances(
      roster,
      value.rounds as unknown as GameRound[],
      'id',
    );
    if (
      value.balances.length !== expected.length ||
      new Set(value.balances.map((b) => (record(b) ? b.playerId : null)))
        .size !== expected.length ||
      !expected.every(
        (e) =>
          value.balances instanceof Array &&
          value.balances.some(
            (b) =>
              record(b) &&
              b.playerId === e.playerId &&
              toSafeCents(b.amount as number) === toSafeCents(e.amount),
          ),
      )
    )
      return false;
  } catch {
    return false;
  }
  if (
    !value.balances.every(
      (b) =>
        record(b) &&
        ids.has(b.playerId as string) &&
        toSafeCents(b.amount as number) !== null,
    )
  )
    return false;
  if (
    !value.settlements.every(
      (s) =>
        ids.has(s.fromPlayerId as string) &&
        ids.has(s.toPlayerId as string) &&
        s.fromPlayerId !== s.toPlayerId &&
        typeof s.isPaid === 'boolean' &&
        toSafeCents(s.amount as number) !== null &&
        (s.amount as number) > 0,
    )
  )
    return false;
  let outstanding;
  try {
    const payments = (value.currentTable as GameTable | null)?.interimPayments;
    if (payments !== undefined && !Array.isArray(payments)) return false;
    outstanding = outstandingBalances(
      value.balances as { playerId: string; amount: number }[],
      payments,
    );
  } catch {
    return false;
  }
  const remaining = new Map(
    outstanding.map((b) => [b.playerId, toSafeCents(b.amount)!]),
  );
  const stock = getStockBalanceCents(value.rounds as unknown as GameRound[]);
  if (stock > 0)
    return value.activeGame === true && value.settlements.length === 0;
  for (const payment of value.settlements) {
    const from = payment.fromPlayerId as string;
    const to = payment.toPlayerId as string;
    const cents = toSafeCents(payment.amount as number)!;
    remaining.set(from, remaining.get(from)! + cents);
    remaining.set(to, remaining.get(to)! - cents);
    if (![remaining.get(from), remaining.get(to)].every(Number.isSafeInteger))
      return false;
  }
  return [...remaining.values()].every((cents) => cents === 0);
}
function validCloudMetadata(value: Record<string, unknown>) {
  return (
    ['cloudOwnerId', 'cloudBaseline'].every(
      (key) =>
        value[key] === undefined ||
        value[key] === null ||
        typeof value[key] === 'string',
    ) &&
    (value.cloudVersion === undefined ||
      value.cloudVersion === null ||
      (Number.isSafeInteger(value.cloudVersion) &&
        (value.cloudVersion as number) >= 0))
  );
}
export function validGameSnapshot(value: unknown): boolean {
  if (!day(value) || !record(value) || !validCloudMetadata(value)) return false;
  if (
    value.archivedGameDays !== undefined &&
    (!Array.isArray(value.archivedGameDays) ||
      new Set(
        value.archivedGameDays.map((a) =>
          record(a) && record(a.table) ? a.table.id : null,
        ),
      ).size !== value.archivedGameDays.length ||
      !value.archivedGameDays.every(
        (a) =>
          record(a) &&
          table(a.table) &&
          day({ ...a, currentTable: a.table, activeGame: a.table.isActive }),
      ))
  )
    return false;
  return true;
}
export function validSavedPlayers(value: unknown): boolean {
  return record(value) && players(value.players);
}
export function validMatchDays(value: unknown): boolean {
  return (
    record(value) &&
    identified(value.matchDays) &&
    value.matchDays.every(
      (d) =>
        text(d.name) &&
        text(d.createdAt) &&
        typeof d.isActive === 'boolean' &&
        (d.isClosed === undefined || typeof d.isClosed === 'boolean'),
    ) &&
    (value.activeMatchDayId === null ||
      value.matchDays.some((d) => d.id === value.activeMatchDayId))
  );
}
export function validLegacyGames(value: unknown): boolean {
  return (
    identified(value) &&
    value.every(
      (g) =>
        text(g.winnerId) &&
        Array.isArray(g.loserIds) &&
        g.loserIds.length > 0 &&
        g.loserIds.every(text) &&
        new Set(g.loserIds).size === g.loserIds.length &&
        !g.loserIds.includes(g.winnerId) &&
        toSafeCents(g.amount as number) !== null &&
        (g.amount as number) > 0 &&
        text(g.createdAt),
    )
  );
}
export function validCloudSnapshot(value: unknown): boolean {
  if (
    !(
      record(value) &&
      value.schemaVersion === 1 &&
      validGameSnapshot(value) &&
      validSavedPlayers({ players: value.savedPlayers }) &&
      validMatchDays(value) &&
      validLegacyGames(value.games) &&
      Array.isArray(value.tableOrderIds) &&
      value.tableOrderIds.every(text) &&
      (value.deletedTableIds === undefined ||
        (Array.isArray(value.deletedTableIds) &&
          value.deletedTableIds.every(text)))
    )
  )
    return false;
  const state = value as {
    savedPlayers: Player[];
    games: Game[];
    matchDays: { id: string }[];
    activeMatchDayId: string | null;
  };
  const days = new Set(state.matchDays.map((d) => d.id));
  if (
    !state.games.every(
      (g) =>
        days.has(g.matchDayId ?? state.activeMatchDayId ?? '') &&
        isValidRound(g, state.savedPlayers),
    )
  )
    return false;
  try {
    for (const id of days)
      calculateRoundBalances(
        state.savedPlayers,
        state.games.filter(
          (g) => (g.matchDayId ?? state.activeMatchDayId) === id,
        ),
      );
  } catch {
    return false;
  }
  return true;
}
const idList = (ids: unknown) =>
  Array.isArray(ids) && ids.every((id) => typeof id === 'string' && !!id);

export function validateStoredValue(key: string, value: unknown): boolean {
  if (
    key.startsWith('shared-conflict-backup:') ||
    key.startsWith('shared-before-open:')
  )
    return value === null || validGameSnapshot(value);
  if (
    key.startsWith('shared-account-cache:') ||
    key.startsWith('shared-removed-access:')
  )
    return (
      record(value) &&
      (value.current === null || validGameSnapshot(value.current)) &&
      Array.isArray(value.archived) &&
      value.archived.every(
        (entry) =>
          record(entry) &&
          validGameSnapshot({
            ...entry,
            currentTable: entry.table,
            activeGame: false,
          }),
      )
    );
  if (key === 'schafkopfrechner-table-visibility')
    return (
      record(value) &&
      (value.schemaVersion === 1 || value.schemaVersion === 2) &&
      record(value.hiddenByScope) &&
      Object.values(value.hiddenByScope).every(idList) &&
      (value.pinnedByScope === undefined ||
        (record(value.pinnedByScope) &&
          Object.values(value.pinnedByScope).every(idList))) &&
      (value.namesByScope === undefined ||
        (record(value.namesByScope) &&
          Object.values(value.namesByScope).every(
            (names) =>
              record(names) &&
              Object.values(names).every(
                (name) => typeof name === 'string' && !!name.trim(),
              ),
          )))
    );
  if (key === 'schafkopfrechner-sync-conflict-backup')
    return (
      record(value) &&
      value.schemaVersion === 1 &&
      text(value.ownerId) &&
      text(value.savedAt) &&
      Number.isSafeInteger(value.remoteVersion) &&
      validCloudSnapshot(value.local) &&
      validCloudSnapshot(value.remote)
    );
  if (key.startsWith('schafkopfrechner-account-stash:'))
    return (
      record(value) &&
      value.schemaVersion === 1 &&
      text(value.ownerId) &&
      key === `schafkopfrechner-account-stash:${value.ownerId}` &&
      (value.cloudVersion === null ||
        Number.isSafeInteger(value.cloudVersion)) &&
      (value.cloudBaseline === null || text(value.cloudBaseline)) &&
      validCloudSnapshot(value.snapshot)
    );
  if (key === 'schafkopfrechner-sync-restore')
    return (
      record(value) &&
      value.schemaVersion === 1 &&
      text(value.ownerId) &&
      (value.phase === 'pending' || value.phase === 'complete') &&
      Number.isSafeInteger(value.remoteVersion) &&
      text(value.remoteBaseline) &&
      validCloudSnapshot(value.before) &&
      validCloudSnapshot(value.after)
    );
  if (key === 'schafkopfrechner:mvp-game-state')
    return (
      record(value) &&
      value.schemaVersion === 1 &&
      text(value.savedAt) &&
      validGameSnapshot(value)
    );
  if (
    !record(value) ||
    !record(value.state) ||
    (value.version !== undefined && value.version !== 0)
  )
    return false;
  if (key === 'schafkopfrechner-players') return validSavedPlayers(value.state);
  if (key === 'schafkopfrechner-match-days') return validMatchDays(value.state);
  if (key === 'schafkopfrechner-games')
    return (
      validLegacyGames(value.state.games) &&
      validGameSnapshot({
        currentTable: null,
        players: [],
        rounds: [],
        balances: [],
        settlements: [],
        activeGame: false,
        ...value.state,
      })
    );
  return false;
}

type RestorableState = {
  currentTable: GameTable | null;
  players: Player[];
  rounds: GameRound[];
  balances: ArchivedGameDay['balances'];
  settlements: ArchivedGameDay['settlements'];
  activeGame: boolean;
  archivedGameDays?: ArchivedGameDay[];
};

/**
 * A current table of an unknown mode is parked among the archived tables with
 * all of its data, so this version never opens it or books rounds into it.
 */
function parkUnsupportedCurrentTable<T extends RestorableState>(state: T): T {
  const table = state.currentTable;
  if (!table || isSupportedTable(table)) return state;
  const parked: ArchivedGameDay = {
    table,
    players: state.players,
    rounds: state.rounds,
    balances: state.balances,
    settlements: state.settlements,
    completedAt: null,
  };
  return {
    ...state,
    currentTable: null,
    players: [],
    rounds: [],
    balances: [],
    settlements: [],
    activeGame: false,
    archivedGameDays: [
      parked,
      ...(state.archivedGameDays ?? []).filter(
        (day) => day.table.id !== table.id,
      ),
    ],
  };
}

/**
 * Complete settings introduced by newer app versions without modifying round
 * results. Tables of an unknown mode stay exactly as they were stored.
 */
export function normalizeRestoredTables<T extends RestorableState>(
  restored: T,
): T {
  const state = parkUnsupportedCurrentTable(restored);
  const normalizeTable = (table: GameTable) => ({
    ...table,
    settings: normalizeTableSettings(table.settings),
  });
  const normalizeRounds = (rounds: GameRound[]) =>
    rounds.map((round) => ({
      ...round,
      settingsSnapshot: normalizeTableSettings(round.settingsSnapshot),
    }));
  return {
    ...state,
    currentTable: state.currentTable
      ? normalizeTable(state.currentTable)
      : null,
    rounds: normalizeRounds(state.rounds),
    ...(state.archivedGameDays
      ? {
          archivedGameDays: state.archivedGameDays.map((day) =>
            isSupportedTable(day.table)
              ? {
                  ...day,
                  table: normalizeTable(day.table),
                  rounds: normalizeRounds(day.rounds),
                }
              : day,
          ),
        }
      : {}),
  };
}
