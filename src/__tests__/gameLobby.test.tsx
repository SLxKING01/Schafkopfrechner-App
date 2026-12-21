import AsyncStorage from '@react-native-async-storage/async-storage';
import { act } from 'react';
import { ActivityIndicator, FlatList, Platform } from 'react-native';

import { GoldButton } from '../components/auth/GoldButton';
import { MatchHistoryCard } from '../components/game/MatchHistoryCard';
import { SettlementCard } from '../components/game/SettlementCard';
import { GameLobbyScreen } from '../screens/app/GameLobbyScreen';
import { SettlementScreen } from '../screens/app/SettlementScreen';
import * as sharedTables from '../services/shared/sharedTables';
import { reliableStorage } from '../storage/reliableStorage';
import { useAuthStore } from '../store/authStore';
import { useGameModeStore } from '../store/gameModeStore';
import { useGameStore } from '../store/gameStore';
import { seedLegacyRound } from '../testUtils/seedLegacyRound';

const renderer = jest.requireActual('react-test-renderer');
const mockNavigate = jest.fn();
const mockNavigation = { navigate: mockNavigate, isFocused: () => true };
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
  SafeAreaInsetsContext: jest.requireActual('react').createContext(null),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native', () => {
  const native = jest.requireActual('react-native');
  return new Proxy(native, {
    get: (target, key) => (key === 'Modal' ? target.View : target[key]),
  });
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useScrollToTop: () => undefined,
  useFocusEffect: (effect: () => void | (() => void)) =>
    jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('../lib/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: {},
}));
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
jest.mock(
  'react-native-draggable-flatlist',
  () => jest.requireActual('react-native').FlatList,
);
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
  jest.replaceProperty(Platform, 'OS', 'web');
  mockNavigate.mockClear();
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
  useAuthStore.setState({ user: null });
  sharedTables.useSharedTableStatus.setState({
    tables: [],
    tablesUserId: null,
  });
});
afterEach(() => jest.restoreAllMocks());

it('shows only the tables of the game chosen on the start screen', async () => {
  useGameStore.getState().createTable('Schafkopftisch', [
    { id: 'a', name: 'Anna', isLocal: true },
    { id: 'b', name: 'Max', isLocal: true },
  ]);
  useGameStore.getState().finishGameDay();
  const finished = useGameStore.getState().currentTable!;
  useGameStore.setState({
    archivedGameDays: [
      {
        ...useGameStore.getState().archivedGameDays[0],
        table: {
          ...finished,
          id: 'watten-1',
          name: 'Wattentisch',
          mode: 'watten',
        },
      },
      ...useGameStore.getState().archivedGameDays,
    ],
  });
  const names = (view: ReturnType<typeof renderer.create>) =>
    view.root
      .findByType(FlatList)
      .props.data.map((table: { name: string }) => table.name);
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<GameLobbyScreen />);
  });
  expect(names(view!)).toEqual(['Schafkopftisch']);
  await act(async () => view.unmount());

  useGameModeStore.setState({ game: 'watten' });
  await act(async () => {
    view = renderer.create(<GameLobbyScreen />);
  });
  expect(names(view!)).toEqual(['Wattentisch']);
  await act(async () => {
    view.root
      .findByProps({ accessibilityLabel: 'Neuen Tisch erstellen' })
      .props.onPress();
  });
  expect(mockNavigate).toHaveBeenCalledWith('CreateTable', { mode: 'watten' });
  await act(async () => view.unmount());
});

it('opens a real table on the web', async () => {
  useGameStore.getState().createTable('Testtisch', [
    { id: 'a', name: 'Anna', isLocal: true },
    { id: 'b', name: 'Max', isLocal: true },
  ]);
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<GameLobbyScreen />);
  });
  await act(async () => {
    view.root
      .findByProps({ accessibilityLabel: 'Testtisch öffnen' })
      .props.onPress();
  });
  expect(mockNavigate).toHaveBeenCalledWith('ActiveGame');
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Am Tisch weiterspielen' }),
  ).toHaveLength(0);
  expect(
    view.root.findAllByProps({ title: 'Am Tisch weiterspielen' }),
  ).toHaveLength(0);
  await act(async () => view.unmount());
});

