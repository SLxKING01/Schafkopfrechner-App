import { act } from 'react';

import { WattenGameScreen } from '../screens/app/WattenGameScreen';
import { createGameTable } from '../services/game/createTable';
import { isValidWattenRound } from '../storage/validateWatten';
import { applyWattenChange, useGameStore } from '../store/gameStore';
import { useWattenTipsStore } from '../store/wattenTipsStore';
import type { GameTable, Player } from '../types/game';
import {
  activeMarks,
  createWattenSettings,
  wattenScore,
  wattenStrokes,
} from '../utils/watten';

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
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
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

const players: Player[] = ['Anna', 'Bernd', 'Carlo', 'Dora'].map((name) => ({
  id: name.toLowerCase(),
  name,
  isLocal: true,
}));

function wattenTable(extra: Partial<GameTable> = {}): GameTable {
  const table = createGameTable({ name: 'Watten', players });
  return {
    ...table,
    mode: 'watten',
    settings: { ...table.settings, watten: createWattenSettings() },
    ...extra,
  };
}

function seed(table = wattenTable()) {
  useGameStore.setState({
    archivedGameDays: [],
    currentTable: table,
    players,
    rounds: [],
    balances: [],
    settlements: [],
    activeGame: true,
  });
}

const store = () => useGameStore.getState();
const current = () => store().currentTable?.watten?.current;

beforeEach(() => {
  navigate.mockClear();
  mockAlert.mockClear();
  useWattenTipsStore.setState({ sumPoints: true });
  seed();
});

