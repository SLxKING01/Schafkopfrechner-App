import {
  localDataSafeForSignOut,
  signOutAccount,
} from '../services/auth/signOutAccount';
import { captureGameState, fingerprint } from '../services/sync/syncGameState';
import { useAuthStore } from '../store/authStore';
import { useFriendsStore } from '../store/friendsStore';
import { useGameStore } from '../store/gameStore';
import { useMatchDayStore } from '../store/matchDayStore';
import { usePlayerStore } from '../store/playerStore';
import { useProfileStore } from '../store/profileStore';
import type { AuthUser } from '../types/auth';

const mockRead = jest.fn();
const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => mockRead() }) }),
    }),
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

const user = { id: 'owner-a' } as AuthUser;
const signOut = jest.fn();

function backedUp() {
  useGameStore.setState({
    cloudOwnerId: user.id,
    cloudVersion: 1,
    cloudBaseline: fingerprint(captureGameState()),
    isOffline: false,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  signOut.mockImplementation(async () => {
    useAuthStore.setState({ user: null });
    return { error: null };
  });
  useAuthStore.setState({ user, signOut });
  useGameStore.setState({
    archivedGameDays: [],
    currentTable: null,
    players: [],
    rounds: [],
    settlements: [],
    balances: [],
    games: [],
    activeGame: false,
    tableOrderIds: [],
    syncing: false,
    cloudOwnerId: null,
    cloudVersion: null,
    cloudBaseline: null,
    lastSyncedAt: null,
    syncError: null,
    isOffline: false,
  });
  usePlayerStore.setState({ players: [{ id: 'p', name: 'Sepp' }] });
  useMatchDayStore.setState({ matchDays: [], activeMatchDayId: null });
  mockRead.mockResolvedValue({ data: null, error: null });
  mockRpc.mockRejectedValue(new Error('offline'));
});

it('removes the account’s local data after signing out', async () => {
  backedUp();
  useProfileStore.setState({ ownerId: user.id });
  useFriendsStore.setState({ ownerId: user.id });
  expect(await localDataSafeForSignOut()).toBe(true);
  expect(await signOutAccount()).toEqual({ error: null });
  expect(usePlayerStore.getState().players).toEqual([]);
  expect(useGameStore.getState()).toMatchObject({
    cloudOwnerId: null,
    currentTable: null,
    games: [],
  });
  expect(useMatchDayStore.getState().matchDays).toHaveLength(1);
  expect(useProfileStore.getState().ownerId).toBeNull();
  expect(useFriendsStore.getState().ownerId).toBeNull();
});

it('reports unsaved changes when the backup cannot be reached', async () => {
  backedUp();
  usePlayerStore.setState({ players: [{ id: 'new', name: 'Neu' }] });
  useGameStore.setState({ isOffline: true });
  expect(await localDataSafeForSignOut()).toBe(false);
  expect(usePlayerStore.getState().players).toHaveLength(1);
});

it('uploads pending changes before declaring them safe', async () => {
  backedUp();
  usePlayerStore.setState({ players: [{ id: 'new', name: 'Neu' }] });
  useGameStore.setState({ isOffline: true });
  // No backup yet: the first upload starts at version 0.
  useGameStore.setState({ cloudVersion: null });
  mockRpc.mockResolvedValue({
    data: [{ version: 2, updated_at: '2026-12-05T10:00:00Z' }],
    error: null,
  });
  expect(await localDataSafeForSignOut()).toBe(true);
  expect(mockRpc).toHaveBeenCalledWith(
    'save_game_state',
    expect.objectContaining({ p_expected_version: 0 }),
  );
});

it('keeps local data when signing out fails', async () => {
  signOut.mockResolvedValueOnce({ error: new Error('Netz') });
  expect((await signOutAccount()).error).toBeTruthy();
  expect(usePlayerStore.getState().players).toHaveLength(1);
});