function listShared(id: string, name: string) {
  useAuthStore.setState({ user: { id: 'me', user_metadata: {} } as never });
  sharedTables.useSharedTableStatus.setState({
    tablesUserId: 'me',
    tables: [
      { id, name, active: true, ownerId: 'me', version: 1, players: [] },
    ],
  });
}

it('shows that a shared table is loading until it opens', async () => {
  listShared('remote-1', 'Ferntisch');
  let finish!: () => void;
  const open = jest
    .spyOn(sharedTables, 'openSharedTable')
    .mockImplementation(() => new Promise<void>((done) => (finish = done)));
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<GameLobbyScreen />);
  });
  const row = () =>
    view.root.findByProps({ accessibilityLabel: 'Ferntisch öffnen' });
  expect(view!.root.findAllByType(ActivityIndicator)).toHaveLength(0);
  await act(async () => row().props.onPress());
  expect(row().props.accessibilityState).toEqual({ busy: true });
  expect(view!.root.findAllByType(ActivityIndicator)).toHaveLength(1);
  expect(mockNavigate).not.toHaveBeenCalled();
  // A second tap does not load it again.
  await act(async () => row().props.onPress());
  expect(open).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  expect(mockNavigate).toHaveBeenCalledWith('Settlement', {
    tableId: 'remote-1',
  });
  expect(view!.root.findAllByType(ActivityIndicator)).toHaveLength(0);
  await act(async () => view.unmount());
});

it('opens a shared table on this device without waiting for the server', async () => {
  useGameStore.getState().createTable('Unser Tisch', [
    { id: 'a', name: 'Anna', isLocal: true },
    { id: 'b', name: 'Max', isLocal: true },
  ]);
  const table = useGameStore.getState().currentTable!;
  useGameStore.setState({
    currentTable: {
      ...table,
      shared: { userId: 'me', ownerId: 'me', version: 1 } as never,
    },
  });
  listShared(table.id, 'Unser Tisch');
  const open = jest.spyOn(sharedTables, 'openSharedTable');
  const refresh = jest
    .spyOn(sharedTables, 'refreshOpenedTable')
    .mockImplementation(() => new Promise<void>(() => undefined));
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<GameLobbyScreen />);
  });
  await act(async () => {
    view.root
      .findByProps({ accessibilityLabel: 'Unser Tisch öffnen' })
      .props.onPress();
  });
  expect(mockNavigate).toHaveBeenCalledWith('ActiveGame');
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(open).not.toHaveBeenCalled();
  await act(async () => view.unmount());
});

it('opens settlement for a finished table instead of ignoring its click', async () => {
  useGameStore.getState().createTable('Abendtisch', [
    { id: 'a', name: 'Anna', isLocal: true },
    { id: 'b', name: 'Max', isLocal: true },
  ]);
  useGameStore.getState().finishGameDay();
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<GameLobbyScreen />);
  });
  await act(async () => {
    view.root
      .findByProps({ accessibilityLabel: 'Abendtisch öffnen' })
      .props.onPress();
  });
  expect(mockNavigate).toHaveBeenCalledWith('Settlement', {
    tableId: useGameStore.getState().currentTable!.id,
  });
  await act(async () => view.unmount());
});

it('shows an empty state instead of nonfunctional example tables', async () => {
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<GameLobbyScreen />);
  });
  expect(view.root.findByProps({ title: 'Noch kein Tisch' })).toBeTruthy();
  expect(view.root.findByType(FlatList).props.data).toEqual([]);
  await act(async () => view.unmount());
});

