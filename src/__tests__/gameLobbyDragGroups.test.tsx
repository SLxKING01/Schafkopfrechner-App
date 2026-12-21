import { act } from 'react';
import { Platform } from 'react-native';

import { GameLobbyScreen } from '../screens/app/GameLobbyScreen';
import { useGameModeStore } from '../store/gameModeStore';
import { useGameStore } from '../store/gameStore';

const renderer = jest.requireActual('react-test-renderer');
jest.mock('react-native', () => {
  const native = jest.requireActual('react-native');
  return new Proxy(native, {
    get: (target, key) => (key === 'Modal' ? target.View : target[key]),
  });
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useScrollToTop: () => undefined,
  useFocusEffect: (effect: () => void | (() => void)) =>
    jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('../lib/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: {},
}));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn() }));
jest.mock(
  'lucide-react-native',
  () => new Proxy({}, { get: () => jest.requireActual('react-native').View }),
);
jest.mock('expo-blur', () => ({
  BlurView: jest.requireActual('react-native').View,
}));
jest.mock('expo-linear-gradient', () => ({
  LinearGradient: jest.requireActual('react-native').View,
}));
jest.mock('react-native-reanimated', () =>
  jest.requireActual('react-native-reanimated/mock'),
);
jest.mock(
  'react-native-gesture-handler/ReanimatedSwipeable',
  () => jest.requireActual('react-native').View,
);
jest.mock('react-native-draggable-flatlist', () => {
  const React = jest.requireActual('react');
  const { FlatList, View } = jest.requireActual('react-native');
  return {
    NestableScrollContainer: View,
    NestableDraggableFlatList: function MockDragList(props: {
      renderItem: (info: unknown) => React.ReactNode;
    }) {
      return React.createElement(FlatList, {
        ...props,
        renderItem: (info: { index: number }) =>
          props.renderItem({
            ...info,
            drag: jest.fn(),
            getIndex: () => info.index,
            isActive: false,
          }),
      });
    },
  };
});
jest.mock('../components/auth/AuthBackground', () => ({
  AuthBackground: jest.requireActual('react-native').View,
}));
jest.mock('../components/game/RoundEntrySheet', () => ({
  RoundEntrySheet: jest.requireActual('react-native').View,
}));
jest.mock('../components/ui/InteractionSheet', () => ({
  InteractionSheet: jest.requireActual('react-native').View,
}));

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  useGameStore.setState({
    archivedGameDays: [],
    currentTable: null,
    players: [],
    rounds: [],
    settlements: [],
    balances: [],
    activeGame: false,
    tableOrderIds: [],
  });
  useGameModeStore.setState({ game: 'schafkopf' });
});
afterEach(() => jest.restoreAllMocks());

it('drags tables only within the group on screen', async () => {
  const players = [
    { id: 'a', name: 'Anna', isLocal: true },
    { id: 'b', name: 'Max', isLocal: true },
  ];
  useGameStore.getState().createTable('Erster Abend', players);
  useGameStore.getState().finishGameDay();
  useGameStore.getState().createTable('Zweiter Abend', players);
  useGameStore.getState().finishGameDay();
  useGameStore.getState().createTable('Laufender Abend', players);

  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<GameLobbyScreen />);
  });
  type Row = { name: string; status: string };
  const { NestableDraggableFlatList } = jest.requireMock(
    'react-native-draggable-flatlist',
  );
  const list = () => view.root.findByType(NestableDraggableFlatList);
  const names = () => (list().props.data as Row[]).map((table) => table.name);

  // One running table: a plain list, nothing to drag.
  expect(view.root.findAllByType(NestableDraggableFlatList)).toHaveLength(0);
  const finishedTab = view.root
    .findAllByProps({ accessibilityRole: 'tab' })
    .find(
      (node: { props: { accessibilityLabel?: string; onPress?: unknown } }) =>
        node.props.accessibilityLabel === 'Fertige Tische: 2' &&
        typeof node.props.onPress === 'function',
    )!;
  await act(async () => finishedTab.props.onPress());
  expect([...names()].sort()).toEqual(['Erster Abend', 'Zweiter Abend']);

  // Reordering the finished tables keeps the running one in its group.
  const finished = [...names()].reverse();
  await act(async () => {
    list().props.onDragEnd({
      data: (list().props.data as Row[]).slice().reverse(),
    });
  });
  expect(names()).toEqual(finished);
  const order = useGameStore.getState().tableOrderIds;
  const running = useGameStore.getState().currentTable!.id;
  expect(order.indexOf(running)).toBe(0);
  await act(async () => view.unmount());
});
