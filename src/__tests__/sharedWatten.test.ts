import { createDefaultTableSettings } from '../constants/tableSettings';
import {
  openSharedTable,
  publishSharedTable,
  sharedSnapshot,
  syncSharedTable,
  useSharedConnection,
  useSharedTableStatus,
  WATTEN_PARTIE_GONE,
  WATTEN_PARTIE_STARTED,
} from '../services/shared/sharedTables';
import {
  countAloneOffline,
  releaseSoloIfSynced,
  runWattenChange,
  useWattenSolo,
  wattenAccess,
} from '../services/watten/wattenActions';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { createWattenSettings, wattenScore } from '../utils/watten';

const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    from: () => ({
      select: () => ({
        order: () => ({ abortSignal: async () => ({ data: [], error: null }) }),
      }),
    }),
    rpc: (...args: unknown[]) => ({ abortSignal: () => mockRpc(...args) }),
  },
}));
jest.mock('../storage/reliableStorage', () => ({
  reliableStorage: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => {}),
    removeItem: jest.fn(async () => {}),
    confirmWrite: jest.fn(async () => true),
    flush: jest.fn(async () => {}),
  },
  getStorageIssues: () => [],
}));

type Snapshot = NonNullable<ReturnType<typeof sharedSnapshot>>;
let remote: { id: string; payload: Snapshot; version: number };
let online = true;
let role: 'read' | 'write' = 'write';
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const teams: [[string, string], [string, string]] = [
  ['a', 'b'],
  ['c', 'd'],
];

function actor(id: string) {
  useAuthStore.setState({ user: { id } as never });
}
function clearTable() {
  useGameStore.setState({
    currentTable: null,
    activeGame: false,
    players: [],
    rounds: [],
    balances: [],
    settlements: [],
    archivedGameDays: [],
  });
}
/** Another phone changes the shared table directly on the server. */
function serverChange(change: (payload: Snapshot) => void) {
  change(remote.payload);
  remote = { ...remote, version: remote.version + 1 };
}
const localScore = () =>
  wattenScore(useGameStore.getState().currentTable!.watten!.current!);
const remoteScore = () =>
  wattenScore(remote.payload.currentTable.watten!.current!);

beforeEach(async () => {
  jest.clearAllMocks();
  online = true;
  role = 'write';
  actor('phone-a');
  clearTable();
  useSharedTableStatus.setState({ conflict: null, error: null, busy: false });
  useSharedConnection.setState({ offline: false });
  useWattenSolo.setState({ tableId: null });
  mockRpc.mockImplementation(
    async (
      _name: string,
      params: { p_action: string; p_payload: Snapshot; p_version: number },
    ) => {
      if (!online) return { data: null, error: { message: 'Failed to fetch' } };
      if (params.p_action === 'create')
        remote = {
          id: params.p_payload.currentTable.id,
          payload: clone(params.p_payload),
          version: 1,
        };
      if (params.p_action === 'save') {
        if (role !== 'write' && useAuthStore.getState().user?.id !== 'phone-a')
          return {
            data: null,
            error: { message: 'Leserechte', code: '42501' },
          };
        if (params.p_version !== remote.version)
          return { data: null, error: { message: 'Version', code: 'PT409' } };
        remote = {
          ...remote,
          payload: clone(params.p_payload),
          version: remote.version + 1,
        };
      }
      return {
        data: {
          ...clone(remote),
          updatedAt: new Date().toISOString(),
          ownerId: 'phone-a',
          role: useAuthStore.getState().user?.id === 'phone-a' ? 'write' : role,
        },
        error: null,
      };
    },
  );
  useGameStore.getState().createTable(
    'Watten gemeinsam',
    ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, isLocal: true })),
    { ...createDefaultTableSettings(), watten: createWattenSettings() },
  );
  await publishSharedTable();
});

it('writes every hand online, so two phones count the same Partie', async () => {
  expect(wattenAccess()).toBe('online');
  expect(await runWattenChange({ kind: 'start', teams })).toEqual({ ok: true });
  expect(await runWattenChange({ kind: 'hand', team: 0, points: 3 })).toEqual({
    ok: true,
  });
  expect(remoteScore()).toEqual([3, 0]);

  actor('phone-b');
  clearTable();
  await openSharedTable(remote.id);
  expect(localScore()).toEqual([3, 0]);
  for (const points of [5, 5, 3])
    await runWattenChange({ kind: 'hand', team: 1, points });
  expect(await runWattenChange({ kind: 'book' })).toEqual({ ok: true });
  expect(remote.payload.rounds).toHaveLength(1);
  expect(remote.payload.currentTable.watten?.current).toBeUndefined();
  expect(remote.payload.currentTable.watten?.partien[0].roundId).toBe(
    remote.payload.rounds[0].id,
  );
});