it('deletes a completed own table for good', async () => {
  useGameStore.getState().createTable('Entfernter Tisch', [
    { id: 'a', name: 'Anna', isLocal: true },
    { id: 'b', name: 'Max', isLocal: true },
  ]);
  useGameStore.getState().finishGameDay();
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<GameLobbyScreen />);
  });
  const table = view.root.findByType(FlatList).props.data[0];
  const card = view.root.findAll(
    (node: { props: { table?: { id: string }; onLeave?: unknown } }) =>
      node.props.table?.id === table.id &&
      typeof node.props.onLeave === 'function',
  )[0];
  await act(async () => card.props.onLeave(table));
  const dialog = view.root.findAll(
    (node: { props: { visible?: boolean; onConfirm?: unknown } }) =>
      node.props.visible === true && typeof node.props.onConfirm === 'function',
  )[0];
  await act(async () => {
    dialog.props.onConfirm();
    await reliableStorage.flush();
  });
  expect(view.root.findByType(FlatList).props.data).toHaveLength(0);
  await act(async () => view.unmount());
  await act(async () => {
    view = renderer.create(<GameLobbyScreen />);
  });
  expect(view.root.findByType(FlatList).props.data).toHaveLength(0);
  expect(useGameStore.getState().archivedGameDays).toHaveLength(0);
  expect(useGameStore.getState().deletedTableIds).toEqual([table.id]);
  await act(async () => view.unmount());
});

it('shows one group at a time and keeps a pin after reopening', async () => {
  const players = [
    { id: 'a', name: 'Anna', isLocal: true },
    { id: 'b', name: 'Max', isLocal: true },
  ];
  useGameStore.getState().createTable('Fertiger Abend', players);
  useGameStore.getState().finishGameDay();
  useGameStore.getState().createTable('Laufender Abend', players);
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<GameLobbyScreen />);
  });
  const rows = () =>
    view.root
      .findByType(FlatList)
      .props.data.map(
        (table: { name: string; status: string; isFavorite?: boolean }) => [
          table.name,
          table.status,
          !!table.isFavorite,
        ],
      );
  const tab = (label: string) =>
    view.root
      .findAllByProps({ accessibilityRole: 'tab', accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  // Running tables come first; the other groups wait behind their tab.
  expect(rows()).toEqual([['Laufender Abend', 'running', false]]);
  expect(tab('Laufende Tische: 1').props.accessibilityState).toEqual({
    selected: true,
  });
  expect(tab('Tische mit offenen Zahlungen: 0')).toBeTruthy();
  await act(async () => tab('Fertige Tische: 1').props.onPress());
  expect(rows()).toEqual([['Fertiger Abend', 'done', false]]);
  const finished = view.root.findByType(FlatList).props.data[0];
  const card = view.root.findAll(
    (node: { props: { table?: { id: string }; onToggleFavorite?: unknown } }) =>
      node.props.table?.id === finished.id &&
      typeof node.props.onToggleFavorite === 'function',
  )[0];
  await act(async () => {
    card.props.onToggleFavorite(finished);
    await reliableStorage.flush();
  });
  await act(async () => view.unmount());
  await act(async () => {
    view = renderer.create(<GameLobbyScreen />);
  });
  await act(async () => tab('Fertige Tische: 1').props.onPress());
  expect(rows()).toEqual([['Fertiger Abend', 'done', true]]);
  await act(async () => view.unmount());
});

it.each(['web', 'ios'] as const)(
  'asks before deleting a running table on %s',
  async (platform) => {
    jest.replaceProperty(Platform, 'OS', platform);
    useGameStore.getState().createTable('Neuer Tisch', [
      { id: 'a', name: 'Anna', isLocal: true },
      { id: 'b', name: 'Max', isLocal: true },
    ]);
    let view: ReturnType<typeof renderer.create>;
    await act(async () => {
      view = renderer.create(<GameLobbyScreen />);
    });
    const table = view.root.findByType(FlatList).props.data[0];
    expect(table.name).toBe('Neuer Tisch');
    const card = view.root.findAll(
      (node: { props: { table?: { id: string }; onLeave?: unknown } }) =>
        node.props.table?.id === table.id &&
        typeof node.props.onLeave === 'function',
    )[0];
    await act(async () => card.props.onLeave(table));
    const dialogs = view.root.findAll(
      (node: {
        props: { visible?: boolean; onConfirm?: unknown; deleting?: boolean };
      }) =>
        node.props.visible === true &&
        node.props.deleting === true &&
        typeof node.props.onConfirm === 'function',
    );
    expect(dialogs).toHaveLength(1);
    // Nothing is gone before the confirmation.
    expect(useGameStore.getState().activeGame).toBe(true);
    await act(async () => {
      await dialogs[0].props.onConfirm();
    });
    expect(useGameStore.getState().currentTable).toBeNull();
    expect(useGameStore.getState().activeGame).toBe(false);
    expect(view.root.findByType(FlatList).props.data).toHaveLength(0);
    await act(async () => view.unmount());
  },
);

