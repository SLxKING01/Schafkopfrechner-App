import AsyncStorage from '@react-native-async-storage/async-storage';
import { act } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import { G } from 'react-native-svg';

import { MatchHistoryCard } from '../components/game/MatchHistoryCard';
import { RoundEntrySheet } from '../components/game/RoundEntrySheet';
import { SyncStatus } from '../components/game/SyncStatus';
import { getCurrentAppAlert, resolveAppAlert } from '../lib/appAlert';
import { ActiveGameScreen } from '../screens/app/ActiveGameScreen';
import { CreateTableScreen } from '../screens/app/CreateTableScreen';
import { EditTableScreen } from '../screens/app/EditTableScreen';
import { reliableStorage } from '../storage/reliableStorage';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { useGestureTipStore } from '../store/gestureTipStore';
import { useWattenTipsStore } from '../store/wattenTipsStore';
import { emptyTariffOptions } from '../utils/roundTariff';

const renderer = jest.requireActual('react-test-renderer');
const navigate = jest.fn();
const mockDrag = jest.fn();
function pressPlayerForEntry(
  view: ReturnType<typeof renderer.create>,
  name?: string,
) {
  const player = view.root
    .findAllByProps({
      accessibilityHint:
        'Antippen, um ein Spiel mit diesem Ansager zu erfassen. Gedrückt halten, um Spieleraktionen zu öffnen.',
    })
    .find(
      (node: { props: { onPress?: unknown; accessibilityLabel?: string } }) =>
        typeof node.props.onPress === 'function' &&
        (!name || node.props.accessibilityLabel?.startsWith(`${name},`)) &&
        !node.props.accessibilityLabel?.includes('setzt aus') &&
        !node.props.accessibilityLabel?.includes('Pausiert'),
    )!;
  player.props.onPress();
}

jest.mock('react-native-draggable-flatlist', () => {
  const React = jest.requireActual('react');
  const { FlatList } = jest.requireActual('react-native');
  return function DraggableListMock(props: {
    renderItem: (info: unknown) => React.ReactNode;
  }) {
    return React.createElement(FlatList, {
      ...props,
      renderItem: (info: Record<string, unknown>) =>
        props.renderItem({ ...info, drag: mockDrag, isActive: false }),
    });
  };
});
jest.setTimeout(30000);
jest.mock('../lib/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: {},
}));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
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
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
  SafeAreaInsetsContext: jest.requireActual('react').createContext(null),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetView: jest.requireActual('react-native').View,
  BottomSheetScrollView: jest.requireActual('react-native').ScrollView,
  BottomSheetTextInput: jest.requireActual('react-native').TextInput,
}));
jest.mock('../components/auth/AuthBackground', () => ({
  AuthBackground: jest.requireActual('react-native').View,
}));
jest.mock('../components/ui/InteractionSheet', () => ({
  InteractionSheet: ({
    visible,
    children,
  }: {
    visible: boolean;
    children: React.ReactNode;
  }) => (visible ? children : null),
}));
jest.mock('react-native', () => {
  const native = jest.requireActual('react-native');
  return new Proxy(native, {
    get: (target, key) =>
      key === 'Modal'
        ? ({
            visible,
            children,
          }: {
            visible: boolean;
            children: React.ReactNode;
          }) => (visible ? children : null)
        : target[key],
  });
});

beforeEach(() => {
  useGestureTipStore.setState({ playerGesturesKnown: false, hydrated: true });
  jest.replaceProperty(Platform, 'OS', 'web');
  navigate.mockClear();
  useGameStore.setState({
    archivedGameDays: [],
    currentTable: null,
    players: [],
    rounds: [],
    balances: [],
    settlements: [],
    activeGame: false,
  });
  useGameStore.getState().createTable('Tisch vom 26.10.2026', [
    { id: 'a', name: 'Berkay', isLocal: true },
    { id: 'b', name: 'Flo', isLocal: true },
    { id: 'c', name: 'Simon', isLocal: true },
    { id: 'd', name: 'Andi', isLocal: true },
  ]);
});
afterEach(() => jest.restoreAllMocks());

it.each(['Ab jetzt', 'Auch bisherige Spiele'])(
  'offers the explicit tariff scope %s before saving',
  async (scope) => {
    const store = useGameStore.getState();
    expect(
      store.addRound({
        gameType: 'rufspiel',
        winnerId: 'a',
        winnerIds: ['a', 'b'],
        loserIds: ['c', 'd'],
        declarerId: 'a',
        partnerId: 'b',
        amount: 0.4,
        tariffOptions: { ...emptyTariffOptions },
      }),
    ).toBe(true);
    const goBack = jest.fn();
    let view: ReturnType<typeof renderer.create>;
    await act(async () => {
      view = renderer.create(
        <EditTableScreen
          navigation={{ goBack } as never}
          route={{} as never}
        />,
      );
    });
    const editor = view.root.findAll(
      (node: {
        props: { onChange?: unknown; settings?: { games?: unknown } };
      }) =>
        typeof node.props.onChange === 'function' &&
        !!node.props.settings?.games,
    )[0];
    const settings = structuredClone(editor.props.settings);
    settings.games.rufspiel.value = 0.5;
    await act(async () => editor.props.onChange(settings));
    const press = async (label: string) =>
      act(async () => {
        view.root
          .findAllByProps({ accessibilityLabel: label })
          .find(
            (n: { props: { onPress?: unknown } }) =>
              typeof n.props.onPress === 'function',
          )!
          .props.onPress();
        await reliableStorage.flush();
      });
    await press('Regeln speichern');
    expect(useGameStore.getState().rounds[0].amount).toBe(0.4);
    await press(scope);
    expect(
      useGameStore.getState().currentTable!.settings.games.rufspiel.value,
    ).toBe(0.5);
    expect(useGameStore.getState().rounds[0].amount).toBe(
      scope === 'Ab jetzt' ? 0.4 : 1,
    );
    expect(goBack).toHaveBeenCalledTimes(1);
    await act(async () => view.unmount());
  },
);

