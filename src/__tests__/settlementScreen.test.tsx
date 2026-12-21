import { act } from 'react';
import { Platform } from 'react-native';

import { SettlementScreen } from '../screens/app/SettlementScreen';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { seedLegacyRound } from '../testUtils/seedLegacyRound';

const renderer = jest.requireActual('react-test-renderer');
const mockJournal = { events: [] as unknown[], links: [] as unknown[] };
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
  SafeAreaInsetsContext: jest.requireActual('react').createContext(null),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../services/shared/settlementEvents', () => ({
  ...jest.requireActual('../services/shared/settlementEvents'),
  useSettlementEvents: () => ({
    events: mockJournal.events,
    links: mockJournal.links,
    busy: false,
    record: jest.fn(async () => {}),
  }),
}));
jest.mock('react-native', () => {
  const native = jest.requireActual('react-native');
  return new Proxy(native, {
    get: (target, key) => (key === 'Modal' ? target.View : target[key]),
  });
});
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
jest.mock('../components/auth/AuthBackground', () => ({
  AuthBackground: jest.requireActual('react-native').View,
}));

const me = 'acc-simon';

/** SLX01 owes Havi 25 €, Domi owes Peter 5 €; a shared table I created. */
async function mount(accounts: Record<string, string | undefined>) {
  useGameStore.getState().createTable(
    'Tisch vom 08.12.2026',
    ['SLX01', 'Havi', 'Domi', 'Peter'].map((name) => ({
      id: name.toLowerCase(),
      name,
      isLocal: true,
      userId: accounts[name],
    })),
  );
  seedLegacyRound({
    gameType: 'rufspiel',
    winnerId: 'havi',
    winnerIds: ['havi', 'peter'],
    loserIds: ['slx01', 'domi'],
    declarerId: 'havi',
    partnerId: 'peter',
    amount: 0,
  });
  await useGameStore.getState().finishGameDay();
  const day = useGameStore.getState().archivedGameDays[0];
  useGameStore.setState({
    archivedGameDays: [
      {
        ...day,
        table: {
          ...day.table,
          shared: {
            userId: me,
            ownerId: me,
            version: 1,
            baseline: '',
            updatedAt: '',
          },
        },
        settlements: [
          {
            id: 'p1',
            fromPlayerId: 'slx01',
            toPlayerId: 'havi',
            amount: 25,
            isPaid: false,
          },
          {
            id: 'p2',
            fromPlayerId: 'domi',
            toPlayerId: 'peter',
            amount: 5,
            isPaid: false,
          },
        ],
      },
    ],
  });
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <SettlementScreen
        navigation={{ navigate: jest.fn(), canGoBack: () => true } as never}
        route={{ params: { tableId: day.table.id } } as never}
      />,
    );
  });
  const text = () => JSON.stringify(view.toJSON());
  const buttons = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .filter(
        (n: { props: { onPress?: unknown } }) =>
          typeof n.props.onPress === 'function',
      );
  return { view: view!, text, buttons };
}

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'web');
  mockJournal.events = [];
  useAuthStore.setState({ user: { id: me, user_metadata: {} } as never });
  useGameStore.setState({
    archivedGameDays: [],
    currentTable: null,
    players: [],
    rounds: [],
    settlements: [],
    balances: [],
    activeGame: false,
  });
});
afterEach(() => jest.restoreAllMocks());

it('lists payments as equals while not everyone has an account', async () => {
  const ui = await mount({ SLX01: me });
  // The automatic name shows only its date, once.
  expect(ui.text()).toContain('08.12.2026');
  expect(ui.text()).not.toContain('Tisch vom');
  expect(ui.text()).not.toContain('"Abrechnung"');
  expect(ui.text()).not.toContain('zum Ausgleichen');
  expect(ui.text()).not.toContain('Du zahlst');
  expect(ui.text()).not.toContain('"Offen"');
  // As creator, I confirm for the guests on both cards.
  expect(ui.buttons('Geld erhalten')).toHaveLength(2);
  // End balances stay folded; sharing is the main action.
  expect(ui.text()).not.toContain('+25,00 €');
  expect(ui.buttons('Abrechnung teilen')).toHaveLength(1);
  await act(async () => ui.view.unmount());
});

it('puts my own payment first once everyone joined with an account', async () => {
  const ui = await mount({
    SLX01: me,
    Havi: 'acc-havi',
    Domi: 'acc-domi',
    Peter: 'acc-peter',
  });
  const t = ui.text();
  expect(t).toContain('Du zahlst Havi');
  expect(t.indexOf('Du zahlst Havi')).toBeLessThan(t.indexOf('Domi → Peter'));
  expect(ui.buttons('Als bezahlt melden')).toHaveLength(1);
  await act(async () => ui.view.unmount());
});

it('says when everything is settled', async () => {
  mockJournal.events = ['p1', 'p2'].map((id) => ({
    id: `e-${id}`,
    payment_id: id,
    action: 'confirm',
    actor_id: me,
    actor_name: 'SLX01',
    player_name: 'SLX01',
    delegated: false,
    occurred_at: '2026-12-08T20:00:00Z',
  }));
  const ui = await mount({ SLX01: me });
  expect(ui.text()).toContain('Alles bezahlt');
  expect(ui.buttons('Geld erhalten')).toHaveLength(0);
  await act(async () => ui.view.unmount());
});

it('shows how far the evening is paid and what is left', async () => {
  mockJournal.events = [
    {
      id: 'e-p2',
      payment_id: 'p2',
      action: 'confirm',
      actor_id: me,
      actor_name: 'SLX01',
      player_name: 'SLX01',
      delegated: false,
      occurred_at: '2026-12-08T20:00:00Z',
    },
  ];
  const ui = await mount({ SLX01: me });
  const progress = ui.view.root.findByProps({
    accessibilityRole: 'progressbar',
  });
  expect(progress.props.accessibilityValue).toEqual({ min: 0, max: 2, now: 1 });
  expect(ui.text()).toContain('von');
  expect(ui.text()).toContain('25,00 €');
  // The paid one stays in the list, struck through.
  expect(ui.text()).toContain('line-through');
  expect(ui.buttons('Aktuellen Tisch öffnen')).toHaveLength(0);
  expect(ui.buttons('Zur Tischübersicht')).toHaveLength(1);
  await act(async () => ui.view.unmount());
});

it('drops the progress once everything is paid', async () => {
  mockJournal.events = ['p1', 'p2'].map((id) => ({
    id: `e-${id}`,
    payment_id: id,
    action: 'confirm',
    actor_id: me,
    actor_name: 'SLX01',
    player_name: 'SLX01',
    delegated: false,
    occurred_at: '2026-12-08T20:00:00Z',
  }));
  const ui = await mount({ SLX01: me });
  expect(
    ui.view.root.findAllByProps({ accessibilityRole: 'progressbar' }),
  ).toHaveLength(0);
  await act(async () => ui.view.unmount());
});
