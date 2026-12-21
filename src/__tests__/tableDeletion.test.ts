import { deleteTable } from '../services/game/deleteTable';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { seedLegacyRound } from '../testUtils/seedLegacyRound';
import { buildGameOverview } from '../utils/gameOverview';

const mockDeleteShared = jest.fn();
const mockRefresh = jest.fn();
jest.mock('../services/shared/sharedTables', () => ({
  deleteSharedTable: (...args: unknown[]) => mockDeleteShared(...args),
  refreshSharedTables: () => mockRefresh(),
  syncSharedTable: jest.fn(),
  TABLE_DELETE_ONLY_CREATOR:
    'Nur wer den Tisch erstellt hat, kann ihn löschen.',
}));

const seats = ['a', 'b', 'c', 'd'].map((id) => ({
  id,
  name: id,
  isLocal: true,
}));

function overview() {
  return buildGameOverview({
    ...useGameStore.getState(),
    savedPlayers: [],
    matchDays: [],
    activeMatchDayId: null,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.setState({ user: { id: 'me' } as never });
  useGameStore.setState({
    archivedGameDays: [],
    currentTable: null,
    players: [],
    rounds: [],
    balances: [],
    settlements: [],
    games: [],
    activeGame: false,
    tableOrderIds: [],
    deletedTableIds: [],
  });
});

it('deletes a running table with its games, also from the statistics', async () => {
  useGameStore.getState().createTable('Läuft noch', seats);
  seedLegacyRound({
    gameType: 'solo',
    winnerId: 'a',
    loserIds: ['b', 'c', 'd'],
    amount: 1,
  });
  const id = useGameStore.getState().currentTable!.id;
  expect(overview().rounds).toHaveLength(1);
  await deleteTable(id);
  const state = useGameStore.getState();
  expect(state.currentTable).toBeNull();
  expect(state.activeGame).toBe(false);
  expect(state.deletedTableIds).toEqual([id]);
  expect(overview().rounds).toHaveLength(0);
  expect(overview().statisticsTables).toHaveLength(0);
  expect(mockDeleteShared).not.toHaveBeenCalled();
});

it('deletes a parked table and keeps the open one', async () => {
  useGameStore.getState().createTable('Geparkt', seats);
  const parked = useGameStore.getState().currentTable!.id;
  useGameStore.getState().createTable('Offen', seats);
  await deleteTable(parked);
  const state = useGameStore.getState();
  expect(state.currentTable?.name).toBe('Offen');
  expect(state.archivedGameDays.some((d) => d.table.id === parked)).toBe(false);
});

function shareCurrent(ownerId: string) {
  useGameStore.getState().createTable('Gemeinsam', seats);
  const table = useGameStore.getState().currentTable!;
  useGameStore.setState({
    currentTable: {
      ...table,
      shared: {
        userId: 'me',
        ownerId,
        version: 1,
        baseline: '',
        updatedAt: '',
      },
    },
  });
  return table.id;
}

it('lets the creator delete a shared table for everyone on the server first', async () => {
  const id = shareCurrent('me');
  // The store alone never drops a shared table.
  expect(useGameStore.getState().deleteTable(id)).toBe(false);
  await deleteTable(id, { id, ownerId: 'me' });
  expect(mockDeleteShared).toHaveBeenCalledWith(id);
  expect(mockRefresh).toHaveBeenCalled();
  expect(useGameStore.getState().currentTable).toBeNull();
});

it('lets others at a shared table only leave, not delete', async () => {
  const id = shareCurrent('someone-else');
  await expect(
    deleteTable(id, { id, ownerId: 'someone-else' }),
  ).rejects.toThrow('Nur wer den Tisch erstellt hat');
  expect(mockDeleteShared).not.toHaveBeenCalled();
  expect(useGameStore.getState().currentTable?.id).toBe(id);
});

it('keeps the local copy when the server refuses', async () => {
  const id = shareCurrent('me');
  mockDeleteShared.mockRejectedValueOnce(
    new Error('Keine Internetverbindung.'),
  );
  await expect(deleteTable(id, { id, ownerId: 'me' })).rejects.toThrow(
    'Keine Internetverbindung.',
  );
  expect(useGameStore.getState().currentTable?.id).toBe(id);
});