it('keeps dragging separate from entry, knocking and player actions, preserving dealer and the accessible seat editor', async () => {
  const ui = await mountPlayerActions();
  expect(
    ui.view.root.findAllByProps({ accessibilityLabel: 'Spiel eintragen' }),
  ).toHaveLength(0);
  const list = () =>
    ui.view.root
      .findAllByProps({ testID: 'player-standings-list' })
      .find(
        (node: { props: { onDragBegin?: unknown } }) =>
          typeof node.props.onDragBegin === 'function',
      )!;
  mockDrag.mockClear();
  // Finishing the day lives in the table menu, not under the list.
  expect(
    list().props.ListFooterComponent.props.children.at(-1).props.issuesOnly,
  ).toBe(true);
  const handle = ui.view.root
    .findAllByProps({ accessibilityLabel: 'Flo verschieben' })
    .find(
      (node: { props: { onLongPress?: unknown } }) =>
        typeof node.props.onLongPress === 'function',
    )!;
  await act(async () => handle.props.onPress?.());
  expect(handle.props.onPressIn).toBeUndefined();
  expect(mockDrag).not.toHaveBeenCalled();
  await act(async () =>
    ui.view.root
      .findAllByProps({ accessibilityLabel: 'Flo verschieben' })
      .find(
        (node: { props: { onLongPress?: unknown } }) =>
          typeof node.props.onLongPress === 'function',
      )!
      .props.onLongPress(),
  );
  expect(mockDrag).toHaveBeenCalledTimes(1);
  await act(async () => list().props.onDragBegin());
  await ui.press('Flo, 0,00 €');
  expect(ui.view.root.findByType(RoundEntrySheet).props.visible).toBe(false);
  expect(ui.button('Leger Flo: 1x').props.disabled).toBe(true);
  const order = list().props.data.slice().reverse();
  await act(async () => list().props.onDragEnd({ data: order }));
  expect(useGameStore.getState().players.map((p) => p.id)).toEqual(
    order.map((p: { id: string }) => p.id),
  );
  expect(useGameStore.getState().currentTable!.dealerId).toBe('a');
  expect(useGameStore.getState().rounds).toHaveLength(0);
  await ui.press('Sitzreihenfolge ändern');
  expect(ui.button('Reihenfolge speichern')).toBeTruthy();
  await act(async () => ui.view.unmount());
});

it('disables a still-open entry when write access is revoked and keeps the draft', async () => {
  const ui = await mountPlayerActions();
  await ui.press('Berkay, 0,00 €, Geber');
  await ui.press('Spieltyp Rufspiel');
  expect(ui.view.root.findByType(RoundEntrySheet).props.visible).toBe(true);
  await act(async () => {
    useAuthStore.setState({ user: { id: 'reader' } as never });
    const table = useGameStore.getState().currentTable!;
    useGameStore.setState({
      currentTable: {
        ...table,
        shared: {
          userId: 'reader',
          ownerId: 'owner',
          role: 'read',
          version: 1,
          baseline: '{}',
          updatedAt: new Date().toISOString(),
        },
      },
    });
  });
  expect(ui.button('Runde speichern').props.disabled).toBe(true);
  expect(ui.view.root.findByType(RoundEntrySheet).props.initialDeclarerId).toBe(
    'a',
  );
  expect(useGameStore.getState().rounds).toHaveLength(0);
  await act(async () => ui.button('Tischmenü öffnen').props.onPress());
  expect(ui.button('Spieltag abschließen').props.disabled).toBe(true);
  expect(ui.button('Sitzreihenfolge ändern').props.disabled).toBe(true);
  await act(async () => ui.view.unmount());
  useAuthStore.setState({ user: null });
});

it('restores a removed round from the inline undo notice without opening an editor or duplicating the entry', async () => {
  const store = useGameStore.getState();
  expect(
    store.addRound({
      gameType: 'rufspiel',
      winnerId: 'a',
      winnerIds: ['a', 'b'],
      loserIds: ['c', 'd'],
      declarerId: 'a',
      partnerId: 'b',
      amount: 0.4,
      tariffOptions: { ...emptyTariffOptions },
    }),
  ).toBe(true);
  const original = useGameStore.getState().rounds[0];
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const press = async (label: string) =>
    act(async () =>
      view.root
        .findAllByProps({ accessibilityLabel: label })
        .find(
          (n: { props: { onPress?: unknown } }) =>
            typeof n.props.onPress === 'function',
        )!
        .props.onPress(),
    );
  await press('Tischmenü öffnen');
  await press('Letzte Runde zurücknehmen');
  await press('Runde zurücknehmen bestätigen');
  expect(useGameStore.getState().rounds).toHaveLength(0);
  await press('Gelöschtes Spiel rückgängig machen');
  expect(useGameStore.getState().rounds).toEqual([original]);
  expect(
    useGameStore.getState().currentTable!.roundHistory!.at(-1)!.action,
  ).toBe('restored');
  expect(
    view.root.findAllByProps({
      accessibilityLabel: 'Gelöschtes Spiel rückgängig machen',
    }),
  ).toHaveLength(0);
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Runde speichern' }),
  ).toHaveLength(0);
  await act(async () => view.unmount());
});

it('opens the round selected in statistics directly in the existing editor', async () => {
  useGameStore.getState().addRound({
    gameType: 'rufspiel',
    winnerId: 'a',
    winnerIds: ['a', 'b'],
    loserIds: ['c', 'd'],
    declarerId: 'a',
    partnerId: 'b',
    amount: 0.4,
    tariffOptions: { ...emptyTariffOptions },
  });
  const roundId = useGameStore.getState().rounds[0].id;
  const setParams = jest.fn();
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate, setParams } as never}
        route={{ params: { roundId } } as never}
      />,
    );
  });
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Korrektur speichern' })
      .length,
  ).toBeGreaterThan(0);
  expect(setParams).toHaveBeenCalledWith({ roundId: undefined });
  await act(async () => view.unmount());
});

it('opens the saved configuration by tapping the compact history row and updates the same round', async () => {
  useGameStore.getState().addRound({
    gameType: 'rufspiel',
    winnerId: 'a',
    winnerIds: ['a', 'b'],
    loserIds: ['c', 'd'],
    amount: 0.4,
    declarerId: 'a',
    partnerId: 'b',
    tariffOptions: { ...emptyTariffOptions },
  });
  const original = useGameStore.getState().rounds[0];
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  await act(async () => button('Verlauf Tab').props.onPress());
  const row = view.root.findByType(MatchHistoryCard);
  expect(row.props.compact).toBe(true);
  expect(row.props.winner).toBe('Berkay & Flo');
  await act(async () =>
    button('Aktionen für Eintrag 1 öffnen').props.onPress(),
  );
  await act(async () => button('Spiel bearbeiten').props.onPress());
  expect(button('Berkay gewonnen').props.accessibilityState.selected).toBe(
    true,
  );
  expect(button('Flo gewonnen').props.accessibilityState.selected).toBe(true);
  await act(async () =>
    view.root
      .findAllByProps({ accessibilityLabel: 'Schneider' })
      .find(
        (node: { props: { onValueChange?: unknown } }) =>
          typeof node.props.onValueChange === 'function',
      )!
      .props.onValueChange(true),
  );
  await act(async () => button('Korrektur speichern').props.onPress());
  const rounds = useGameStore.getState().rounds;
  expect(rounds).toHaveLength(1);
  expect(rounds[0]).toMatchObject({
    id: original.id,
    declarerId: 'a',
    partnerId: 'b',
    tariffOptions: { schneider: true },
  });
  expect(rounds[0].amount).toBeGreaterThan(original.amount);
  expect(
    useGameStore.getState().balances.find(({ playerId }) => playerId === 'a')
      ?.amount,
  ).toBe(rounds[0].amount / 2);
  await act(async () =>
    button('Spieländerung rückgängig machen').props.onPress(),
  );
  expect(useGameStore.getState().rounds[0]).toMatchObject(original);
  expect(useGameStore.getState().rounds).toHaveLength(1);
  await act(async () => view.unmount());
});

