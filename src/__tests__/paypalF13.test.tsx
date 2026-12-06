import { act } from 'react';

import { InterimPaymentsPanel } from '../components/game/InterimPaymentsPanel';
import { PayPalMeScreen } from '../screens/app/PayPalMeScreen';
import { useAuthStore } from '../store/authStore';
import type { GameTable, Player } from '../types/game';

const renderer = jest.requireActual('react-test-renderer');
const mockRpc = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => false, goBack: jest.fn() }),
}));
jest.mock('../lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}));
jest.mock(
  'lucide-react-native',
  () => new Proxy({}, { get: () => jest.requireActual('react-native').View }),
);
jest.mock('expo-linear-gradient', () => ({
  LinearGradient: jest.requireActual('react-native').View,
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));
jest.mock('../components/auth/AuthBackground', () => {
  const { View } = jest.requireActual('react-native');
  return {
    AuthBackground: ({ children }: { children: React.ReactNode }) => (
      <View>{children}</View>
    ),
  };
});

beforeEach(() => {
  mockRpc.mockReset();
  useAuthStore.setState({ user: { id: 'me' } as never });
});

async function render(element: React.ReactElement) {
  let view!: { toJSON: () => unknown; root: never };
  await act(async () => {
    view = renderer.create(element);
  });
  await act(async () => {});
  return view;
}

it('shows a saved link without a save button and offers it again after an edit', async () => {
  mockRpc.mockResolvedValue({ data: 'AnnaPay', error: null });
  const view = await render(<PayPalMeScreen />);
  let json = JSON.stringify(view.toJSON());
  expect(json).toContain('Hinterlegt');
  expect(json).not.toContain('Link speichern');
  expect(json).not.toContain('Änderung speichern');
  const input = (
    view.root as never as {
      findByProps: (p: object) => {
        props: { onChangeText: (v: string) => void };
      };
    }
  ).findByProps({ accessibilityLabel: 'PayPal.Me-Link' });
  await act(async () => input.props.onChangeText('https://paypal.me/Neu'));
  json = JSON.stringify(view.toJSON());
  expect(json).toContain('Änderung speichern');
  expect(json).not.toContain('Hinterlegt');
});

it('offers PayPal in the interim settlement to the player who owes', async () => {
  mockRpc.mockResolvedValue({
    data: [{ recipientId: 'anna-account', handle: 'AnnaPay' }],
    error: null,
  });
  const table = {
    id: 't',
    isActive: true,
    shared: { userId: 'me', ownerId: 'owner' },
    settings: {},
  } as unknown as GameTable;
  const players = [
    { id: 'p-me', name: 'Ich', userId: 'me' },
    { id: 'p-anna', name: 'Anna', userId: 'anna-account' },
    { id: 'p-owner', name: 'Host', userId: 'owner' },
  ] as Player[];
  const view = await render(
    <InterimPaymentsPanel
      table={table}
      players={players}
      balances={[
        { playerId: 'p-me', amount: -2.5 },
        { playerId: 'p-anna', amount: 2.5 },
        { playerId: 'p-owner', amount: 0 },
      ]}
      plan={[
        {
          id: 'x',
          fromPlayerId: 'p-me',
          toPlayerId: 'p-anna',
          amount: 2.5,
          isPaid: false,
        },
      ]}
      stockCents={0}
    />,
  );
  expect(mockRpc).toHaveBeenCalledWith('sk_read_interim_paypal', {
    p_table_id: 't',
  });
  expect(JSON.stringify(view.toJSON())).toContain('Mit PayPal bezahlen');
});