it('applies a tap again after another phone wrote, if it is the same Partie', async () => {
  await runWattenChange({ kind: 'start', teams });
  serverChange((payload) => {
    const current = payload.currentTable.watten!.current!;
    current.hands.push({
      id: 'from-b',
      team: 1,
      points: 2,
      createdAt: new Date().toISOString(),
      actor: { kind: 'account', id: 'phone-b', name: 'B' },
    });
  });
  expect(await runWattenChange({ kind: 'hand', team: 0, points: 4 })).toEqual({
    ok: true,
  });
  expect(remoteScore()).toEqual([4, 2]);
  expect(localScore()).toEqual([4, 2]);
});

it('does not count a tap into a Partie another phone has booked', async () => {
  await runWattenChange({ kind: 'start', teams });
  serverChange((payload) => {
    const watten = payload.currentTable.watten!;
    watten.partien.push({
      ...watten.current!,
      discardedAt: new Date().toISOString(),
    });
    delete watten.current;
  });
  expect(await runWattenChange({ kind: 'hand', team: 0, points: 3 })).toEqual({
    ok: false,
    message: WATTEN_PARTIE_GONE,
  });
  expect(useGameStore.getState().currentTable?.watten?.current).toBeUndefined();
  // Starting while another phone already started the next one is refused too.
  serverChange((payload) => {
    payload.currentTable.watten!.current = {
      id: 'started-on-b',
      number: 2,
      teams,
      hands: [],
    };
  });
  expect(await runWattenChange({ kind: 'start', teams })).toEqual({
    ok: false,
    message: WATTEN_PARTIE_STARTED,
  });
  expect(useGameStore.getState().currentTable?.watten?.current?.id).toBe(
    'started-on-b',
  );
});

it('locks counting offline until this phone counts alone, then sends it later', async () => {
  await runWattenChange({ kind: 'start', teams });
  online = false;
  expect(await runWattenChange({ kind: 'hand', team: 0, points: 2 })).toEqual({
    ok: false,
    offline: true,
  });
  expect(wattenAccess()).toBe('offline');
  expect(await runWattenChange({ kind: 'hand', team: 0, points: 2 })).toEqual({
    ok: false,
    offline: true,
  });

  countAloneOffline();
  expect(wattenAccess()).toBe('solo');
  expect(await runWattenChange({ kind: 'hand', team: 0, points: 2 })).toEqual({
    ok: true,
  });
  expect(localScore()).toEqual([2, 0]);
  expect(remoteScore()).toEqual([0, 0]);

  online = true;
  await syncSharedTable();
  releaseSoloIfSynced();
  expect(remoteScore()).toEqual([2, 0]);
  expect(useWattenSolo.getState().tableId).toBeNull();
  expect(wattenAccess()).toBe('online');
});

it('keeps both states for review when two phones counted offline', async () => {
  await runWattenChange({ kind: 'start', teams });
  online = false;
  await runWattenChange({ kind: 'hand', team: 0, points: 2 });
  countAloneOffline();
  await runWattenChange({ kind: 'hand', team: 0, points: 3 });
  // Against the rule, another phone also counted meanwhile.
  serverChange((payload) => {
    payload.currentTable.watten!.current!.hands.push({
      id: 'also-offline',
      team: 1,
      points: 4,
      createdAt: new Date().toISOString(),
      actor: { kind: 'account', id: 'phone-b', name: 'B' },
    });
  });
  online = true;
  await syncSharedTable();
  expect(useSharedTableStatus.getState().conflict?.tableId).toBe(remote.id);
  expect(localScore()).toEqual([3, 0]);
  expect(remoteScore()).toEqual([0, 4]);
});

it('lets readers watch without counting', async () => {
  await runWattenChange({ kind: 'start', teams });
  role = 'read';
  actor('phone-b');
  clearTable();
  await openSharedTable(remote.id);
  expect(wattenAccess()).toBe('read');
  expect(await runWattenChange({ kind: 'hand', team: 0, points: 3 })).toEqual({
    ok: false,
    message: 'Du hast an diesem Tisch nur Leserechte.',
  });
  expect(remoteScore()).toEqual([0, 0]);
});