it('offers undo after a new player entry and only retries persistence after an undo write failure', async () => {
  const ui = await mountPlayerActions();
  await ui.press('Berkay, 0,00 €, Geber');
  await ui.press('Spieltyp Solo');
  await ui.press('Runde speichern');
  expect(useGameStore.getState().rounds).toHaveLength(1);
  const confirmation = jest
    .spyOn(reliableStorage, 'confirmWrite')
    .mockResolvedValueOnce(false)
    .mockResolvedValue(true);
  await ui.press('Spieleingabe rückgängig machen');
  expect(useGameStore.getState().rounds).toHaveLength(0);
  const history = structuredClone(
    useGameStore.getState().currentTable!.roundHistory,
  );
  expect(
    ui.view.root
      .findAllByType(Text)
      .map((node: { props: { children?: unknown } }) => node.props.children)
      .flat()
      .filter((value: unknown) => typeof value === 'string')
      .join(' '),
  ).toContain('Rücknahme noch nicht auf dem Gerät gespeichert');
  await ui.press('Spieleingabe rückgängig machen');
  expect(useGameStore.getState().currentTable!.roundHistory).toEqual(history);
  expect(
    ui.view.root.findAllByProps({
      accessibilityLabel: 'Spieleingabe rückgängig machen',
    }),
  ).toHaveLength(0);
  confirmation.mockRestore();
  await act(async () => ui.view.unmount());
});

it('does not delete a newer round through an already open confirmation', async () => {
  const ui = await mountPlayerActions();
  const input = {
    gameType: 'solo' as const,
    winnerId: 'a',
    winnerIds: ['a'],
    loserIds: ['b', 'c', 'd'],
    amount: 1.5,
    tariffOptions: { ...emptyTariffOptions },
  };
  await act(async () => {
    expect(useGameStore.getState().addRound(input)).toBe(true);
  });
  await ui.press('Tischmenü öffnen');
  await ui.press('Letzte Runde zurücknehmen');
  await act(async () => {
    expect(useGameStore.getState().addRound(input)).toBe(true);
  });
  const before = structuredClone(useGameStore.getState().rounds);
  await ui.press('Runde zurücknehmen bestätigen');
  expect(useGameStore.getState().rounds).toEqual(before);
  expect(
    ui.view.root
      .findAllByType(Text)
      .map((node: { props: { children?: unknown } }) => node.props.children)
      .flat()
      .filter((value: unknown) => typeof value === 'string')
      .join(' '),
  ).toContain('Die letzte Runde wurde inzwischen geändert');
  await act(async () => ui.view.unmount());
});

it('hides routine local and cloud save information but keeps cloud errors visible', async () => {
  jest.spyOn(reliableStorage, 'confirmWrite').mockResolvedValue(true);
  const previousUser = useAuthStore.getState().user;
  useAuthStore.setState({ user: { id: 'status-user' } as never });
  useGameStore.setState({
    syncError: null,
    syncing: false,
    isOffline: false,
    lastSyncedAt: '2026-10-29T12:00:00Z',
  });
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<SyncStatus />);
  });
  expect(view.toJSON()).toBeNull();
  await act(async () => useGameStore.setState({ syncError: 'Offline' }));
  expect(JSON.stringify(view.toJSON())).toContain(
    'Cloud-Abgleich fehlgeschlagen',
  );
  expect(JSON.stringify(view.toJSON())).not.toContain('Letzter Cloud-Abgleich');
  await act(async () => view.unmount());
  useAuthStore.setState({ user: previousUser });
  useGameStore.setState({ syncError: null });
});

it('shows a cloud problem as a gold dot at the title', async () => {
  jest.spyOn(reliableStorage, 'confirmWrite').mockResolvedValue(true);
  const previousUser = useAuthStore.getState().user;
  useAuthStore.setState({ user: { id: 'status-user' } as never });
  useGameStore.setState({ syncError: null });
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<SyncStatus dot />);
  });
  expect(view.toJSON()).toBeNull();
  await act(async () => useGameStore.setState({ syncError: 'Offline' }));
  const dot = view.root.findByProps({
    accessibilityLabel: 'Cloud-Abgleich fehlgeschlagen',
  });
  expect(JSON.stringify(view.toJSON())).not.toContain('Offline');
  await act(async () => dot.props.onPress());
  expect(getCurrentAppAlert()?.title).toBe('Cloud-Abgleich fehlgeschlagen');
  resolveAppAlert(getCurrentAppAlert()!.id);
  await act(async () => view.unmount());
  useAuthStore.setState({ user: previousUser });
  useGameStore.setState({ syncError: null });
});

it('lets all four deposit Stock and pays it to the two selected Sauspiel winners', async () => {
  const settings = structuredClone(
    useGameStore.getState().currentTable!.settings,
  );
  settings.games.stock.enabled = true;
  settings.games.stock.value = 0.5;
  useGameStore.getState().updateCurrentTableSettings(settings);
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  await act(async () => pressPlayerForEntry(view));
  await act(async () => button('Spieltyp Stock').props.onPress());
  expect(
    view.root.findAllByProps({
      accessibilityLabel: 'Berkay als Gewinner auswählen',
    }),
  ).toHaveLength(0);
  expect(button('Runde speichern').props.disabled).toBe(false);
  await act(async () => button('Runde speichern').props.onPress());
  expect(useGameStore.getState().rounds[0]).toMatchObject({
    stockAction: 'deposit',
    amount: 2,
  });
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Stock: 2,00 €' }).length,
  ).toBeGreaterThan(0);
  await act(async () => pressPlayerForEntry(view));
  await act(async () => button('Spieltyp Rufspiel').props.onPress());
  await act(async () => button('Berkay gewonnen').props.onPress());
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Stock auszahlen' }),
  ).toHaveLength(0);
  await act(async () => button('Flo gewonnen').props.onPress());
  await act(async () => button('Runde speichern').props.onPress());
  expect(useGameStore.getState().rounds[1].stockAction).toBe('payout');
  expect(useGameStore.getState().rounds[1].winnerIds).toEqual(['a', 'b']);
  expect(useGameStore.getState().rounds[1].declarerId).toBe('a');
  expect(useGameStore.getState().rounds[1].partnerId).toBe('b');
  expect(
    useGameStore.getState().balances.map((balance) => balance.amount),
  ).toEqual([0.7, 0.7, -0.7, -0.7]);
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Stock: 0,00 €' }).length,
  ).toBeGreaterThan(0);
  await act(async () => view.unmount());
});

