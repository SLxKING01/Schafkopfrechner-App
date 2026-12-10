import { act } from 'react';
import { Platform } from 'react-native';

import { createDefaultTableSettings } from '../constants/tableSettings';
import { DashboardScreen } from '../screens/app/DashboardScreen';
import { StatisticsScreen } from '../screens/app/StatisticsScreen';
import { useAuthStore } from '../store/authStore';
import { useGameModeStore } from '../store/gameModeStore';
import { useGameStore } from '../store/gameStore';
import { useMatchDayStore } from '../store/matchDayStore';
import { usePlayerStore } from '../store/playerStore';
import { seedLegacyRound } from '../testUtils/seedLegacyRound';
import type { WattenPair } from '../types/game';
import { dashboardPersonal } from '../utils/dashboardPersonal';
import { buildGameOverview } from '../utils/gameOverview';
import { createWattenSettings } from '../utils/watten';
import {
  isWattenRound,
  summarizeWatten,
  wattenTableSummary,
} from '../utils/wattenStatistics';

const renderer = jest.requireActual('react-test-renderer');
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useScrollToTop: () => undefined,
}));
jest.mock('../hooks/useReceivedInvitations', () => ({
  useReceivedInvitations: () => [],
}));
jest.mock('expo-linear-gradient', () => ({
  LinearGradient: jest.requireActual('react-native').View,
}));
jest.mock('react-native-reanimated', () =>
  jest.requireActual('react-native-reanimated/mock'),
);
jest.mock('../lib/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: {},
}));
jest.mock(
  'lucide-react-native',
  () => new Proxy({}, { get: () => jest.requireActual('react-native').View }),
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

const store = () => useGameStore.getState();
const me = 'my-account';

function partie(teams: [WattenPair, WattenPair], hands: [0 | 1, number][]) {
  expect(store().startWattenPartie(teams)).toBe(true);
  for (const [team, points] of hands) store().addWattenHand(team, points);
  expect(store().bookWattenPartie()).toBe(true);
}

/**
 * Anna (this account) plays one Schafkopf evening and three Watten Partien:
 * lost Schneider with Bernd, won with Carlo, won Retourschneider with Bernd.
 */
async function seed() {
  store().createTable(
    'Schafkopf',
    ['a', 'b', 'c', 'd'].map((id) => ({
      id,
      name: id.toUpperCase(),
      isLocal: true,
      userId: id === 'a' ? me : undefined,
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
  });
  await store().finishGameDay();
  store().createTable(
    'Watten',
    ['Anna', 'Bernd', 'Carlo', 'Dora'].map((name) => ({
      id: name.toLowerCase(),
      name,
      isLocal: true,
      userId: name === 'Anna' ? me : undefined,
    })),
    { ...createDefaultTableSettings(), watten: createWattenSettings() },
  );
  const annaBernd: [WattenPair, WattenPair] = [
    ['anna', 'bernd'],
    ['carlo', 'dora'],
  ];
  partie(annaBernd, [
    [1, 5],
    [1, 5],
    [1, 3],
  ]);
  partie(
    [
      ['anna', 'carlo'],
      ['bernd', 'dora'],
    ],
    [
      [0, 2],
      [1, 3],
      [0, 5],
      [0, 4],
      [0, 2],
    ],
  );
  partie(annaBernd, [
    [1, 5],
    [1, 5],
    [1, 2],
    [0, 5],
    [0, 5],
    [0, 3],
  ]);
}

function overview() {
  const state = store();
  return buildGameOverview({
    ...state,
    savedPlayers: [],
    matchDays: [],
    activeMatchDayId: null,
  });
}

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'web');
  useAuthStore.setState({ user: { id: me, user_metadata: {} } as never });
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
  useGameModeStore.setState({ game: 'schafkopf' });
});
afterEach(() => jest.restoreAllMocks());

it('counts Watten tables in the overview, with their hands', async () => {
  await seed();
  const data = overview();
  const watten = data.statisticsTables.find((t) => t.mode === 'watten')!;
  expect(watten.name).toBe('Watten');
  expect(watten.rounds).toHaveLength(3);
  expect(watten.rounds.map((r) => r.wattenHands?.length)).toEqual([3, 5, 6]);
  expect(data.statisticsTables.find((t) => t.name === 'Schafkopf')?.mode).toBe(
    'schafkopf',
  );
  expect(data.runningTables.map((r) => r.table.name)).toEqual(['Watten']);
  // Watten is no Schafkopf game type.
  expect(data.favoriteType).toBe('Rufspiel');
  // The personal balance holds both games: +0,20 € Schafkopf, +1,50 € Watten.
  const personal = dashboardPersonal(data.statisticsTables, me);
  expect(personal.summary.balance).toBe(170);
  expect(
    personal.entries.filter(({ round }) => isWattenRound(round)),
  ).toHaveLength(3);
});

it('sums up Partien, partners, Schneider and bids for one player', async () => {
  await seed();
  const { statisticsTables } = overview();
  const { entries } = dashboardPersonal(statisticsTables, me);
  const stats = summarizeWatten(entries, statisticsTables);
  expect(stats).toMatchObject({
    partien: 3,
    won: 2,
    lost: 1,
    balance: 150,
    schneider: { won: 0, lost: 1 },
    retourSchneider: { won: 1, lost: 0 },
    handPartien: 3,
    hands: 14,
    handsWon: 7,
    bidHands: 11,
    bidHandsWon: 5,
  });
  expect(stats.partners).toEqual([
    { id: 'name:bernd', name: 'Bernd', partien: 2, won: 1, balance: 100 },
    { id: 'name:carlo', name: 'Carlo', partien: 1, won: 1, balance: 50 },
  ]);
});