it('opens an archived evening alongside a new table and updates only its payments', async () => {
  const oldPlayers = [
    { id: 'a', name: 'Anna', isLocal: true },
    { id: 'b', name: 'Max', isLocal: true },
  ];
  useGameStore.getState().createTable('Archivabend', oldPlayers);
  seedLegacyRound({
    winnerId: 'a',
    loserIds: ['b'],
    amount: 12.3,
    gameType: 'rufspiel',
  });
  useGameStore.getState().finishGameDay();
  const archived = useGameStore.getState().archivedGameDays[0];
  useGameStore.getState().createTable(
    'Aktiver Abend',
    oldPlayers.map((player) => ({ ...player, name: `Neu ${player.name}` })),
  );
  const current = useGameStore.getState().currentTable;
  let lobby: ReturnType<typeof renderer.create>;
  await act(async () => {
    lobby = renderer.create(<GameLobbyScreen />);
  });
  expect(lobby.root.findByType(FlatList).props.data).toHaveLength(1);
  // The archived evening has open payments: it waits behind its tab.
  await act(async () =>
    lobby.root
      .findAllByProps({ accessibilityRole: 'tab' })
      .find(
        (node: { props: { accessibilityLabel?: string; onPress?: unknown } }) =>
          node.props.accessibilityLabel === 'Tische mit offenen Zahlungen: 1' &&
          typeof node.props.onPress === 'function',
      )!
      .props.onPress(),
  );
  expect(lobby.root.findByType(FlatList).props.data).toHaveLength(1);
  await act(async () =>
    lobby.root
      .findByProps({ accessibilityLabel: 'Archivabend öffnen' })
      .props.onPress(),
  );
  expect(mockNavigate).toHaveBeenCalledWith('Settlement', {
    tableId: archived.table.id,
  });
  await act(async () => lobby.unmount());
  let detail: ReturnType<typeof renderer.create>;
  await act(async () => {
    detail = renderer.create(
      <SettlementScreen
        navigation={{ navigate: mockNavigate } as never}
        route={{ params: { tableId: archived.table.id } } as never}
      />,
    );
  });
  // A closed evening shows only its payments, no game list to edit.
  expect(detail.root.findAllByType(MatchHistoryCard)).toHaveLength(0);
  expect(detail.root.findByType(SettlementCard).props).toMatchObject({
    from: 'Max',
    to: 'Anna',
    isPaid: false,
  });
  await act(async () =>
    detail.root.findByType(SettlementCard).props.onMarkPaid(),
  );
  // A paid row stays in the list, ticked off.
  expect(detail.root.findByType(SettlementCard).props.isPaid).toBe(true);
  expect(useGameStore.getState().currentTable).toEqual(current);
  expect(useGameStore.getState().rounds).toEqual([]);
  await act(async () => detail.unmount());
});

it('goes back to the tables without clearing the completed evening', async () => {
  useGameStore.getState().createTable('Behalten', [
    { id: 'a', name: 'Anna', isLocal: true },
    { id: 'b', name: 'Max', isLocal: true },
  ]);
  seedLegacyRound({
    winnerId: 'a',
    loserIds: ['b'],
    amount: 10,
    gameType: 'solo',
  });
  useGameStore.getState().finishGameDay();
  const current = useGameStore.getState().currentTable;
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <SettlementScreen
        navigation={{ navigate: mockNavigate } as never}
        route={{} as never}
      />,
    );
  });
  const button = view.root
    .findAllByProps({ accessibilityLabel: 'Zur Tischübersicht' })
    .find(
      (node: { props: { onPress?: unknown } }) =>
        typeof node.props.onPress === 'function',
    )!;
  await act(async () => button.props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('AppTabs', {
    screen: 'GameLobby',
  });
  expect(useGameStore.getState().currentTable).toEqual(current);
  expect(useGameStore.getState().archivedGameDays[0].rounds).toHaveLength(1);
  await act(async () => view.unmount());
});