it.each([
  ['web', 'refund'],
  ['web', 'carry'],
  ['ios', 'refund'],
  ['ios', 'carry'],
] as const)(
  'offers a funded Stock resolution on %s and opens the original table settlement for %s',
  async (platform, resolution) => {
    jest.replaceProperty(Platform, 'OS', platform);
    const settings = structuredClone(
      useGameStore.getState().currentTable!.settings,
    );
    settings.games.stock.enabled = true;
    settings.games.stock.value = 0.5;
    useGameStore.getState().updateCurrentTableSettings(settings);
    useGameStore.getState().addRound({
      winnerId: '',
      winnerIds: [],
      loserIds: ['a', 'b', 'c', 'd'],
      amount: 2,
      gameType: 'stock',
      stockAction: 'deposit',
    });
    const originalId = useGameStore.getState().currentTable!.id;
    let view: ReturnType<typeof renderer.create>;
    await act(async () => {
      view = renderer.create(
        <ActiveGameScreen
          navigation={{ navigate } as never}
          route={{} as never}
        />,
      );
    });
    const press = (label: string) =>
      view.root
        .findAllByProps({ accessibilityLabel: label })
        .find(
          (node: { props: { onPress?: unknown } }) =>
            typeof node.props.onPress === 'function',
        )!
        .props.onPress();
    await act(async () => press('Tischmenü öffnen'));
    await act(async () => press('Spieltag abschließen'));
    expect(useGameStore.getState().activeGame).toBe(true);
    // The choice is rendered in-app, so it also works on the web where
    // Alert.alert does nothing.
    expect(
      view.root.findAllByProps({ accessibilityLabel: 'Stock verteilen' })
        .length,
    ).toBeGreaterThan(0);
    expect(
      view.root.findAllByProps({ accessibilityLabel: 'Stock übernehmen' })
        .length,
    ).toBeGreaterThan(0);
    expect(
      view.root.findAllByProps({ accessibilityLabel: 'Abschluss abbrechen' })
        .length,
    ).toBeGreaterThan(0);
    await act(async () =>
      press(resolution === 'refund' ? 'Stock verteilen' : 'Stock übernehmen'),
    );
    expect(navigate).toHaveBeenCalledWith('Settlement', {
      tableId: originalId,
    });
    expect(useGameStore.getState().activeGame).toBe(resolution === 'carry');
    await act(async () => view.unmount());
  },
);

it('finishes the day from the table menu', async () => {
  const originalId = useGameStore.getState().currentTable!.id;
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const press = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!
      .props.onPress();
  await act(async () => press('Tischmenü öffnen'));
  await act(async () => press('Spieltag abschließen'));
  expect(useGameStore.getState().activeGame).toBe(true);
  await act(async () => press('Abschließen'));
  expect(useGameStore.getState().activeGame).toBe(false);
  expect(navigate).toHaveBeenCalledWith('Settlement', { tableId: originalId });
  await act(async () => view.unmount());
});

it('shows the exact balance gap instead of a payment plan', async () => {
  expect(
    useGameStore.getState().addRound({
      gameType: 'custom',
      winnerId: '',
      winnerIds: [],
      loserIds: [],
      amount: 1.5,
      customAmounts: [
        { playerId: 'a', amount: 1.5 },
        { playerId: 'b', amount: -1.5 },
      ],
    }),
  ).toBe(true);
  // Simulate a corrupted saved/synced booking that no longer sums to zero.
  useGameStore.setState((state) => ({
    rounds: state.rounds.map((round) =>
      round.gameType === 'custom'
        ? {
            ...round,
            customAmounts: [
              { playerId: 'a', amount: 1.5 },
              { playerId: 'b', amount: -1.2 },
            ],
          }
        : round,
    ),
  }));
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  await act(async () =>
    view.root
      .findAllByProps({ accessibilityLabel: 'Tischmenü öffnen' })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!
      .props.onPress(),
  );
  await act(async () =>
    view.root
      .findAllByProps({ accessibilityLabel: 'Spieltag abschließen' })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!
      .props.onPress(),
  );
  // Confirm the safety question first.
  await act(async () =>
    view.root
      .findAllByProps({ accessibilityLabel: 'Abschließen' })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!
      .props.onPress(),
  );
  expect(useGameStore.getState().activeGame).toBe(true);
  expect(navigate).not.toHaveBeenCalledWith('Settlement', expect.anything());
  const texts = view.root
    .findAllByType(Text)
    .map((node: { props: { children?: unknown } }) =>
      [node.props.children].flat().join(''),
    );
  expect(texts).toContain('Abschluss nicht möglich');
  expect(texts.some((text: string) => text.includes('+0,30 €'))).toBe(true);
  await act(async () => view.unmount());
});

it('records Ramsch with a Jungfrau and restricts its bonus controls', async () => {
  const settings = structuredClone(
    useGameStore.getState().currentTable!.settings,
  );
  settings.games.ramsch.enabled = true;
  useGameStore.getState().updateCurrentTableSettings(settings);
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  await act(async () => pressPlayerForEntry(view, 'Andi'));
  await act(async () => button('Spieltyp Ramsch').props.onPress());
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Laufende erhöhen' }),
  ).toHaveLength(0);
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Schneider' }),
  ).toHaveLength(0);
  await act(async () => button('Andi verloren').props.onPress());
  await act(async () => button('Jungfrauen erhöhen').props.onPress());
  await act(async () => button('Runde speichern').props.onPress());
  expect(useGameStore.getState().rounds[0]).toMatchObject({
    gameType: 'ramsch',
    amount: 1.2,
    tariffOptions: { jungfrauen: 1 },
  });
  expect(useGameStore.getState().balances.map(({ amount }) => amount)).toEqual([
    0.4, 0.4, 0.4, -1.2,
  ]);
  await act(async () => view.unmount());
});