it('lists every pair of a Watten table', async () => {
  await seed();
  const table = overview().statisticsTables.find((t) => t.mode === 'watten')!;
  const stats = wattenTableSummary(table);
  expect(stats).toMatchObject({
    partien: 3,
    schneider: 1,
    retourSchneider: 1,
    hands: 14,
    bidHands: 11,
  });
  expect(
    stats.pairs.map(({ ids, partien, won, balance }) => [
      ids.join('&'),
      partien,
      won,
      balance,
    ]),
  ).toEqual([
    ['anna&bernd', 2, 1, 200],
    ['carlo&dora', 2, 1, -200],
    ['anna&carlo', 1, 1, 100],
    ['bernd&dora', 1, 0, -100],
  ]);
});

it('keeps each game to its own menu', async () => {
  await seed();
  const schafkopf = buildGameOverview(
    { ...store(), savedPlayers: [], matchDays: [], activeMatchDayId: null },
    new Date(),
    'schafkopf',
  );
  expect(schafkopf.statisticsTables.map((t) => t.name)).toEqual(['Schafkopf']);
  expect(schafkopf.runningTables).toEqual([]);
  const watten = buildGameOverview(
    { ...store(), savedPlayers: [], matchDays: [], activeMatchDayId: null },
    new Date(),
    'watten',
  );
  expect(watten.statisticsTables.map((t) => t.name)).toEqual(['Watten']);
  expect(watten.runningTables.map((r) => r.table.name)).toEqual(['Watten']);
  // The limit of running tables counts both games.
  expect(schafkopf.allRunningTables).toBe(1);
  expect(watten.allRunningTables).toBe(1);
});

it('keeps the Schafkopf statistics free of Watten and shows Watten in its own menu', async () => {
  await seed();
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<StatisticsScreen />);
  });
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  const text = () => JSON.stringify(view.toJSON());
  // The game comes from the start screen; there is no game switch.
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Spiel auswählen' }),
  ).toHaveLength(0);
  // Only the Schafkopf game: one Rufspiel, +0,20 €.
  expect(
    button('Spielbilanz im Verlauf').props.accessibilityValue.text,
  ).toContain('+0,20 €');
  expect(text()).not.toContain('Mit Partner');
  expect(
    view.root.findAllByProps({
      accessibilityHint: 'Öffnet die Details dieser Spielart',
    }).length,
  ).toBeGreaterThan(0);
  expect(text()).not.toMatch(/"Watten"/);
  // The Watten table is not offered in the Schafkopf menu.
  await act(async () => button('Auswertung auswählen').props.onPress());
  expect(
    view.root.findAllByProps({
      accessibilityLabel: 'Watten, Watten · 3 Partien',
    }),
  ).toHaveLength(0);
  await act(async () => view.unmount());

  await act(async () => useGameModeStore.setState({ game: 'watten' }));
  await act(async () => {
    view = renderer.create(<StatisticsScreen />);
  });
  expect(text()).toContain('Mit Partner');
  expect(text()).toContain('Bernd');
  expect(text()).toContain('Retourschneider');
  expect(
    button('Spielbilanz im Verlauf').props.accessibilityValue.text,
  ).toContain('+1,50 €');

  // The Watten table shows its pairs instead of the Schafkopf sections.
  await act(async () => button('Auswertung auswählen').props.onPress());
  await act(async () => button('Watten, Watten · 3 Partien').props.onPress());
  expect(text()).toContain('Paare');
  expect(text()).toContain('gewertete Partien');
  expect(text()).not.toContain('Rufspiel-Partnerschaften');
  await act(async () => view.unmount());
});

it('shows Watten right away in the Watten menu', async () => {
  await seed();
  useGameStore.setState({ archivedGameDays: [] });
  useGameModeStore.setState({ game: 'watten' });
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<StatisticsScreen />);
  });
  const text = JSON.stringify(view!.toJSON());
  expect(text).toContain('Mit Partner');
  expect(
    view!.root.findAllByProps({ accessibilityLabel: 'Spiel auswählen' }),
  ).toHaveLength(0);
  await act(async () => view!.unmount());
});

it('shows each game only its own tables on the dashboard', async () => {
  await seed();
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<DashboardScreen />);
  });
  let text = JSON.stringify(view!.toJSON());
  // The finished Schafkopf evening counts games; the Watten table is not here.
  expect(text).toContain('1 Spiel');
  expect(text).not.toContain('Partien');
  expect(text).not.toContain('Läuft gerade');
  await act(async () => view!.unmount());

  useGameModeStore.setState({ game: 'watten' });
  await act(async () => {
    view = renderer.create(<DashboardScreen />);
  });
  text = JSON.stringify(view!.toJSON());
  expect(text).toContain('3 Partien');
  expect(text).toContain('Partien gesamt');
  expect(text).not.toContain('3 Spiele');
  expect(text).not.toContain('1 Spiel');
  await act(async () => view!.unmount());
});
