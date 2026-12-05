import { inviteSeatedFriends } from '../services/shared/inviteSeatedFriends';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import type { AuthUser } from '../types/auth';

const mockExecute = jest.fn();
const mockPublish = jest.fn();
const mockSync = jest.fn();
let mockBaseline = 'synced';
jest.mock('../services/shared/tableInvitations', () => ({
  executeInvitation: (...args: unknown[]) => mockExecute(...args),
}));
jest.mock('../services/shared/sharedTables', () => ({
  publishSharedTable: (...args: unknown[]) => mockPublish(...args),
  syncSharedTable: (...args: unknown[]) => mockSync(...args),
  sharedSnapshot: () => 'snapshot',
}));
jest.mock('../services/sync/syncGameState', () => ({
  fingerprint: () => mockBaseline,
}));

const actor = '11111111-1111-4111-8111-111111111111';
const friendA = '22222222-2222-4222-8222-222222222222';
const friendB = '33333333-3333-4333-8333-333333333333';
const seats = [
  { playerId: 'p-a', friendId: friendA, name: 'Anna' },
  { playerId: 'p-b', friendId: friendB, name: 'Bert' },
];
const shared = {
  userId: actor,
  ownerId: actor,
  version: 4,
  baseline: 'synced',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockBaseline = 'synced';
  useAuthStore.setState({ user: { id: actor } as AuthUser });
  useGameStore.setState({
    currentTable: { id: 'table-1', shared } as never,
  });
  mockSync.mockResolvedValue(undefined);
  mockExecute.mockResolvedValue({ userId: actor, invitations: [] });
});

it('invites every friend seated at creation to their own seat', async () => {
  expect(await inviteSeatedFriends(actor, 'table-1', seats)).toEqual([]);
  expect(mockExecute).toHaveBeenCalledTimes(2);
  expect(mockExecute.mock.calls.map(([, command]) => command)).toEqual([
    expect.objectContaining({
      action: 'send',
      tableId: 'table-1',
      recipientId: friendA,
      playerId: 'p-a',
      role: 'read',
      version: 4,
    }),
    expect.objectContaining({ recipientId: friendB, playerId: 'p-b' }),
  ]);
});

it('publishes a table that is not shared yet before inviting', async () => {
  useGameStore.setState({ currentTable: { id: 'table-1' } as never });
  mockPublish.mockImplementation(async () => {
    useGameStore.setState({
      currentTable: { id: 'table-1', shared } as never,
    });
  });
  expect(await inviteSeatedFriends(actor, 'table-1', seats)).toEqual([]);
  expect(mockPublish).toHaveBeenCalledWith({ actor, tableId: 'table-1' });
});

it('reports friends whose invitation could not be sent', async () => {
  mockExecute
    .mockResolvedValueOnce({ userId: actor, invitations: [] })
    .mockRejectedValueOnce(new Error('offline'));
  expect(await inviteSeatedFriends(actor, 'table-1', seats)).toEqual(['Bert']);
  mockSync.mockRejectedValue(new Error('offline'));
  expect(await inviteSeatedFriends(actor, 'table-1', seats)).toEqual([
    'Anna',
    'Bert',
  ]);
});

it('sends nothing when the table is not in sync with the server', async () => {
  mockBaseline = 'changed';
  expect(await inviteSeatedFriends(actor, 'table-1', seats)).toEqual([
    'Anna',
    'Bert',
  ]);
  expect(mockExecute).not.toHaveBeenCalled();
});