it('allows one Leger per player and combines four players into a 16x factor', async () => {
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  const kpi = (factor: number) =>
    expect(
      view.root.findAllByProps({
        accessibilityLabel: `Gesamtmultiplikator: ${factor}x`,
      }).length,
    ).toBeGreaterThan(0);
  kpi(1);
  // Help for the first game and the gestures shows until a round is saved.
  const lobbyText = () =>
    view.root
      .findAllByType(jest.requireActual('react-native').Text)
      .flatMap((node: { props: { children: unknown } }) =>
        [node.props.children].flat(),
      )
      .filter((child: unknown) => typeof child === 'string')
      .join(' ');
  expect(lobbyText()).toContain('Erstes Spiel eintragen:');
  expect(lobbyText()).toContain('Spieler gedrückt halten für Aktionen');
  expect(
    view.root
      .findAllByType(G)
      .filter(
        (node: { props: { testID?: string } }) =>
          node.props.testID === 'dealer-acorn',
      ),
  ).toHaveLength(1);
  expect(
    view.root
      .findAllByType(G)
      .filter(
        (node: { props: { testID?: string } }) =>
          node.props.testID === 'covered-cards',
      ),
  ).toHaveLength(3);
  for (const [name, factor] of [
    ['Berkay', 2],
    ['Flo', 4],
    ['Simon', 8],
    ['Andi', 16],
  ] as const) {
    await act(async () => button(`Leger ${name}: 1x`).props.onPress());
    expect(button(`Leger ${name}: 2x`)).toBeTruthy();
    kpi(factor);
  }
  // A second tap removes a player's contribution instead of doubling it again.
  await act(async () => button('Leger Berkay: 2x').props.onPress());
  expect(button('Leger Berkay: 1x')).toBeTruthy();
  kpi(8);
  for (const name of ['Flo', 'Simon', 'Andi']) {
    await act(async () => button(`Leger ${name}: 2x`).props.onPress());
  }
  kpi(1);
  expect(navigate).not.toHaveBeenCalled();
  await act(async () => button('Leger Berkay: 1x').props.onPress());
  await act(async () => pressPlayerForEntry(view));
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Spieltyp Geier' }),
  ).toHaveLength(0);
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Runde speichern' }),
  ).toHaveLength(0);
  await act(async () => button('Spieltyp Rufspiel').props.onPress());
  expect(
    view.root
      .findAllByType(jest.requireActual('react-native').Text)
      .some((node: { props: { children: unknown } }) =>
        [node.props.children]
          .flat()
          .some((child) => typeof child === 'string' && child === ' Leger'),
      ),
  ).toBe(true);
  await act(async () => button('Berkay gewonnen').props.onPress());
  await act(async () => button('Simon gewonnen').props.onPress());
  await act(async () => button('Runde speichern').props.onPress());
  expect(useGameStore.getState().rounds).toHaveLength(1);
  expect(useGameStore.getState().rounds[0].amount).toBe(0.8);
  expect(lobbyText()).not.toContain('Erstes Spiel eintragen:');
  expect(lobbyText()).not.toContain('Griff gedrückt halten');
  expect(button('Leger Berkay: 1x')).toBeTruthy();
  kpi(1);
  expect(
    view.root
      .findAllByType(G)
      .filter(
        (node: { props: { testID?: string } }) =>
          node.props.testID === 'dealer-acorn',
      ),
  ).toHaveLength(1);
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Flo, -0,40 €, Geber' })
      .length,
  ).toBeGreaterThan(0);
  await act(async () => view.unmount());
});

it('keeps table settings reachable through the menu', async () => {
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  await act(async () => button('Tischmenü öffnen').props.onPress());
  await act(async () => button('Tisch bearbeiten').props.onPress());
  expect(navigate).toHaveBeenCalledWith('EditTable');
  await act(async () => view.unmount());
});

it('edits seats without changing the current dealer and cancels draft changes', async () => {
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  await act(async () => button('Sitzreihenfolge ändern').props.onPress());
  await act(async () => button('Flo nach unten').props.onPress());
  await act(async () => button('Reihenfolge speichern').props.onPress());
  expect(useGameStore.getState().players.map(({ name }) => name)).toEqual([
    'Berkay',
    'Simon',
    'Flo',
    'Andi',
  ]);
  expect(useGameStore.getState().currentTable?.dealerId).toBe('a');
  await act(async () => button('Sitzreihenfolge ändern').props.onPress());
  await act(async () => button('Simon nach unten').props.onPress());
  await act(async () => button('Reihenfolge abbrechen').props.onPress());
  expect(useGameStore.getState().players.map(({ name }) => name)).toEqual([
    'Berkay',
    'Simon',
    'Flo',
    'Andi',
  ]);
  await act(async () => view.unmount());
});

it('keeps scrolling and explicit seat editing available alongside held-name actions', async () => {
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  const name = button('Berkay, 0,00 €, Geber');
  await act(async () => name.props.onLongPress());
  expect(useGameStore.getState().players.map(({ id }) => id)).toEqual([
    'a',
    'b',
    'c',
    'd',
  ]);
  expect(button('Berkay als Geber auswählen').props.disabled).toBe(true);
  await act(async () => button('Spieleraktionen abbrechen').props.onPress());
  await act(async () => button('Sitzreihenfolge ändern').props.onPress());
  await act(async () => button('Berkay nach unten').props.onPress());
  await act(async () => button('Reihenfolge speichern').props.onPress());
  expect(useGameStore.getState().players.map(({ id }) => id)).toEqual([
    'b',
    'a',
    'c',
    'd',
  ]);
  expect(useGameStore.getState().currentTable?.dealerId).toBe('a');
  expect(
    view.root.findByProps({ testID: 'player-standings-list' }).props
      .scrollEnabled,
  ).toBe(true);
  await act(async () => button('Leger Berkay: 1x').props.onPress());
  expect(useGameStore.getState().currentTable?.placedLegerPlayerIds).toEqual([
    'a',
  ]);
  await act(async () => view.unmount());
});

it('keeps the native player list bounded and restores its scroll position across tabs', async () => {
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const list = view.root.findByProps({ testID: 'player-standings-list' });
  expect(StyleSheet.flatten(list.props.style).flex).toBe(1);
  expect(list.props.scrollEnabled).toBe(true);
  expect(list.props.data).toHaveLength(4);
  await act(async () => list.props.onScrollOffsetChange(120));
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  await act(async () => button('Verlauf Tab').props.onPress());
  await act(async () => button('Spieler Tab').props.onPress());
  expect(
    view.root.findByProps({ testID: 'player-standings-list' }).props
      .contentOffset,
  ).toEqual({ x: 0, y: 120 });
  await act(async () => view.unmount());
});

it.each([false, true])(
  'closes table creation safely with a back history of %s',
  async (hasHistory) => {
    const goBack = jest.fn();
    const navigation = { navigate, canGoBack: () => hasHistory, goBack };
    let view: ReturnType<typeof renderer.create>;
    await act(async () => {
      view = renderer.create(
        <CreateTableScreen
          navigation={navigation as never}
          route={{} as never}
        />,
      );
    });
    for (const label of ['Neuer Tisch schließen', 'Abbrechen']) {
      const button = view.root
        .findAllByProps({ accessibilityLabel: label })
        .find(
          (node: { props: { onPress?: unknown } }) =>
            typeof node.props.onPress === 'function',
        )!;
      await act(async () => button.props.onPress());
    }
    if (hasHistory) {
      expect(goBack).toHaveBeenCalledTimes(2);
      expect(navigate).not.toHaveBeenCalled();
    } else {
      expect(goBack).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith('AppTabs', { screen: 'GameLobby' });
    }
    await act(async () => view.unmount());
  },
);

