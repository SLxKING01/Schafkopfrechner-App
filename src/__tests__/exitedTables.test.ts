import { createDefaultTableSettings } from '../constants/tableSettings';
import { readExitedTables } from '../services/shared/exitedTables';
import type { GameRound } from '../types/game';
import { dashboardPersonal } from '../utils/dashboardPersonal';
import { buildGameOverview } from '../utils/gameOverview';

const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}));

const round = (id: string, winner: string, losers: string[]): GameRound => ({
  id,
  tableId: 'gone',
  winnerId: winner,
  loserIds: losers,
  amount: 0.5,
  gameType: 'rufspiel',
  settingsSnapshot: createDefaultTableSettings(),
  createdAt: '2026-12-05T15:00:00.000Z',
});
const players = [
  { id: 'me', name: 'Lösslbua', userId: 'c-account' },
  { id: 'a', name: 'SLX01' },
  { id: 'b', name: 'Abs' },
  { id: 'd', name: 'Sepp' },
];
const serverRow = {
  tableId: 'gone',
  playerId: 'me',
  exitedAt: '2026-12-05T15:52:03Z',
  name: 'Tisch vom 05.12.2026',
  players,
  rounds: [round('r1', 'me', ['a']), round('r2', 'a', ['me', 'b'])],
};

it('reads the frozen copies and drops rounds that do not fit the roster', async () => {
  mockRpc.mockResolvedValue({
    data: [
      { ...serverRow, rounds: [...serverRow.rounds, round('x', 'zz', ['a'])] },
      { tableId: 7 },
    ],
    error: null,
  });
  const tables = await readExitedTables('c-account');
  expect(mockRpc).toHaveBeenCalledWith('sk_exited_table_history');
  expect(tables).toHaveLength(1);
  expect(tables![0].rounds.map((r) => r.id)).toEqual(['r1', 'r2']);
  expect(tables![0].players[0].userId).toBe('c-account');
});

it('only keeps the account link of the reading account', async () => {
  mockRpc.mockResolvedValue({ data: [serverRow], error: null });
  const tables = await readExitedTables('someone-else');
  expect(tables![0].players.every((p) => !p.userId)).toBe(true);
});

it('keeps the evening in statistics and balance after access ends', () => {
  const overview = buildGameOverview({
    currentTable: null,
    players: [],
    rounds: [],
    balances: [],
    settlements: [],
    archivedGameDays: [],
    activeGame: false,
    games: [],
    savedPlayers: [],
    matchDays: [],
    activeMatchDayId: null,
    exitedTables: [serverRow],
  });
  expect(overview.statisticsTables).toHaveLength(1);
  expect(overview.statisticsTables[0].target).toEqual({
    kind: 'exited',
    tableId: 'gone',
  });
  const personal = dashboardPersonal(overview.statisticsTables, 'c-account');
  expect(personal.entries).toHaveLength(2);
  expect(personal.memberships.get('table:gone')).toBe('me');
});
