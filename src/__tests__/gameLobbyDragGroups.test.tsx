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

it('keeps the group headings fixed and drags tables only within their group', async () => {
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
  const lists = () => view.root.findAllByType(NestableDraggableFlatList);
  const names = () =>
    lists().map((list: { props: { data: Row[] } }) =>
      list.props.data.map((table) => table.name),
    );

  // One drag list per group; nothing can be dropped across the heading.
  expect(names()).toHaveLength(2);
  expect(names()[0]).toEqual(['Laufender Abend']);
  expect([...names()[1]].sort()).toEqual(['Erster Abend', 'Zweiter Abend']);

  // Each heading is shown, but never inside the draggable rows.
  for (const title of ['Laufend', 'Abgeschlossen']) {
    expect(
      view.root.findAllByProps({ children: title }).length,
    ).toBeGreaterThan(0);
    for (const list of lists()) {
      expect(list.findAllByProps({ children: title })).toHaveLength(0);
    }
  }

  // Reordering the finished tables keeps the running one in its group.
  const finished = lists()[1].props.data as Row[];
  await act(async () => {
    lists()[1].props.onDragEnd({ data: [...finished].reverse() });
  });
  expect(names()[0]).toEqual(['Laufender Abend']);
  expect(names()[1]).toEqual(
    [...finished].reverse().map((table) => table.name),
  );
  await act(async () => view.unmount());
});