it('starts a new table from a finished table as template', async () => {
  await act(async () => useGameStore.getState().finishGameDay());
  const template = useGameStore.getState().archivedGameDays[0].table;
  const replace = jest.fn();
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <CreateTableScreen
        navigation={{ navigate, replace, canGoBack: () => true } as never}
        route={{ params: { templateTableId: template.id } } as never}
      />,
    );
  });
  const rendered = JSON.stringify(view!.toJSON());
  for (const name of ['Berkay', 'Flo', 'Simon', 'Andi'])
    expect(rendered).toContain(name);
  expect(rendered).toContain('Vorlage');
  const start = view!.root
    .findAllByProps({ accessibilityLabel: 'Tisch starten' })
    .find(
      (node: { props: { onPress?: unknown } }) =>
        typeof node.props.onPress === 'function',
    )!;
  await act(async () => start.props.onPress());
  expect(replace).toHaveBeenCalledWith('ActiveGame');
  const state = useGameStore.getState();
  expect(state.currentTable?.id).not.toBe(template.id);
  expect(state.players.map((player) => player.name)).toEqual(
    expect.arrayContaining(['Berkay', 'Flo', 'Simon', 'Andi']),
  );
  expect(state.currentTable?.settings).toEqual(template.settings);
  await act(async () => view!.unmount());
});

it('fixes the game to Watten and keeps how the points are shown', async () => {
  useWattenTipsStore.setState({ sumPoints: true });
  await act(async () => useGameStore.getState().finishGameDay());
  const replace = jest.fn();
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <CreateTableScreen
        navigation={{ navigate, replace, canGoBack: () => true } as never}
        route={{ params: { mode: 'watten' } } as never}
      />,
    );
  });
  const pressable = (label: string) =>
    view!.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      );
  // No switching between Schafkopf and Watten here.
  expect(pressable('Schafkopf')).toBeUndefined();
  expect(pressable('Watten')).toBeUndefined();

  for (const name of ['Anna', 'Bernd', 'Carlo']) {
    const input = view!.root.findByProps({ accessibilityLabel: 'Spielername' });
    await act(async () => input.props.onChangeText(name));
    await act(async () =>
      pressable('Spielplatz am Tisch hinzufügen')!.props.onPress(),
    );
  }
  const toggle = view!.root
    .findAllByProps({ accessibilityLabel: 'Punkte aufsummieren' })
    .find(
      (node: { props: { onValueChange?: unknown } }) =>
        typeof node.props.onValueChange === 'function',
    );
  expect(toggle.props.value).toBe(true);
  await act(async () => toggle.props.onValueChange(false));
  // Leaving the form without a table would change nothing.
  expect(useWattenTipsStore.getState().sumPoints).toBe(true);
  await act(async () => pressable('Tisch starten')!.props.onPress());
  expect(useWattenTipsStore.getState().sumPoints).toBe(false);
  expect(replace).toHaveBeenCalledWith('WattenGame');
  expect(useGameStore.getState().currentTable?.mode).toBe('watten');
  await act(async () => view!.unmount());
});

it.each([false, true])(
  'applies Turbo Ramsch to saved amounts, with Leger=%s',
  async (withLeger) => {
    let view: ReturnType<typeof renderer.create>;
    await act(async () => {
      view = renderer.create(
        <ActiveGameScreen
          navigation={{ navigate } as never}
          route={{} as never}
        />,
      );
    });
    const button = (label: string) =>
      view.root
        .findAllByProps({ accessibilityLabel: label })
        .find(
          (node: { props: { onPress?: unknown } }) =>
            typeof node.props.onPress === 'function',
        )!;
    const turboSwitch = () =>
      view.root
        .findAllByProps({ accessibilityLabel: 'Turbo Ramsch' })
        .find(
          (node: { props: { onValueChange?: unknown } }) =>
            typeof node.props.onValueChange === 'function',
        )!;
    expect(turboSwitch().props.value).toBe(false);
    if (withLeger)
      await act(async () => button('Leger Berkay: 1x').props.onPress());
    await act(async () => turboSwitch().props.onValueChange(true));
    expect(useGameStore.getState().currentTable?.turboRamschEnabled).toBe(true);
    expect(
      view.root.findAllByProps({
        accessibilityLabel: `Gesamtmultiplikator: ${withLeger ? 4 : 2}x`,
      }).length,
    ).toBeGreaterThan(0);
    await act(async () => turboSwitch().props.onValueChange(false));
    expect(
      view.root.findAllByProps({
        accessibilityLabel: `Gesamtmultiplikator: ${withLeger ? 2 : 1}x`,
      }).length,
    ).toBeGreaterThan(0);
    await act(async () => turboSwitch().props.onValueChange(true));
    await act(async () => pressPlayerForEntry(view));
    expect(
      view.root.findAllByProps({ accessibilityLabel: 'Spieltyp Geier' }),
    ).toHaveLength(0);
    expect(
      view.root.findAllByProps({ accessibilityLabel: 'Runde speichern' }),
    ).toHaveLength(0);
    await act(async () => button('Spieltyp Rufspiel').props.onPress());
    await act(async () => button('Berkay gewonnen').props.onPress());
    await act(async () => button('Simon gewonnen').props.onPress());
    await act(async () => button('Runde speichern').props.onPress());
    expect(useGameStore.getState().rounds[0].amount).toBe(
      withLeger ? 1.6 : 0.8,
    );
    expect(useGameStore.getState().currentTable?.turboRamschEnabled).toBe(true);
    await act(async () => view.unmount());
  },
);

it('opens the exact newly closed table rather than a previously viewed archive', async () => {
  const tableId = useGameStore.getState().currentTable!.id;
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  await act(async () =>
    view.root
      .findAllByProps({ accessibilityLabel: 'Tischmenü öffnen' })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!
      .props.onPress(),
  );
  const button = view.root
    .findAllByProps({ accessibilityLabel: 'Spieltag abschließen' })
    .find(
      (node: { props: { onPress?: unknown } }) =>
        typeof node.props.onPress === 'function',
    )!;
  await act(async () => button.props.onPress());
  expect(navigate).not.toHaveBeenCalledWith('Settlement', { tableId });
  await act(async () =>
    view.root
      .findAllByProps({ accessibilityLabel: 'Abschließen' })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!
      .props.onPress(),
  );
  expect(navigate).toHaveBeenCalledWith('Settlement', { tableId });
  expect(
    useGameStore
      .getState()
      .archivedGameDays.some(({ table }) => table.id === tableId),
  ).toBe(true);
  await act(async () => view.unmount());
});

it.each(['web', 'ios'] as const)(
  'keeps Leger when the table screen is reopened on %s',
  async (platform) => {
    jest.replaceProperty(Platform, 'OS', platform);
    let view: ReturnType<typeof renderer.create>;
    const render = () => (
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />
    );
    await act(async () => {
      view = renderer.create(render());
    });
    const coin = view.root
      .findAllByProps({ accessibilityLabel: 'Leger Berkay: 1x' })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
    await act(async () => coin.props.onPress());
    await act(async () => view.unmount());
    await act(async () => {
      view = renderer.create(render());
    });
    expect(
      view.root.findAllByProps({ accessibilityLabel: 'Leger Berkay: 2x' })
        .length,
    ).toBeGreaterThan(0);
    expect(
      view.root.findAllByProps({
        accessibilityLabel: 'Gesamtmultiplikator: 2x',
      }).length,
    ).toBeGreaterThan(0);
    await act(async () => view.unmount());
  },
);

