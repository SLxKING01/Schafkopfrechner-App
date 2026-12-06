import { displayNameAvailable } from '../services/auth/register';

const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabaseConfigError: new Error('x'),
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}));

it('asks the server with the trimmed name', async () => {
  mockRpc.mockResolvedValue({ data: false, error: null });
  await expect(displayNameAvailable('  Sepp ')).resolves.toBe(false);
  expect(mockRpc).toHaveBeenCalledWith('sk_display_name_available', {
    p_name: 'Sepp',
  });
});

it('reports a free name', async () => {
  mockRpc.mockResolvedValue({ data: true, error: null });
  await expect(displayNameAvailable('Sepp')).resolves.toBe(true);
});

it('returns null when the check fails, so signup is not blocked', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'down' } });
  await expect(displayNameAvailable('Sepp')).resolves.toBeNull();
  mockRpc.mockRejectedValue(new Error('offline'));
  await expect(displayNameAvailable('Sepp')).resolves.toBeNull();
});
