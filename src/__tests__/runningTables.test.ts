import type { ArchivedGameDay, GameTable } from '../types/game';
import {
  canStartAnotherTable,
  limitedTableIds,
  tableStatus,
} from '../utils/runningTables';

const day = (
  id: string,
  isActive: boolean,
  opts: { watten?: boolean; unpaid?: boolean } = {},
): ArchivedGameDay =>
  ({
    table: {
      id,
      name: id,
      isActive,
      ...(opts.watten ? { mode: 'watten' } : {}),
    } as GameTable,
    players: [],
    rounds: [],
    balances: [],
    settlements: opts.unpaid
      ? [
          {
            id: 'p',
            fromPlayerId: 'a',
            toPlayerId: 'b',
            amount: 1,
            isPaid: false,
          },
        ]
      : [],
    completedAt: null,
  }) as ArchivedGameDay;

const state = (days: ArchivedGameDay[]) => ({
  currentTable: null,
  activeGame: false,
  archivedGameDays: days,
});

it('gives each game its own limit of five', () => {
  const days = [1, 2, 3, 4, 5].map((n) => day(`s${n}`, true));
  expect(canStartAnotherTable(state(days), [], 'schafkopf')).toBe(false);
  expect(canStartAnotherTable(state(days), [], 'watten')).toBe(true);
});

it('counts finished tables with unpaid payments, not settled ones', () => {
  const days = [day('open', false, { unpaid: true }), day('done', false)];
  expect([...limitedTableIds(state(days), [], 'schafkopf')]).toEqual(['open']);
});

it('counts running shared tables of the same game only', () => {
  const remote = [
    { id: 'w', active: true, mode: 'watten' },
    { id: 's', active: true },
  ];
  expect([...limitedTableIds(state([]), remote, 'watten')]).toEqual(['w']);
});

it('tells running, open and done tables apart', () => {
  expect(tableStatus(true, 2)).toBe('running');
  expect(tableStatus(false, 2)).toBe('open');
  expect(tableStatus(false, 0)).toBe('done');
});