it('puts the saved payment plan first and expands end balances without rebuilding payments', async () => {
  useGameStore.getState().createTable('Abrechnungsprüfung', [
    { id: 'a', name: 'Anna', isLocal: true },
    { id: 'b', name: 'Simon', isLocal: true },
  ]);
  seedLegacyRound({
    winnerId: 'a',
    loserIds: ['b'],
    amount: 5,
    gameType: 'rufspiel',
  });
  useGameStore.getState().finishGameDay();
  const saved = structuredClone(useGameStore.getState().archivedGameDays[0]);
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <SettlementScreen
        navigation={{ navigate: mockNavigate } as never}
        route={{ params: { tableId: saved.table.id } } as never}
      />,
    );
  });
  expect(JSON.stringify(view.toJSON())).not.toContain('Alles bezahlt');
  const disclosure = () =>
    view.root.findByProps({ accessibilityLabel: 'Endstände anzeigen' });
  expect(disclosure().props.accessibilityState.expanded).toBe(false);
  await act(async () => disclosure().props.onPress());
  expect(disclosure().props.accessibilityState.expanded).toBe(true);
  expect(JSON.stringify(view.toJSON())).toContain('+');
  await act(async () =>
    view.root.findByType(SettlementCard).props.onMarkPaid(),
  );
  expect(JSON.stringify(view.toJSON())).toContain('Alles bezahlt');
  expect(useGameStore.getState().archivedGameDays[0].settlements).toEqual(
    saved.settlements.map((p) => ({ ...p, isPaid: true })),
  );
  await act(async () => view.unmount());
});