it('calculates a selected Solo with configured bonuses and saves its three opponent shares', async () => {
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  await act(async () => pressPlayerForEntry(view));
  await act(async () => button('Spieltyp Solo').props.onPress());
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Gesamtgewinn manuell' }),
  ).toHaveLength(0);
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Kontra / Re erhöhen' }),
  ).toHaveLength(0);
  expect(button('Runde speichern').props.disabled).toBe(false);
  await act(async () => button('Alleinspieler Berkay').props.onPress());
  await act(async () => button('Alleinspieler gewonnen').props.onPress());
  expect(button('Runde speichern').props.disabled).toBe(false);
  await act(async () => button('Laufende erhöhen').props.onPress());
  await act(async () =>
    view.root
      .findAllByProps({ accessibilityLabel: 'Schwarz' })
      .find(
        (node: { props: { onValueChange?: unknown } }) =>
          typeof node.props.onValueChange === 'function',
      )!
      .props.onValueChange(true),
  );
  await act(async () => button('Runde speichern').props.onPress());
  const round = useGameStore.getState().rounds[0];
  // (Solo 0.50 + Laufende 0.30 + Schneider 0.10 + Schwarz 0.10) * 3.
  expect(round.amount).toBe(3);
  expect(round.gameType).toBe('solo');
  expect(round.tariffOptions).toMatchObject({ laufende: 3, schwarz: true });
  expect(
    useGameStore.getState().balances.map((balance) => balance.amount),
  ).toEqual([3, -1, -1, -1]);
  await act(async () => view.unmount());
});

it('opens quick entry for a tapped player while keeping coins and long press independent', async () => {
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  await act(async () => button('Leger Flo: 1x').props.onPress());
  expect(view.root.findByType(RoundEntrySheet).props.visible).toBe(false);
  const player = button('Berkay, 0,00 €, Geber');
  await act(async () => {
    player.props.onPressIn();
    player.props.onLongPress();
    player.props.onPress();
  });
  expect(view.root.findByType(RoundEntrySheet).props.visible).toBe(false);
  await act(async () => button('Spieleraktionen abbrechen').props.onPress());
  await act(async () => {
    player.props.onPressIn();
    player.props.onPress();
  });
  expect(view.root.findByType(RoundEntrySheet).props.visible).toBe(true);
  expect(view.root.findByType(RoundEntrySheet).props.initialDeclarerId).toBe(
    'a',
  );
  expect(useGameStore.getState().rounds).toHaveLength(0);
  await act(async () => view.unmount());
});
it('shows a stored caller on compact history rows and labels missing legacy data as unknown', async () => {
  useGameStore.getState().addRound({
    gameType: 'solo',
    winnerId: 'b',
    winnerIds: ['b', 'c', 'd'],
    loserIds: ['a'],
    amount: 1.5,
    declarerId: 'a',
  });
  useGameStore.getState().addRound({
    gameType: 'rufspiel',
    winnerId: 'a',
    winnerIds: ['a', 'b'],
    loserIds: ['c', 'd'],
    amount: 0.4,
  });
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  await act(async () =>
    view.root
      .findAllByProps({ accessibilityLabel: 'Verlauf Tab' })
      .find(
        (n: { props: { onPress?: unknown } }) =>
          typeof n.props.onPress === 'function',
      )!
      .props.onPress(),
  );
  const rows = view.root.findAllByType(MatchHistoryCard);
  expect(
    rows.map((r: { props: { details: string } }) => r.props.details),
  ).toEqual(['Ansager: unbekannt', 'Ansager: Berkay']);
  expect(
    view.root.findAllByProps({ children: 'Ans. Berkay' }).length,
  ).toBeGreaterThan(0);
  await act(async () => view.unmount());
});

async function mountPlayerActions() {
  await reliableStorage.flush();
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  const press = async (label: string) => {
    await act(async () => button(label).props.onPress());
  };
  const longPressFlo = async () => {
    const player = button('Flo, 0,00 €');
    await act(async () => {
      player.props.onPressIn();
      player.props.onLongPress();
      player.props.onPress();
    });
  };
  return { view: view!, button, press, longPressFlo };
}
it('requires an explicit player action to switch the dealer after long press and preserves knocking', async () => {
  const ui = await mountPlayerActions();
  await ui.press('Leger Andi: 1x');
  await ui.longPressFlo();
  expect(useGameStore.getState().currentTable!.dealerId).toBe('a');
  expect(ui.view.root.findByType(RoundEntrySheet).props.visible).toBe(false);
  await ui.press('Flo als Geber auswählen');
  expect(useGameStore.getState().currentTable!.dealerId).toBe('b');
  expect(useGameStore.getState().currentTable!.placedLegerPlayerIds).toEqual([
    'd',
  ]);
  expect(ui.button('Flo, 0,00 €, Geber')).toBeTruthy();
  expect(ui.button('Berkay, 0,00 €')).toBeTruthy();
  expect(useGameStore.getState().rounds).toHaveLength(0);
  await act(async () => ui.view.unmount());
});
it('provides player actions through the table menu without long press and can cancel without changing the dealer', async () => {
  const ui = await mountPlayerActions();
  await ui.press('Tischmenü öffnen');
  await ui.press('Spieleraktionen öffnen');
  await ui.press('Aktionen für Simon');
  await ui.press('Spieleraktionen schließen');
  expect(useGameStore.getState().currentTable!.dealerId).toBe('a');
  await ui.press('Tischmenü öffnen');
  await ui.press('Spieleraktionen öffnen');
  await ui.press('Aktionen für Simon');
  await ui.press('Simon als Geber auswählen');
  expect(useGameStore.getState().currentTable!.dealerId).toBe('c');
  await act(async () => ui.view.unmount());
});
it('keeps a failed dealer write visible and retries the same choice', async () => {
  const ui = await mountPlayerActions();
  await ui.longPressFlo();
  const originalWrite = jest
    .mocked(AsyncStorage.setItem)
    .getMockImplementation()!;
  const failure = jest
    .spyOn(AsyncStorage, 'setItem')
    .mockImplementation(async (key, value) => {
      if (key === 'schafkopfrechner-games') throw new Error('disk full');
      return originalWrite(key, value);
    });
  await ui.press('Flo als Geber auswählen');
  expect(ui.button('Geberauswahl erneut sichern')).toBeTruthy();
  expect(ui.view.root.findByType(RoundEntrySheet).props.visible).toBe(false);
  failure.mockImplementation(originalWrite);
  await ui.press('Geberauswahl erneut sichern');
  expect(
    JSON.parse((await AsyncStorage.getItem('schafkopfrechner-games'))!).state
      .currentTable.dealerId,
  ).toBe('b');
  expect(useGameStore.getState().rounds).toEqual([]);
  await act(async () => ui.view.unmount());
});