describe('Watten im Store', () => {
  it('counts hands, takes back per pair and books the Partie as a round', () => {
    expect(
      store().startWattenPartie([
        ['anna', 'bernd'],
        ['carlo', 'dora'],
      ]),
    ).toBe(true);
    expect(store().addWattenHand(1, 3)).toBe(true);
    expect(store().addWattenHand(0, 2)).toBe(true);
    // Pair 0 cannot take back the other pair's hand.
    expect(store().undoWattenHand(0)).toBe(true);
    expect(store().undoWattenHand(0)).toBe(false);
    expect(wattenScore(current()!)).toEqual([0, 3]);
    for (const points of [5, 5]) store().addWattenHand(1, points);
    expect(store().bookWattenPartie()).toBe(true);

    const { rounds, balances, currentTable } = store();
    expect(rounds).toHaveLength(1);
    expect(rounds[0]).toMatchObject({
      gameType: 'watten',
      winnerIds: ['carlo', 'dora'],
      wattenResult: { score: [0, 13], factor: 2, reason: 'schneider' },
    });
    expect(
      Object.fromEntries(balances.map((b) => [b.playerId, b.amount])),
    ).toEqual({ anna: -1, bernd: -1, carlo: 1, dora: 1 });
    expect(currentTable?.watten?.current).toBeUndefined();
    expect(currentTable?.watten?.partien[0].roundId).toBe(rounds[0].id);
    expect(currentTable?.roundHistory?.at(-1)).toMatchObject({
      action: 'created',
      roundId: rounds[0].id,
    });
    expect(isValidWattenRound(rounds[0], currentTable!.watten!)).toBe(true);
  });

  it('keeps the Watten rules when table settings are normalized', () => {
    seed(wattenTable());
    expect(store().currentTable?.settings.watten?.targetPoints).toBe(13);
    store().updateCurrentTableSettings(store().currentTable!.settings);
    expect(store().currentTable?.settings.watten).toEqual(
      createWattenSettings(),
    );
  });

  it('refuses a running Partie as a round and drops it on request', () => {
    store().startWattenPartie([
      ['anna', 'carlo'],
      ['bernd', 'dora'],
    ]);
    store().addWattenHand(0, 4);
    expect(store().bookWattenPartie()).toBe(false);
    expect(store().discardWattenPartie()).toBe(true);
    expect(store().rounds).toHaveLength(0);
    expect(store().currentTable?.watten?.partien[0].discardedAt).toBeDefined();
    expect(store().discardWattenPartie()).toBe(false);
  });

  it('leaves Schafkopf tables, shared tables and strangers alone', () => {
    const teams: [[string, string], [string, string]] = [
      ['anna', 'bernd'],
      ['carlo', 'dora'],
    ];
    seed({ ...wattenTable(), mode: undefined });
    expect(store().startWattenPartie(teams)).toBe(false);
    seed(
      wattenTable({
        shared: {
          userId: 'u',
          version: 1,
          baseline: '',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
      }),
    );
    expect(store().startWattenPartie(teams)).toBe(false);
    seed();
    expect(
      store().startWattenPartie([
        ['anna', 'x'],
        ['carlo', 'dora'],
      ]),
    ).toBe(false);
  });
});

type Node = {
  type?: unknown;
  props: Record<string, unknown> & { testID?: string };
  findAll: (match: (node: Node) => boolean) => Node[];
};

function pressable(root: Node, testID: string) {
  const [node] = root.findAll(
    (n) => n.props.testID === testID && typeof n.props.onPress === 'function',
  );
  if (!node) throw new Error(`${testID} fehlt`);
  return node;
}

async function press(root: Node, testID: string) {
  await act(async () =>
    (pressable(root, testID).props.onPress as () => void)(),
  );
}

async function pressLabel(root: Node, label: string) {
  const [node] = root.findAll(
    (n) =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function',
  );
  if (!node) throw new Error(`${label} fehlt`);
  await act(async () => (node.props.onPress as () => void)());
}

/** The texts of a row in reading order. */
function texts(root: Node) {
  return root
    .findAll((n) => n.type === 'Text')
    .map((n) =>
      [n.props.children]
        .flat()
        .filter((c) => typeof c === 'string' || typeof c === 'number')
        .join(''),
    )
    .filter(Boolean);
}

function within(root: Node, testID: string) {
  return root.findAll((n) => n.props.testID === testID)[0];
}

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

describe('Zählansicht', () => {
  it('asks for the pairing, then each pair counts at its own end', async () => {
    const view = await renderScreen();
    const labels = view.root
      .findAll((n) => /^watten-pairing-\d$/.test(n.props.testID ?? ''))
      .map((n) => n.props.accessibilityLabel);
    expect(new Set(labels)).toEqual(
      new Set([
        'Anna · Bernd gegen Carlo · Dora',
        'Anna · Carlo gegen Bernd · Dora',
        'Anna · Dora gegen Bernd · Carlo',
      ]),
    );
    await press(view.root, 'watten-pairing-0');
    expect(current()?.teams).toEqual([
      ['anna', 'bernd'],
      ['carlo', 'dora'],
    ]);

    await press(within(view.root, 'watten-end-1'), 'watten-key-4');
    await press(within(view.root, 'watten-end-0'), 'watten-key-3');
    expect(wattenScore(current()!)).toEqual([3, 4]);

    // Double tap on the own side of the middle line books 2.
    await press(view.root, 'watten-column-0');
    await press(view.root, 'watten-column-0');
    expect(wattenScore(current()!)).toEqual([5, 4]);

    // "mehr" offers 6 to 10, then the keys go back to 2 to 5.
    const bottom = () => within(view.root, 'watten-end-1');
    await press(bottom(), 'watten-more-1');
    await press(bottom(), 'watten-key-7');
    expect(wattenScore(current()!)).toEqual([5, 11]);
    expect(bottom().findAll((n) => n.props.testID === 'watten-key-7')).toEqual(
      [],
    );

    // Each pair takes back only its own latest hand.
    await press(view.root, 'watten-undo-0');
    expect(wattenScore(current()!)).toEqual([3, 11]);
    view.unmount();
  });

  it('shows the Partie end and books it, then asks for the next pairing', async () => {
    const view = await renderScreen();
    await press(view.root, 'watten-pairing-2');
    for (const points of [5, 5, 3])
      await press(within(view.root, 'watten-end-1'), `watten-key-${points}`);
    const end = within(view.root, 'watten-partie-end');
    expect(end).toBeDefined();
    const text = end
      .findAll((n) => typeof n.props.children === 'string')
      .map((n) => n.props.children);
    expect(text).toContain('Schneider ×2');

    await press(view.root, 'watten-end-undo');
    expect(within(view.root, 'watten-partie-end')).toBeUndefined();
    await press(within(view.root, 'watten-end-1'), 'watten-key-3');
    await press(view.root, 'watten-end-book');
    expect(store().rounds).toHaveLength(1);
    expect(store().rounds[0].winnerIds).toEqual(['bernd', 'carlo']);

    // First the standings: best first, wins and what this Partie changed.
    // The pairs never changed, so each shares one line.
    // Leaders carry the trophy instead of their place.
    const standings = within(view.root, 'watten-standings');
    expect(standings).toBeDefined();
    expect(texts(within(view.root, 'watten-standing-bernd-carlo'))).toEqual([
      'Bernd',
      'Carlo',
      '1',
      'Sieg',
      '+1,00 €',
      '+1,00',
    ]);
    expect(texts(within(view.root, 'watten-standing-anna-dora'))).toEqual([
      '2',
      'Anna',
      'Dora',
      '0',
      'Siege',
      '−1,00 €',
      '−1,00',
    ]);
    await pressLabel(view.root, 'Nächste Partie');
    expect(within(view.root, 'watten-pairing')).toBeDefined();

    // The last pairing comes first and is marked; the result is shown.
    const order = view.root
      .findAll(
        (n) =>
          /^watten-pairing-\d$/.test(n.props.testID ?? '') &&
          typeof n.props.onPress === 'function',
      )
      .map((n) => n.props.testID);
    expect(order[0]).toBe('watten-pairing-2');
    expect(
      pressable(view.root, 'watten-pairing-2').props.accessibilityLabel,
    ).toBe('Anna · Dora gegen Bernd · Carlo, wie zuletzt');
    const last = within(view.root, 'watten-last-partie')
      .findAll((n) => n.type === 'Text')
      .flatMap((n) => [n.props.children].flat())
      .filter((c) => typeof c === 'string' || typeof c === 'number')
      .join('');
    expect(last).toContain('Zuletzt: Bernd · Carlo');
    expect(last).toContain('13 : 0');
    view.unmount();
  });

  it('shows the points of each game once adding up is switched off', async () => {
    const view = await renderScreen();
    await press(view.root, 'watten-pairing-0');
    for (const points of [3, 2, 4])
      await press(within(view.root, 'watten-end-1'), `watten-key-${points}`);
    const column = () => texts(within(view.root, 'watten-column-1'));
    expect(column()).toEqual(['3', '5', '9']);

    await pressLabel(view.root, 'Menü');
    const [toggle] = view.root.findAll(
      (n) =>
        n.props.accessibilityLabel === 'Punkte aufsummieren' &&
        typeof n.props.onValueChange === 'function',
    );
    expect(toggle.props.value).toBe(true);
    await act(async () =>
      (toggle.props.onValueChange as (value: boolean) => void)(false),
    );
    expect(column()).toEqual(['3', '2', '4']);
    // The total stays next to the names.
    expect(texts(within(view.root, 'watten-end-1'))).toContain('9');
    expect(wattenScore(current()!)).toEqual([0, 9]);
    view.unmount();
  });

  it('opens the standings while a Partie runs and between Partien', async () => {
    const view = await renderScreen();
    await press(view.root, 'watten-open-standings');
    const sheet = () => within(view.root, 'watten-standings-sheet');
    // Nothing booked yet: no table full of zeros.
    expect(texts(sheet())).toContain('Noch keine Partie gewertet');
    expect(texts(sheet())).toHaveLength(2);
    const close = () =>
      act(async () =>
        (
          view.root.findAll(
            (n) => n.props.visible === true && !!n.props.onClose,
          )[0].props.onClose as () => void
        )(),
      );
    await close();
    expect(sheet()).toBeUndefined();

    await press(view.root, 'watten-pairing-0');
    for (const points of [5, 5, 3])
      await press(within(view.root, 'watten-end-1'), `watten-key-${points}`);
    await press(view.root, 'watten-end-book');
    await pressLabel(view.root, 'Nächste Partie');
    await press(view.root, 'watten-pairing-0');
    await press(within(view.root, 'watten-end-0'), 'watten-key-3');

    await press(view.root, 'watten-open-standings');
    expect(texts(sheet())).toContain('nach 1 Partie');
    // No change column: nothing was booked just now.
    expect(texts(within(sheet(), 'watten-standing-carlo-dora'))).toEqual([
      'Carlo',
      'Dora',
      '1',
      'Sieg',
      '+1,00 €',
      'pro Spieler',
    ]);
    await close();
    expect(wattenScore(current()!)).toEqual([3, 0]);
    view.unmount();
  });

  it('lists every player alone once the pairs changed', async () => {
    const view = await renderScreen();
    for (const pairing of [0, 2]) {
      await press(view.root, `watten-pairing-${pairing}`);
      for (const points of [5, 5, 3])
        await press(within(view.root, 'watten-end-1'), `watten-key-${points}`);
      await press(view.root, 'watten-end-book');
      await pressLabel(view.root, 'Nächste Partie');
    }
    await press(view.root, 'watten-open-standings');
    const ids = new Set(
      within(view.root, 'watten-standings-sheet')
        .findAll((n) => /^watten-standing-/.test(n.props.testID ?? ''))
        .map((n) => n.props.testID),
    );
    // Carlo won both, Anna lost both, the others one each.
    expect([...ids]).toEqual([
      'watten-standing-carlo',
      expect.any(String),
      expect.any(String),
      'watten-standing-anna',
    ]);
    expect(texts(within(view.root, 'watten-standing-carlo'))).toEqual([
      'Carlo',
      '2',
      'Siege',
      '+2,00 €',
    ]);
    view.unmount();
  });

  it('lets each pair count even at a table saved for one person', async () => {
    seed(
      wattenTable({
        settings: {
          ...wattenTable().settings,
          watten: { ...createWattenSettings(), entry: 'single' },
        },
      }),
    );
    const view = await renderScreen();
    await press(view.root, 'watten-pairing-0');
    expect(within(view.root, 'watten-end-0')).toBeDefined();
    expect(within(view.root, 'watten-end-1')).toBeDefined();
    view.unmount();
  });

  it('asks to save or discard a half Partie when the evening ends', async () => {
    const view = await renderScreen();
    await press(view.root, 'watten-pairing-0');
    await press(within(view.root, 'watten-end-1'), 'watten-key-4');
    await press(view.root, 'watten-menu');
    const end = view.root.findAll(
      (n) =>
        n.props.accessibilityLabel === 'Abend beenden' &&
        typeof n.props.onPress === 'function',
    )[0];
    await act(async () => (end.props.onPress as () => void)());
    const [title, , buttons] = mockAlert.mock.calls[0];
    expect(title).toBe('Laufende Partie 0 : 4');
    const discard = (buttons as { text: string; onPress?: () => void }[]).find(
      (b) => b.text === 'Verwerfen',
    )!;
    const tableId = store().currentTable!.id;
    await act(async () => discard.onPress!());
    expect(navigate).toHaveBeenCalledWith('Settlement', { tableId });
    view.unmount();
  });
});

describe('Gespannt-Strich und Betrag', () => {
  const manual = () =>
    seed(
      wattenTable({
        settings: {
          ...wattenTable().settings,
          watten: { ...createWattenSettings(), tensionMark: 'manual' },
        },
      }),
    );
  const teams: [[string, string], [string, string]] = [
    ['anna', 'bernd'],
    ['carlo', 'dora'],
  ];

  it('draws the stroke by hand only in the gespannt range and takes it back first', () => {
    manual();
    store().startWattenPartie(teams);
    const mark = (team: 0 | 1) => applyWattenChange({ kind: 'mark', team });
    store().addWattenHand(0, 5);
    expect(mark(0)).toBe(false);
    store().addWattenHand(0, 5);
    store().addWattenHand(0, 2);
    expect(
      wattenStrokes(current()!, store().currentTable!.settings.watten!),
    ).toEqual([false, false]);
    expect(mark(0)).toBe(true);
    expect(mark(0)).toBe(false);
    expect(
      wattenStrokes(current()!, store().currentTable!.settings.watten!),
    ).toEqual([true, false]);
    // The back arrow removes the stroke before the points under it.
    expect(store().undoWattenHand(0)).toBe(true);
    expect(wattenScore(current()!)).toEqual([12, 0]);
    expect(activeMarks(current()!)).toHaveLength(0);
  });

  it('counts the Retourschneider by hand only from the drawn stroke', () => {
    manual();
    store().startWattenPartie(teams);
    store().addWattenHand(0, 5);
    store().addWattenHand(0, 5);
    store().addWattenHand(0, 2);
    for (const points of [5, 5, 3]) store().addWattenHand(1, points);
    store().bookWattenPartie();
    expect(store().rounds[0].wattenResult?.factor).toBe(1);

    store().startWattenPartie(teams);
    store().addWattenHand(0, 5);
    store().addWattenHand(0, 5);
    store().addWattenHand(0, 2);
    applyWattenChange({ kind: 'mark', team: 0 });
    for (const points of [5, 5, 3]) store().addWattenHand(1, points);
    store().bookWattenPartie();
    const round = store().rounds[1];
    expect(round.wattenResult).toMatchObject({
      factor: 4,
      reason: 'retourSchneider',
    });
    expect(isValidWattenRound(round, store().currentTable!.watten!)).toBe(true);
  });

  it('plays one Partie for a raised amount, then the table amount again', () => {
    expect(applyWattenChange({ kind: 'start', teams, stake: 0.4 })).toBe(false);
    expect(applyWattenChange({ kind: 'start', teams, stake: 1 })).toBe(true);
    expect(current()?.stake).toBe(1);
    store().addWattenHand(0, 5);
    for (const points of [5, 5, 3]) store().addWattenHand(1, points);
    store().bookWattenPartie();
    const round = store().rounds[0];
    // Two losers pay 1,00 € each.
    expect(round.amount).toBe(2);
    expect(round.settingsSnapshot.watten?.stakePerLoser).toBe(1);
    expect(isValidWattenRound(round, store().currentTable!.watten!)).toBe(true);
    store().startWattenPartie(teams);
    expect(current()?.stake).toBeUndefined();
  });

  it('raises the amount on the pairing page and shows the stroke button', async () => {
    manual();
    const view = await renderScreen();
    for (let i = 0; i < 5; i += 1)
      await press(within(view.root, 'watten-stake'), 'amount-increase');
    await press(view.root, 'watten-pairing-0');
    expect(current()?.stake).toBe(1);
    const bottom = () => within(view.root, 'watten-end-1');
    for (const points of [5, 5]) await press(bottom(), `watten-key-${points}`);
    expect(within(view.root, 'watten-mark-1')).toBeUndefined();
    await press(bottom(), 'watten-key-2');
    await press(view.root, 'watten-mark-1');
    expect(within(view.root, 'watten-mark-1')).toBeUndefined();
    expect(within(view.root, 'watten-stroke')).toBeDefined();
    view.unmount();
  });
});
