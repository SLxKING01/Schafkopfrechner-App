import { act } from 'react';

import { createDefaultTableSettings } from '../constants/tableSettings';
import { WattenGameScreen } from '../screens/app/WattenGameScreen';
import { useSharedConnection } from '../services/shared/sharedTables';
import { useWattenSolo } from '../services/watten/wattenActions';
import { validGameSnapshot } from '../storage/validateGameState';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { useWattenTipsStore } from '../store/wattenTipsStore';
import type { Player } from '../types/game';
import { createWattenSettings, wattenScore } from '../utils/watten';

const renderer = jest.requireActual('react-test-renderer');
const navigate = jest.fn();
const mockAlert = jest.fn();

jest.mock('../lib/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: {},
}));
jest.mock('../lib/appAlert', () => ({
  appAlert: (...args: unknown[]) => mockAlert(...args),
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: 'success' },
  ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock(
  'lucide-react-native',
  () => new Proxy({}, { get: () => jest.requireActual('react-native').View }),
);
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('../components/ui/InteractionSheet', () => ({
  InteractionSheet: ({
    visible,
    children,
  }: {
    visible: boolean;
    children: React.ReactNode;
  }) => (visible ? children : null),
}));

const people = (names: string[]): Player[] =>
  names.map((name) => ({ id: name.toLowerCase(), name, isLocal: true }));
const four = people(['Anna', 'Bernd', 'Carlo', 'Dora']);
const wattenSettings = () => ({
  ...createDefaultTableSettings(),
  watten: createWattenSettings(),
});
const store = () => useGameStore.getState();
const snapshot = () => {
  const { currentTable, players, rounds, balances, settlements, activeGame } =
    store();
  return { currentTable, players, rounds, balances, settlements, activeGame };
};

function reset() {
  useGameStore.setState({
    archivedGameDays: [],
    currentTable: null,
    players: [],
    rounds: [],
    balances: [],
    settlements: [],
    activeGame: false,
  });
}

function playPartie() {
  store().startWattenPartie([
    ['anna', 'bernd'],
    ['carlo', 'dora'],
  ]);
  for (const points of [5, 5, 3]) store().addWattenHand(1, points);
  return store().bookWattenPartie();
}

beforeEach(() => {
  navigate.mockClear();
  mockAlert.mockClear();
  reset();
});

describe('Watten-Tisch anlegen', () => {
  it('creates a Watten table with four players only', () => {
    expect(
      store().createTable('Watten', four.slice(0, 3), wattenSettings()),
    ).toBe(false);
    expect(
      store().createTable(
        'Watten',
        [...four, ...people(['Emil'])],
        wattenSettings(),
      ),
    ).toBe(false);
    expect(store().createTable('Watten', four, wattenSettings())).toBe(true);
    expect(store().currentTable).toMatchObject({
      mode: 'watten',
      watten: { partien: [] },
      settings: { watten: createWattenSettings() },
    });
    expect(validGameSnapshot(snapshot())).toBe(true);
  });

  it('refuses broken Watten rules', () => {
    expect(
      store().createTable('Watten', four, {
        ...createDefaultTableSettings(),
        watten: { ...createWattenSettings(), targetPoints: 2 },
      }),
    ).toBe(false);
  });

  it('keeps a Schafkopf table free of Watten data', () => {
    expect(store().createTable('Schafkopf', four)).toBe(true);
    expect(store().currentTable?.mode).toBeUndefined();
    expect(store().currentTable?.watten).toBeUndefined();
    expect(
      store().startWattenPartie([
        ['anna', 'bernd'],
        ['carlo', 'dora'],
      ]),
    ).toBe(false);
  });
});

describe('Gespeicherter Watten-Tisch', () => {
  beforeEach(() => {
    store().createTable('Watten', four, wattenSettings());
  });

  it('accepts booked and running Partien', () => {
    expect(playPartie()).toBe(true);
    store().startWattenPartie([
      ['anna', 'carlo'],
      ['bernd', 'dora'],
    ]);
    store().addWattenHand(0, 2);
    expect(validGameSnapshot(snapshot())).toBe(true);
  });

  it('rejects a Partie whose round is missing', () => {
    playPartie();
    expect(validGameSnapshot({ ...snapshot(), rounds: [] })).toBe(false);
  });

  it('rejects Watten rounds on a Schafkopf table', () => {
    playPartie();
    const { currentTable } = snapshot();
    expect(
      validGameSnapshot({
        ...snapshot(),
        currentTable: {
          ...currentTable!,
          mode: undefined,
          watten: undefined,
          settings: createDefaultTableSettings(),
        },
      }),
    ).toBe(false);
  });

  it('accepts booked Partien after the target was changed', () => {
    playPartie();
    const settings = store().currentTable!.settings;
    expect(
      store().updateCurrentTableSettings(
        { ...settings, watten: { ...settings.watten!, targetPoints: 15 } },
        'future',
      ),
    ).toBe(true);
    expect(store().currentTable?.settings.watten?.targetPoints).toBe(15);
    expect(validGameSnapshot(snapshot())).toBe(true);
  });

  it('keeps Schafkopf round corrections away from Partien', () => {
    playPartie();
    const roundId = store().rounds[0].id;
    expect(store().undoLastRound(roundId)).toBe(false);
    expect(store().rounds).toHaveLength(1);
  });

  it('deletes a single hand of the running Partie', () => {
    store().startWattenPartie([
      ['anna', 'bernd'],
      ['carlo', 'dora'],
    ]);
    store().addWattenHand(0, 3);
    store().addWattenHand(1, 4);
    const first = store().currentTable!.watten!.current!.hands[0].id;
    expect(store().deleteWattenHand(first)).toBe(true);
    expect(store().deleteWattenHand(first)).toBe(false);
    expect(wattenScore(store().currentTable!.watten!.current!)).toEqual([0, 4]);
  });
});

type Node = {
  props: Record<string, unknown> & { testID?: string };
  findAll: (match: (node: Node) => boolean) => Node[];
};

const byLabel = (root: Node, label: string) =>
  root.findAll(
    (n) =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function',
  )[0];
const byId = (root: Node, testID: string) =>
  root.findAll(
    (n) => n.props.testID === testID && typeof n.props.onPress === 'function',
  )[0];
function within(root: Node, testID: string) {
  return root.findAll((n) => n.props.testID === testID)[0];
}
const press = async (node: Node | undefined) => {
  if (!node) throw new Error('Element fehlt');
  await act(async () => (node.props.onPress as () => void)());
};

describe('Spielverlauf in der Zählansicht', () => {
  beforeEach(() => {
    store().createTable('Watten', four, wattenSettings());
  });

  async function renderScreen() {
    let view!: { root: Node; unmount: () => void };
    await act(async () => {
      view = renderer.create(
        <WattenGameScreen
          navigation={{ navigate } as never}
          route={{ key: 'w', name: 'WattenGame' } as never}
        />,
      );
    });
    return view;
  }

  it('lists the Partien and deletes a hand after asking', async () => {
    playPartie();
    store().startWattenPartie([
      ['anna', 'carlo'],
      ['bernd', 'dora'],
    ]);
    store().addWattenHand(0, 3);
    const handId = store().currentTable!.watten!.current!.hands[0].id;
    const view = await renderScreen();

    await press(byId(view.root, 'watten-menu'));
    await press(byLabel(view.root, 'Spielverlauf'));
    expect(
      view.root.findAll((n) => n.props.testID === 'watten-history-partie-1'),
    ).not.toHaveLength(0);

    await press(byId(view.root, `watten-history-delete-${handId}`));
    const [title, , buttons] = mockAlert.mock.calls[0];
    expect(title).toBe('Spiel löschen?');
    const remove = (buttons as { text: string; onPress?: () => void }[]).find(
      (b) => b.text === 'Löschen',
    )!;
    await act(async () => remove.onPress!());
    expect(wattenScore(store().currentTable!.watten!.current!)).toEqual([0, 0]);
    view.unmount();
  });

  it('opens the rules from the menu, also between Partien', async () => {
    const view = await renderScreen();
    await press(byId(view.root, 'watten-menu'));
    await press(byLabel(view.root, 'Regeln & Tarife'));
    expect(navigate).toHaveBeenCalledWith('EditTable');
    view.unmount();
  });
});

describe('Doppeltipp', () => {
  beforeEach(() => {
    store().createTable('Watten', four, wattenSettings());
    store().startWattenPartie([
      ['anna', 'bernd'],
      ['carlo', 'dora'],
    ]);
    useWattenTipsStore.setState({ hydrated: true, doubleTapExplained: false });
  });
  afterEach(() => jest.restoreAllMocks());

  async function renderScreen() {
    let view!: { root: Node; unmount: () => void };
    await act(async () => {
      view = renderer.create(
        <WattenGameScreen
          navigation={{ navigate } as never}
          route={{ key: 'w', name: 'WattenGame' } as never}
        />,
      );
    });
    return view;
  }
  const tip = (root: Node) =>
    root.findAll((n) => n.props.testID === 'watten-tip');

  it('explains the double tap once, then never again', async () => {
    const view = await renderScreen();
    expect(tip(view.root)).not.toHaveLength(0);
    await press(byId(view.root, 'watten-tip-done'));
    expect(tip(view.root)).toHaveLength(0);
    expect(useWattenTipsStore.getState().doubleTapExplained).toBe(true);
    view.unmount();

    const again = await renderScreen();
    expect(tip(again.root)).toHaveLength(0);
    again.unmount();
  });

  it('books 2 only for two taps close together', async () => {
    useWattenTipsStore.setState({ doubleTapExplained: true });
    let now = 10_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    const view = await renderScreen();
    const column = () => byId(view.root, 'watten-column-1');

    await press(column());
    now += 450;
    await press(column());
    expect(wattenScore(store().currentTable!.watten!.current!)).toEqual([0, 0]);

    now += 350;
    await press(column());
    expect(wattenScore(store().currentTable!.watten!.current!)).toEqual([0, 2]);
    view.unmount();
  });

  it('shows each pair its running score and the big score from the menu', async () => {
    useWattenTipsStore.setState({ doubleTapExplained: true, bigScore: false });
    store().addWattenHand(1, 2);
    store().addWattenHand(1, 3);
    store().addWattenHand(0, 4);
    const view = await renderScreen();
    expect(byId(view.root, 'watten-column-1').props.accessibilityLabel).toBe(
      'Carlo · Dora: 2, 5',
    );
    expect(
      view.root.findAll((n) => n.props.testID === 'watten-big-score'),
    ).toHaveLength(0);

    await press(byId(view.root, 'watten-menu'));
    await press(byLabel(view.root, 'Großer Spielstand'));
    const big = within(view.root, 'watten-big-score');
    const text = big
      .findAll((n) => typeof n.props.children !== 'undefined')
      .flatMap((n) => [n.props.children].flat())
      .filter((child) => typeof child === 'string' || typeof child === 'number')
      .join('');
    expect(text).toContain('4 : 5');
    expect(text).toContain('Letztes Spiel: +4 Anna · Bernd');
    expect(useWattenTipsStore.getState().bigScore).toBe(true);
    view.unmount();
  });
});

describe('Gemeinsamer Watten-Tisch in der Zählansicht', () => {
  const shared = (role: 'read' | 'write') => ({
    userId: 'me',
    ownerId: 'owner',
    role,
    version: 1,
    baseline: '',
    updatedAt: '2026-12-08T18:00:00.000Z',
  });
  beforeEach(() => {
    store().createTable('Watten', four, wattenSettings());
    store().startWattenPartie([
      ['anna', 'bernd'],
      ['carlo', 'dora'],
    ]);
    useAuthStore.setState({ user: { id: 'me' } as never });
    useWattenTipsStore.setState({ hydrated: true, doubleTapExplained: true });
    useSharedConnection.setState({ offline: false });
    useWattenSolo.setState({ tableId: null });
  });
  afterEach(() => useAuthStore.setState({ user: null }));

  async function renderScreen() {
    let view!: { root: Node; unmount: () => void };
    await act(async () => {
      view = renderer.create(
        <WattenGameScreen
          navigation={{ navigate } as never}
          route={{ key: 'w', name: 'WattenGame' } as never}
        />,
      );
    });
    return view;
  }
  const texts = (root: Node) =>
    root
      .findAll((n) => typeof n.props.children === 'string')
      .map((n) => n.props.children as string);
  const setShared = (role: 'read' | 'write') =>
    useGameStore.setState({
      currentTable: { ...store().currentTable!, shared: shared(role) },
    });

  it('shows readers the table without counting', async () => {
    setShared('read');
    const view = await renderScreen();
    expect(texts(view.root)).toContain(
      'Nur lesen: An diesem Tisch trägt ein anderes Handy ein.',
    );
    expect(
      view.root
        .findAll((n) => n.props.testID === 'watten-key-3')
        .every((n) => n.props.disabled !== false),
    ).toBe(true);
    // Only the owner ends the evening.
    await press(byId(view.root, 'watten-menu'));
    expect(byLabel(view.root, 'Abend beenden')).toBeUndefined();
    view.unmount();
  });

  it('locks counting offline and lets one phone go on alone', async () => {
    setShared('write');
    useSharedConnection.setState({ offline: true });
    const view = await renderScreen();
    expect(texts(view.root)).toContain(
      'Keine Verbindung. Am gemeinsamen Tisch kann nur mit Internet eingetragen werden.',
    );
    await press(byId(view.root, 'watten-notice-action'));
    const [title, , buttons] = mockAlert.mock.calls[0];
    expect(title).toBe('Auf diesem Handy weiterzählen?');
    const go = (buttons as { text: string; onPress?: () => void }[]).find(
      (b) => b.text === 'Weiterzählen',
    )!;
    await act(async () => go.onPress!());
    expect(useWattenSolo.getState().tableId).toBe(store().currentTable!.id);
    expect(
      texts(view.root).some((t) => t.startsWith('Ohne Internet: Nur dieses')),
    ).toBe(true);
    await press(byId(within(view.root, 'watten-end-1'), 'watten-key-3'));
    expect(wattenScore(store().currentTable!.watten!.current!)).toEqual([0, 3]);
    view.unmount();
  });
});
