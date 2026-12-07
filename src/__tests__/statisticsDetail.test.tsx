import { act } from 'react';
import { Platform } from 'react-native';

import {
  StatisticsGameTypeScreen,
  StatisticsPositionsScreen,
} from '../screens/app/StatisticsDetailScreens';
import { useSharedTableStatus } from '../services/shared/sharedTables';
import { useAuthStore } from '../store/authStore';
import { useDashboardIdentityStore } from '../store/dashboardIdentityStore';
import { useGameStore } from '../store/gameStore';
import { useMatchDayStore } from '../store/matchDayStore';
import { usePlayerStore } from '../store/playerStore';
import { seedLegacyRound } from '../testUtils/seedLegacyRound';

const renderer = jest.requireActual('react-test-renderer');
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('../lib/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: {},
}));
jest.mock(
  'lucide-react-native',
  () => new Proxy({}, { get: () => jest.requireActual('react-native').View }),
);
jest.mock('expo-linear-gradient', () => ({
  LinearGradient: jest.requireActual('react-native').View,
}));
jest.mock('react-native-reanimated', () =>
  jest.requireActual('react-native-reanimated/mock'),
);
jest.mock('../components/auth/AuthBackground', () => {
  const { View } = jest.requireActual('react-native');
  return {
    AuthBackground: ({ children }: { children: React.ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
jest.mock('../components/ui/InteractionSheet', () => ({
  InteractionSheet: jest.requireActual('react-native').View,
}));
beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'web');
  mockNavigate.mockClear();
  useAuthStore.setState({ user: null });
  useSharedTableStatus.setState({
    tables: [],
    tablesUserId: null,
    error: null,
    conflict: null,
    busy: false,
  });
  useDashboardIdentityStore.setState({ selections: {}, hydrated: true });
  useGameStore.setState({
    currentTable: null,
    players: [],
    rounds: [],
    balances: [],
    settlements: [],
    archivedGameDays: [],
    games: [],
    activeGame: false,
  });
  usePlayerStore.setState({ players: [] });
  useMatchDayStore.setState({ matchDays: [], activeMatchDayId: null });
});
afterEach(() => jest.restoreAllMocks());

function seedTable() {
  useAuthStore.setState({
    user: { id: 'my-account', user_metadata: {} } as never,
  });
  useGameStore.getState().createTable(
    'Statistiktisch',
    ['a', 'b', 'c', 'd'].map((id) => ({
      id,
      name: id.toUpperCase(),
      isLocal: true,
      userId: id === 'a' ? 'my-account' : undefined,
    })),
  );
  seedLegacyRound({
    gameType: 'rufspiel',
    winnerId: 'a',
    winnerIds: ['a', 'b'],
    loserIds: ['c', 'd'],
    declarerId: 'a',
    partnerId: 'b',
    amount: 0.4,
    suit: 'eichel',
  });
  seedLegacyRound({
    gameType: 'rufspiel',
    winnerId: 'c',
    winnerIds: ['c', 'd'],
    loserIds: ['a', 'b'],
    declarerId: 'c',
    partnerId: 'd',
    amount: 0.8,
    suit: 'gras',
  });
}

const text = (view: ReturnType<typeof renderer.create>) =>
  JSON.stringify(view.toJSON());

it('shows role, suits and single games of one game type', async () => {
  seedTable();
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <StatisticsGameTypeScreen
        {...({
          route: { params: { gameType: 'rufspiel', period: 'all' } },
        } as unknown as Parameters<typeof StatisticsGameTypeScreen>[0])}
      />,
    );
  });
  const output = text(view!);
  expect(output).toContain('Gesamter Zeitraum');
  expect(output).toContain('Selbst angesagt');
  expect(output).toContain('Als Gegenpartei');
  expect(output).toContain('Eichel');
  expect(output).toContain('Gras');
  expect(output).toContain('Einzelspiele');
  const open = view!.root.findAll(
    (node: { props: { accessibilityLabel?: unknown; onPress?: unknown } }) =>
      typeof node.props.onPress === 'function' &&
      typeof node.props.accessibilityLabel === 'string' &&
      node.props.accessibilityLabel.endsWith(' öffnen'),
  );
  expect(open).toHaveLength(2);
  await act(async () => open[0].props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith(
    'ActiveGame',
    expect.objectContaining({ roundId: expect.any(String) }),
  );
  await act(async () => view!.unmount());
});

it('shows win rates per seat position', async () => {
  seedTable();
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <StatisticsPositionsScreen
        {...({ route: { params: { period: 'all' } } } as unknown as Parameters<
          typeof StatisticsPositionsScreen
        >[0])}
      />,
    );
  });
  const output = text(view!);
  expect(output).toContain('Nach Spielposition');
  expect(output).toContain('Geber');
  await act(async () => view!.unmount());
});
