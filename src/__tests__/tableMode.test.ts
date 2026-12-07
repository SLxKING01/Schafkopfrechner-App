import { createGameTable } from '../services/game/createTable';
import {
  normalizeRestoredTables,
  validGameSnapshot,
} from '../storage/validateGameState';
import type { ArchivedGameDay, GameTable, Player } from '../types/game';
import { buildGameOverview } from '../utils/gameOverview';
import { quickRoundTables } from '../utils/quickRound';
import { runningTableIds } from '../utils/runningTables';
import { isSupportedTable, supportedGameDays } from '../utils/tableMode';

const players: Player[] = ['a', 'b', 'c', 'd'].map((id) => ({
  id,
  name: id,
  isLocal: true,
}));
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/** A table as a later version might write it: rules this version cannot check. */
function wattenDay(isActive = true): ArchivedGameDay {
  return {
    table: {
      id: 'watten-table',
      name: 'Watten am Freitag',
      mode: 'watten',
      isActive,
      createdAt: '2027-03-01T18:00:00.000Z',
      watten: {
        current: {
          teams: [
            ['a', 'b'],
            ['c', 'd'],
          ],
          hands: [],
        },
      },
    } as unknown as GameTable,
    players,
    rounds: [
      { id: 'partie-1', gameType: 'watten', wattenResult: { score: [13, 9] } },
    ] as never,
    balances: [{ playerId: 'a', amount: 1.5 }],
    settlements: [],
    completedAt: null,
  };
}
function schafkopfDay(): ArchivedGameDay {
  return {
    table: {
      ...createGameTable({ name: 'Schafkopf', players }),
      isActive: false,
    },
    players: [],
    rounds: [],
    balances: [],
    settlements: [],
    completedAt: null,
  };
}
const emptyCurrent = {
  currentTable: null,
  players: [],
  rounds: [],
  balances: [],
  settlements: [],
  activeGame: false,
};

it('treats tables without a mode and Schafkopf tables as supported', () => {
  const table = createGameTable({ name: 'Alt', players });
  expect(isSupportedTable(table)).toBe(true);
  expect(isSupportedTable({ ...table, mode: 'schafkopf' })).toBe(true);
  expect(isSupportedTable({ ...table, mode: 'watten' })).toBe(false);
});

it('accepts a stored table of a newer mode and keeps it unchanged', () => {
  const stored = {
    ...emptyCurrent,
    archivedGameDays: [wattenDay(), schafkopfDay()],
  };
  expect(validGameSnapshot(stored)).toBe(true);
  const restored = normalizeRestoredTables(clone(stored));
  expect(restored.archivedGameDays[0]).toEqual(stored.archivedGameDays[0]);
});

it('still rejects a broken table of a newer mode', () => {
  const nameless = wattenDay();
  delete (nameless.table as Partial<GameTable>).name;
  const numericMode = wattenDay();
  (numericMode.table as unknown as { mode: number }).mode = 7;
  for (const day of [nameless, numericMode])
    expect(
      validGameSnapshot({ ...emptyCurrent, archivedGameDays: [day] }),
    ).toBe(false);
});

it('checks a table marked as Schafkopf as strictly as before', () => {
  const day = schafkopfDay();
  day.table = { ...day.table, mode: 'schafkopf', settings: {} as never };
  expect(validGameSnapshot({ ...emptyCurrent, archivedGameDays: [day] })).toBe(
    false,
  );
});

it('parks a current table of a newer mode with all its data', () => {
  const watten = wattenDay();
  const stored = {
    currentTable: watten.table,
    players: watten.players,
    rounds: watten.rounds,
    balances: watten.balances,
    settlements: watten.settlements,
    activeGame: true,
    archivedGameDays: [schafkopfDay()],
  };
  expect(validGameSnapshot(stored)).toBe(true);
  const restored = normalizeRestoredTables(clone(stored));
  expect(restored).toMatchObject({ ...emptyCurrent });
  expect(restored.archivedGameDays[0]).toEqual(watten);
  expect(restored.archivedGameDays).toHaveLength(2);
  expect(validGameSnapshot(restored)).toBe(true);
});

it('hides tables of a newer mode from lists, quick rounds and the running limit', () => {
  const days = [wattenDay(), schafkopfDay()];
  expect(supportedGameDays(days)).toEqual([days[1]]);
  expect([
    ...runningTableIds({
      currentTable: null,
      activeGame: false,
      archivedGameDays: days,
    }),
  ]).toEqual([]);
  expect(
    quickRoundTables(
      {
        currentTable: null,
        players: [],
        activeGame: false,
        archivedGameDays: days,
      },
      [],
      undefined,
      [],
    ),
  ).toEqual([]);
  const overview = buildGameOverview({
    ...emptyCurrent,
    archivedGameDays: days,
    games: [],
    savedPlayers: [],
    matchDays: [],
    activeMatchDayId: null,
  });
  expect(overview.statisticsTables).toHaveLength(1);
  expect(overview.runningTables).toEqual([]);
  expect(
    JSON.stringify(overview, (_key, value) =>
      typeof value === 'bigint' ? value.toString() : value,
    ),
  ).not.toContain('watten-table');
});