async function mountInterim() {
  useGameStore.getState().createTable('Laufender Abend', [
    { id: 'a', name: 'Anna', isLocal: true },
    { id: 'b', name: 'Simon', isLocal: true },
  ]);
  seedLegacyRound({
    gameType: 'rufspiel',
    winnerId: 'a',
    loserIds: ['b'],
    amount: 10,
  });
  await reliableStorage.flush();
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <SettlementScreen
        navigation={{ navigate: mockNavigate } as never}
        route={
          {
            params: { tableId: useGameStore.getState().currentTable!.id },
          } as never
        }
      />,
    );
  });
  const press = async (title: string) => {
    const node = view.root
      .findAllByType(GoldButton)
      .find((n: { props: { title: string } }) => n.props.title === title)!;
    await act(async () => node.props.onPress());
  };
  return { view: view!, press };
}
it('records partial and full payments through the live table without closing or deleting games', async () => {
  const ui = await mountInterim();
  const label = 'Simon an Anna: Zwischenzahlung erfassen';
  await act(async () =>
    ui.view.root.findByProps({ accessibilityLabel: label }).props.onPress(),
  );
  await act(async () =>
    ui.view.root
      .findByProps({ accessibilityLabel: 'Bereits bezahlter Betrag' })
      .props.onChangeText('6,00'),
  );
  await ui.press('Zwischenzahlung speichern');
  expect(useGameStore.getState().settlements[0].amount).toBe(4);
  await ui.press('Alles ausgleichen');
  expect(useGameStore.getState().currentTable!.interimPayments).toHaveLength(1);
  await ui.press('Alle Zahlungen als bezahlt erfassen');
  expect(useGameStore.getState().settlements).toEqual([]);
  expect(useGameStore.getState().activeGame).toBe(true);
  expect(useGameStore.getState().rounds).toHaveLength(1);
  expect(useGameStore.getState().currentTable!.interimPayments).toHaveLength(2);
  await act(async () => ui.view.unmount());
});
it('reads an interim amount the way it is typed and explains a refusal at the field', async () => {
  const ui = await mountInterim();
  await act(async () =>
    ui.view.root
      .findByProps({
        accessibilityLabel: 'Simon an Anna: Zwischenzahlung erfassen',
      })
      .props.onPress(),
  );
  const type = async (amount: string) =>
    act(async () =>
      ui.view.root
        .findByProps({ accessibilityLabel: 'Bereits bezahlter Betrag' })
        .props.onChangeText(amount),
    );
  const text = () =>
    ui.view.root
      .findAllByType(jest.requireActual('react-native').Text)
      .flatMap((node: { props: { children: unknown } }) =>
        [node.props.children].flat(),
      )
      .filter((child: unknown) => typeof child === 'string')
      .join(' ');
  const saveDisabled = () =>
    ui.view.root
      .findAllByType(GoldButton)
      .find(
        (n: { props: { title: string } }) =>
          n.props.title === 'Zwischenzahlung speichern',
      )!.props.disabled;

  await type('99');
  expect(text()).toContain('Höchstens 10,00 € – so viel ist noch offen.');
  expect(saveDisabled()).toBe(true);
  await type('zwei');
  expect(text()).toContain('Bitte einen Betrag wie 2,50 eingeben.');
  await type('6,- €');
  expect(text()).toContain('Wird gespeichert als 6,00 €');
  expect(saveDisabled()).toBe(false);
  await ui.press('Zwischenzahlung speichern');
  expect(useGameStore.getState().settlements[0].amount).toBe(4);
  await act(async () => ui.view.unmount());
});
it('retries a failed payment write without registering another payment', async () => {
  const ui = await mountInterim();
  await act(async () =>
    ui.view.root
      .findByProps({
        accessibilityLabel: 'Simon an Anna: Zwischenzahlung erfassen',
      })
      .props.onPress(),
  );
  const originalWrite = jest
    .mocked(AsyncStorage.setItem)
    .getMockImplementation()!;
  const failure = jest
    .spyOn(AsyncStorage, 'setItem')
    .mockImplementation(async (key, value) => {
      if (key === 'schafkopfrechner-games') throw new Error('disk full');
      return originalWrite(key, value);
    });
  await ui.press('Zwischenzahlung speichern');
  expect(JSON.stringify(ui.view.toJSON())).toContain(
    'noch nicht auf dem Gerät gesichert',
  );
  expect(useGameStore.getState().currentTable!.interimPayments).toHaveLength(1);
  failure.mockImplementation(originalWrite);
  await ui.press('Erneut auf Gerät sichern');
  expect(useGameStore.getState().currentTable!.interimPayments).toHaveLength(1);
  expect(
    JSON.parse((await AsyncStorage.getItem('schafkopfrechner-games'))!).state
      .currentTable.interimPayments,
  ).toHaveLength(1);
  await act(async () => ui.view.unmount());
});

it('leads with one create action while there is no table', async () => {
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<GameLobbyScreen />);
  });
  const createActions = () =>
    view.root.findAll(
      (node: { type: unknown; props: { accessibilityLabel?: string } }) =>
        typeof node.type === 'string' &&
        node.props.accessibilityLabel === 'Neuen Tisch erstellen',
    );

  // The empty card's button replaces the floating plus.
  const [button] = view!.root.findAllByType(GoldButton);
  expect(button.props.title).toBe('Neuer Tisch');
  expect(createActions()).toHaveLength(1);
  await act(async () => button.props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('CreateTable');

  await act(async () => view.unmount());
  useGameStore.getState().createTable('Stammtisch', [
    { id: 'a', name: 'Anna', isLocal: true },
    { id: 'b', name: 'Max', isLocal: true },
  ]);
  await act(async () => {
    view = renderer.create(<GameLobbyScreen />);
  });
  // With a table the plus is back and the empty card is gone.
  expect(
    view!.root
      .findAllByType(GoldButton)
      .some(
        (node: { props: { title: string } }) =>
          node.props.title === 'Neuer Tisch',
      ),
  ).toBe(false);
  expect(createActions().length).toBeGreaterThan(0);
});