it('shows custom signed amounts in history and opens the same custom entry for correction', async () => {
  expect(
    useGameStore.getState().addRound({
      gameType: 'custom',
      winnerId: '',
      winnerIds: [],
      loserIds: [],
      amount: 5,
      customAmounts: [
        { playerId: 'a', amount: 5 },
        { playerId: 'b', amount: -3 },
        { playerId: 'c', amount: -2 },
        { playerId: 'd', amount: 0 },
      ],
    }),
  ).toBe(true);
  const original = useGameStore.getState().rounds[0];
  const ui = await mountPlayerActions();
  await ui.press('Verlauf Tab');
  const card = ui.view.root.findByType(MatchHistoryCard);
  expect(card.props.gameType).toBe('Eigenes Spiel');
  expect(card.props.customAmounts).toEqual([
    { name: 'Berkay', amount: 5 },
    { name: 'Flo', amount: -3 },
    { name: 'Simon', amount: -2 },
    { name: 'Andi', amount: 0 },
  ]);
  expect(card.props.details).toBeUndefined();
  await ui.press('Aktionen für Eintrag 1 öffnen');
  await ui.press('Spiel bearbeiten');
  expect(ui.view.root.findByType(RoundEntrySheet).props.editingRound.id).toBe(
    original.id,
  );
  expect(ui.button('Flo Minus').props.accessibilityState.selected).toBe(true);
  await act(async () => ui.view.unmount());
});

it('pauses and reactivates through the centered player menu while keeping its balance and blocking quick entry', async () => {
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (n: { props: { onPress?: unknown } }) =>
          typeof n.props.onPress === 'function',
      )!;
  const row = () =>
    view.root.findAll(
      (n: { props: { accessibilityLabel?: string; onLongPress?: unknown } }) =>
        n.props.accessibilityLabel?.startsWith('Berkay, ') &&
        typeof n.props.onLongPress === 'function',
    )[0];
  await act(async () => row().props.onLongPress());
  await act(async () => button('Berkay pausieren').props.onPress());
  expect(useGameStore.getState().players[0].isPaused).toBe(true);
  expect(useGameStore.getState().currentTable?.dealerId).toBe('b');
  expect(
    view.root.findAllByProps({
      children: 'Mindestens vier aktive Spieler erforderlich',
    }).length,
  ).toBeGreaterThan(0);
  await act(async () => row().props.onPress());
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Spieltyp Rufspiel' }),
  ).toHaveLength(0);
  await act(async () => row().props.onLongPress());
  expect(button('Berkay als Geber auswählen')).toBeUndefined();
  await act(async () => button('Berkay wieder aktivieren').props.onPress());
  expect(useGameStore.getState().players[0].isPaused).toBe(false);
  expect(useGameStore.getState().players.map((p) => p.id)).toEqual([
    'a',
    'b',
    'c',
    'd',
  ]);
  await act(async () => view.unmount());
});

it('automatically doubles stock for a lost calling party and shows the movement in history', async () => {
  const store = useGameStore.getState();
  const settings = structuredClone(store.currentTable!.settings);
  settings.games.stock.enabled = true;
  settings.games.stock.value = 0.2;
  store.updateCurrentTableSettings(settings);
  expect(
    store.addRound({
      gameType: 'stock',
      winnerId: '',
      winnerIds: [],
      loserIds: ['a', 'b', 'c', 'd'],
      amount: 0.8,
      stockAction: 'deposit',
    }),
  ).toBe(true);
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <ActiveGameScreen
        navigation={{ navigate } as never}
        route={{} as never}
      />,
    );
  });
  const press = async (label: string) =>
    act(async () =>
      view.root
        .findAllByProps({ accessibilityLabel: label })
        .find(
          (n: { props: { onPress?: unknown } }) =>
            typeof n.props.onPress === 'function',
        )!
        .props.onPress(),
    );
  await act(async () => pressPlayerForEntry(view));
  await press('Spieltyp Rufspiel');
  await press('Berkay verloren');
  await press('Flo verloren');
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Stock auszahlen' }),
  ).toHaveLength(0);
  await press('Runde speichern');
  expect(useGameStore.getState().rounds[1]).toMatchObject({
    stockAction: 'double',
    stockBeforeCents: 80,
    stockAfterCents: 160,
  });
  await press('Verlauf Tab');
  expect(
    view.root
      .findAllByType(MatchHistoryCard)
      .some((n: { props: { stockMovement?: string } }) =>
        n.props.stockMovement?.includes('verdoppelt'),
      ),
  ).toBe(true);
  await act(async () => view.unmount());
});

it('locks Neuer Tisch at five open tables until one is finished here', async () => {
  const seats = [
    { id: 'a', name: 'Berkay', isLocal: true },
    { id: 'b', name: 'Flo', isLocal: true },
  ];
  // The table from beforeEach plus four more: the Schafkopf limit.
  for (const name of ['Zwei', 'Drei', 'Vier', 'Fünf'])
    await act(async () => {
      useGameStore.getState().createTable(name, seats);
    });
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <CreateTableScreen
        navigation={{ navigate, canGoBack: () => true } as never}
        route={{} as never}
      />,
    );
  });
  const labels = () =>
    view!.root
      .findAll(
        (node: { props: { accessibilityLabel?: string; onPress?: unknown } }) =>
          typeof node.props.accessibilityLabel === 'string' &&
          typeof node.props.onPress === 'function',
      )
      .map(
        (node: { props: { accessibilityLabel: string } }) =>
          node.props.accessibilityLabel,
      );
  expect(JSON.stringify(view!.toJSON())).toContain('Schon 5 Tische offen');
  expect(labels()).toContain('Zurück');
  expect(labels()).not.toContain('Tisch starten');
  expect(labels()).toContain('Zwei abschließen');

  const finish = view!.root
    .findAllByProps({ accessibilityLabel: 'Zwei abschließen' })
    .find(
      (node: { props: { onPress?: unknown } }) =>
        typeof node.props.onPress === 'function',
    )!;
  await act(async () => finish.props.onPress());
  // Asked first; nothing is finished yet.
  const alert = getCurrentAppAlert()!;
  expect(alert.title).toBe('Tisch abschließen?');
  expect(useGameStore.getState().archivedGameDays).toHaveLength(4);
  await act(async () => {
    resolveAppAlert(
      alert.id,
      alert.buttons.find((button) => button.text === 'Abschließen'),
    );
  });
  // Back to the form right away.
  expect(labels()).toContain('Tisch starten');
  expect(JSON.stringify(view!.toJSON())).not.toContain('Schon 5 Tische offen');
  const finished = [
    useGameStore.getState().currentTable,
    ...useGameStore.getState().archivedGameDays.map((day) => day.table),
  ].find((table) => table?.name === 'Zwei');
  expect(finished?.isActive).toBe(false);
  await act(async () => view!.unmount());
});
