import { act } from 'react';
import { Linking, Platform } from 'react-native';

import { PersonalSettlementsScreen } from '../screens/app/PersonalSettlementsScreen';
import { useAuthStore } from '../store/authStore';

const renderer = jest.requireActual('react-test-renderer');
const mockRpc = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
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
jest.mock('../components/auth/AuthBackground', () => {
  const { View } = jest.requireActual('react-native');
  return {
    AuthBackground: ({ children }: { children: React.ReactNode }) => (
      <View>{children}</View>
    ),
  };
});

const payment = (overrides: Record<string, unknown> = {}) => ({
  id: 'pay-1',
  fromPlayerId: 'me',
  toPlayerId: 'anna',
  amount: 7.5,
  isPaid: false,
  fromName: 'Ich',
  toName: 'Anna',
  locked: false,
  paypalHandle: 'AnnaPay',
  ...overrides,
});

function respond(
  payments: ReturnType<typeof payment>[],
  events: unknown[] = [],
) {
  mockRpc.mockReturnValue({
    abortSignal: () =>
      Promise.resolve({
        data: [
          {
            tableId: 'table-1',
            name: 'Stammtisch',
            active: false,
            playerId: 'me',
            balance: -7.5,
            payments,
            events,
          },
        ],
        error: null,
      }),
  });
}

async function render() {
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<PersonalSettlementsScreen />);
  });
  return view!;
}

const paypalButton = (view: ReturnType<typeof renderer.create>) =>
  view.root.findAll(
    (node: { props: { title?: string } }) =>
      node.props.title === 'Mit PayPal bezahlen',
  );

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  useAuthStore.setState({ user: { id: 'user-me' } as never });
  mockRpc.mockReset();
});

it('offers PayPal for an open payment the former participant owes', async () => {
  respond([payment()]);
  const openURL = jest
    .spyOn(Linking, 'openURL')
    .mockResolvedValue(undefined as never);
  const view = await render();
  const [button] = paypalButton(view);
  expect(button).toBeDefined();
  await act(async () => {
    await button.props.onPress();
  });
  expect(openURL).toHaveBeenCalledWith('https://paypal.me/AnnaPay/7.50EUR');
});

it('hides PayPal once the payment is reported, locked or owed to the player', async () => {
  respond(
    [
      payment({ id: 'reported' }),
      payment({ id: 'locked', locked: true }),
      payment({
        id: 'incoming',
        fromPlayerId: 'anna',
        toPlayerId: 'me',
        paypalHandle: null,
      }),
    ],
    [
      {
        id: 'event-1',
        payment_id: 'reported',
        action: 'report',
        actor_id: 'user-me',
        actor_name: 'Ich',
        player_name: 'Ich',
        delegated: false,
        occurred_at: '2026-11-29T20:00:00Z',
      },
    ],
  );
  const view = await render();
  expect(paypalButton(view)).toHaveLength(0);
});
