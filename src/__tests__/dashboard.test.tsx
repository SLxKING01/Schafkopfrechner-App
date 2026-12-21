import { act } from 'react';
import { Platform } from 'react-native';

import { StatAction } from '../components/statistics/StatisticsPanels';
import { DashboardScreen } from '../screens/app/DashboardScreen';
import { StatisticsScreen } from '../screens/app/StatisticsScreen';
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
  useScrollToTop: () => undefined,
}));
let mockInvitations: unknown[] = [];
jest.mock('../hooks/useReceivedInvitations', () => ({
  useReceivedInvitations: () => mockInvitations,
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
  mockInvitations = [];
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

it('offers only personal and table scopes, then shows player statistics inside the table', async () => {
  useAuthStore.setState({
    user: { id: 'my-account', user_metadata: {} } as never,
  });
  useGameStore.getState().createTable('Anderer Tisch', [
    { id: 'c', name: 'C', isLocal: false, userId: 'account-c' },
    { id: 'e', name: 'E', isLocal: true },
  ]);
  seedLegacyRound({
    gameType: 'rufspiel',
    winnerId: 'c',
    loserIds: ['e'],
    amount: 1,
  });
  await useGameStore.getState().finishGameDay();
  useGameStore.getState().createTable(
    'Statistiktisch',
    ['a', 'b', 'c', 'd'].map((id) => ({
      id,
      name: id.toUpperCase(),
      isLocal: true,
      userId: id === 'a' ? 'my-account' : id === 'c' ? 'account-c' : undefined,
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
    declarerId: 'b',
    partnerId: 'a',
    amount: 0.8,
    suit: 'gras',
  });
  const first = useGameStore.getState().rounds[0];
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<StatisticsScreen />);
  });
  const action = (title: string) =>
    view.root
      .findAllByType(StatAction)
      .find(
        (node: { props: { children: unknown } }) =>
          node.props.children === title,
      )!;
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  expect(button('Auswertung auswählen').props.accessibilityValue.text).toBe(
    'Mein Spiel',
  );
  // A single day shows no curve and no best or worst day.
  expect(button('Spielbilanz im Verlauf')).toBeUndefined();
  expect(
    view.root.findAllByProps({
      accessibilityLabel: 'Letzter Spieltag: −0,20 €',
    }).length,
  ).toBeGreaterThan(0);
  // Game types are a plain list; each opens its own detail page.
  expect(JSON.stringify(view.toJSON())).not.toContain('Weitere Kennzahlen');
  expect(JSON.stringify(view.toJSON())).not.toContain('Schlechtester Tag');
  const rufspiel = view.root
    .findAllByProps({ accessibilityHint: 'Öffnet die Details dieser Spielart' })
    .find(
      (node: { props: { onPress?: unknown } }) =>
        typeof node.props.onPress === 'function',
    )!;
  expect(rufspiel.props.accessibilityLabel).toMatch(/^Rufspiel, 2 Spiele/);
  await act(async () => rufspiel.props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('StatisticsGameType', {
    gameType: 'rufspiel',
    period: 'month',
  });
  await act(async () => button('Nach Spielposition').props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('StatisticsPositions', {
    period: 'month',
  });
  await act(async () => button('Zeitraum auswählen').props.onPress());
  await act(async () => button('Gesamter Zeitraum').props.onPress());
  expect(button('Zeitraum auswählen').props.accessibilityValue.text).toBe(
    'Gesamter Zeitraum',
  );
  await act(async () => button('Auswertung auswählen').props.onPress());
  expect(
    button('Mein Spiel, Meine Spiele über alle zugeordneten Tische'),
  ).toBeTruthy();
  expect(button('Gesamt, Spiele über alle Tische')).toBeUndefined();
  expect(button('C, Statistiktisch')).toBeUndefined();
  expect(button('Statistik für C')).toBeUndefined();
  await act(async () => button('Statistiktisch, 2 Spiele').props.onPress());
  // The table view shows the whole table only; no per-player switch.
  expect(button('Statistik für C')).toBeUndefined();
  expect(JSON.stringify(view.toJSON())).not.toContain(
    'Tischstatistik separat öffnen',
  );
  // The period only applies to the personal view.
  expect(button('Zeitraum auswählen')).toBeUndefined();
  expect(JSON.stringify(view.toJSON())).toContain('Rangliste');
  expect(button('Partnerschaft A und B öffnen')).toBeUndefined();
  await act(async () => button('Rufspiel-Partnerschaften').props.onPress());
  await act(async () => button('Partnerschaft A und B öffnen').props.onPress());
  expect(JSON.stringify(view.toJSON())).toContain(
    'Gemeinsame Spiele nach Farbe',
  );
  await act(async () => button('Vorherige Runde im Trend').props.onPress());
  await act(async () => action('Ausgewähltes Spiel öffnen').props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('ActiveGame', {
    roundId: first.id,
  });
  await act(async () => useGameStore.getState().finishGameDay());
  await act(async () => action('Ausgewähltes Spiel öffnen').props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('Settlement', {
    tableId: useGameStore.getState().archivedGameDays[0].table.id,
    roundId: first.id,
  });
  await act(async () => view.unmount());
});
function table(accountId?: string) {
  useGameStore.getState().createTable('Echter Tisch', [
    { id: 'a', name: 'Anna', isLocal: true, userId: accountId },
    { id: 'b', name: 'Ben', isLocal: true },
  ]);
  seedLegacyRound({
    winnerId: 'a',
    loserIds: ['b'],
    amount: 1.2,
    gameType: 'rufspiel',
  });
}
async function mountDashboard() {
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<DashboardScreen />);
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
  return { view: view!, button, press };
}
it('shows incoming table invitations and opens the invitations page', async () => {
  mockInvitations = [
    {
      id: 'inv-1',
      tableName: 'Stammtisch Freitag',
      playerName: 'Sepp',
      sender: { displayName: 'Anna' },
    },
  ];
  const ui = await mountDashboard();
  expect(JSON.stringify(ui.view.toJSON())).toContain('Anna lädt dich ein');
  await ui.press('Einladung von Anna zu Stammtisch Freitag ansehen');
  expect(mockNavigate).toHaveBeenCalledWith('TableInvitations');
  await act(async () => ui.view.unmount());
});
it('keeps an empty guest dashboard focused on sign-in, a new table and the table tab', async () => {
  const ui = await mountDashboard();
  expect(ui.button('Gesamtbilanz: –')).toBeTruthy();
  expect(ui.button('Spiele gesamt: –')).toBeTruthy();
  expect(ui.button('Gewinnquote: –')).toBeTruthy();
  await ui.press('Anmelden');
  expect(mockNavigate).toHaveBeenCalledWith('Login');
  await ui.press('Neuer Tisch');
  expect(mockNavigate).toHaveBeenCalledWith('CreateTable');
  expect(JSON.stringify(ui.view.toJSON())).not.toContain('Letzte Tische');
  expect(JSON.stringify(ui.view.toJSON())).not.toContain('Schnellzugriff');
  expect(JSON.stringify(ui.view.toJSON())).not.toContain('Letzte Spiele');
  expect(
    ui.view.root.findAllByProps({
      accessibilityLabel: 'Offene Abrechnungen öffnen',
    }),
  ).toHaveLength(0);
  await ui.press('Alle Tische ansehen');
  expect(mockNavigate).toHaveBeenCalledWith('AppTabs', { screen: 'GameLobby' });
  await act(async () => ui.view.unmount());
});
it('automatically uses the authenticated account and keeps its totals through archive and payment updates', async () => {
  useAuthStore.setState({
    user: { id: 'account-anna', user_metadata: { username: 'Anna' } } as never,
  });
  table('account-anna');
  const ui = await mountDashboard();
  expect(
    ui.view.root.findAllByProps({
      accessibilityLabel: 'Spielerzuordnung ändern',
    }),
  ).toHaveLength(0);
  expect(
    ui.view.root.findAllByProps({
      accessibilityLabel: 'Fehlende Spieler zuordnen',
    }),
  ).toHaveLength(0);
  expect(ui.button('Gesamtbilanz: +1,20 €')).toBeTruthy();
  expect(ui.button('Spiele gesamt: 1')).toBeTruthy();
  expect(ui.button('Gewinnquote: 100\u00a0%')).toBeTruthy();
  await ui.press('Alle Tische ansehen');
  expect(mockNavigate).toHaveBeenCalledWith('AppTabs', { screen: 'GameLobby' });
  await act(async () => useGameStore.getState().finishGameDay());
  const archived = useGameStore.getState().archivedGameDays[0];
  expect(ui.button('Gesamtbilanz: +1,20 €')).toBeTruthy();
  // The open row names the table and what this account still gets.
  const open = JSON.stringify(ui.view.toJSON());
  expect(open).toContain('Echter Tisch');
  expect(open).toContain('1 Zahlung offen');
  expect(open).toContain('Du bekommst noch 1,20 €');
  await ui.press('Offene Abrechnungen öffnen');
  expect(mockNavigate).toHaveBeenCalledWith('Settlement', {
    tableId: archived.table.id,
  });
  await act(async () =>
    useGameStore
      .getState()
      .markSettlementPaid(archived.settlements[0].id, true, archived.table.id),
  );
  expect(
    ui.view.root.findAllByProps({
      accessibilityLabel: 'Offene Abrechnungen öffnen',
    }),
  ).toHaveLength(0);
  expect(ui.button('Gesamtbilanz: +1,20 €')).toBeTruthy();
  await act(async () => ui.view.unmount());
});
it('counts unpaid tables rather than transfer rows and offers each table when several remain open', async () => {
  for (const name of ['Erster Tisch', 'Zweiter Tisch']) {
    useGameStore.getState().createTable(
      name,
      ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, isLocal: true })),
    );
    seedLegacyRound({
      gameType: 'solo',
      winnerId: 'a',
      loserIds: ['b', 'c', 'd'],
      amount: 1.5,
    });
    await useGameStore.getState().finishGameDay();
  }
  const ui = await mountDashboard();
  expect(JSON.stringify(ui.view.toJSON())).toContain('2 Tische noch offen');
  // Guests see the open payments, never a personal amount.
  expect(JSON.stringify(ui.view.toJSON())).toContain('6 Zahlungen offen');
  expect(JSON.stringify(ui.view.toJSON())).not.toContain('Du bekommst');
  expect(JSON.stringify(ui.view.toJSON())).not.toContain('Du zahlst');
  await ui.press('Offene Abrechnungen öffnen');
  await ui.press('Abrechnung Erster Tisch öffnen');
  expect(mockNavigate).toHaveBeenCalledWith('Settlement', {
    tableId: useGameStore
      .getState()
      .archivedGameDays.find((day) => day.table.name === 'Erster Tisch')!.table
      .id,
  });
  await act(async () => ui.view.unmount());
});
it('offers to continue the running table and still start another one', async () => {
  table();
  const ui = await mountDashboard();
  expect(JSON.stringify(ui.view.toJSON())).toContain('Laufende Tische');
  await ui.press('Neuer Tisch');
  expect(mockNavigate).toHaveBeenCalledWith('CreateTable');
  await ui.press('Weiterspielen an Echter Tisch');
  expect(mockNavigate).toHaveBeenCalledWith('ActiveGame');
  await ui.press('Alle Tische ansehen');
  expect(mockNavigate).toHaveBeenCalledWith('AppTabs', { screen: 'GameLobby' });
  await ui.press('Alle Tische ansehen');
  expect(mockNavigate).toHaveBeenCalledWith('AppTabs', { screen: 'GameLobby' });
  await ui.press('Profil öffnen');
  expect(mockNavigate).toHaveBeenCalledWith('AppTabs', { screen: 'Profile' });
  await act(async () => ui.view.unmount());
});
it('lists parked running tables without counting them as open payments', async () => {
  const players = ['a', 'b', 'c', 'd'].map((id) => ({
    id,
    name: id,
    isLocal: true,
  }));
  useGameStore.getState().createTable('Erster Tisch', players);
  seedLegacyRound({
    gameType: 'solo',
    winnerId: 'a',
    loserIds: ['b', 'c', 'd'],
    amount: 1.5,
  });
  const first = useGameStore.getState().currentTable!.id;
  useGameStore.getState().createTable('Zweiter Tisch', players);
  const ui = await mountDashboard();
  const text = JSON.stringify(ui.view.toJSON());
  expect(text).toContain('Laufende Tische');
  expect(text).not.toContain('Tische noch offen');
  expect(text).not.toContain('Tisch noch offen');
  await ui.press('Weiterspielen an Erster Tisch');
  expect(useGameStore.getState().currentTable?.id).toBe(first);
  expect(mockNavigate).toHaveBeenCalledWith('ActiveGame', undefined);
  await act(async () => ui.view.unmount());
});
it('excludes old guest games without an account link instead of guessing from names', async () => {
  useAuthStore.setState({
    user: { id: 'account-anna', user_metadata: { username: 'Anna' } } as never,
  });
  usePlayerStore.setState({
    players: [
      { id: 'a', name: 'Anna' },
      { id: 'b', name: 'Ben' },
    ],
  });
  useMatchDayStore.setState({
    matchDays: [
      {
        id: 'old',
        name: 'Alt',
        createdAt: new Date().toISOString(),
        isActive: true,
        isClosed: false,
      },
    ],
    activeMatchDayId: 'old',
  });
  useGameStore.getState().addGame({
    winnerId: 'a',
    loserIds: ['b'],
    amount: 1,
    gameTypeId: 'solo',
    options: {} as never,
  });
  const ui = await mountDashboard();
  expect(ui.button('Gesamtbilanz: 0,00 €')).toBeTruthy();
  await ui.press('Spiele gesamt: 0');
  expect(mockNavigate).toHaveBeenCalledWith('AppTabs', {
    screen: 'Statistics',
  });
  await act(async () => ui.view.unmount());
});
it('uses the signed-in account and ignores old manual guest assignments', async () => {
  useAuthStore.setState({
    user: { id: 'account-anna', user_metadata: { username: 'Anna' } } as never,
  });
  table('account-anna');
  useDashboardIdentityStore
    .getState()
    .select('guest', `table:${useGameStore.getState().currentTable!.id}`, 'a');
  const ui = await mountDashboard();
  expect(ui.button('Gesamtbilanz: +1,20 €')).toBeTruthy();
  await act(async () =>
    useAuthStore.setState({
      user: {
        id: 'different',
        user_metadata: {},
        email: 'other@example.test',
      } as never,
    }),
  );
  expect(ui.button('Gesamtbilanz: 0,00 €')).toBeTruthy();
  await act(async () => useAuthStore.setState({ user: null }));
  expect(ui.button('Gesamtbilanz: –')).toBeTruthy();
  await act(async () => ui.view.unmount());
});
it('uses the same account-based personal totals in dashboard and player statistics', async () => {
  useAuthStore.setState({
    user: { id: 'account-anna', user_metadata: { username: 'Anna' } } as never,
  });
  table('account-anna');
  await useGameStore.getState().finishGameDay();
  table('account-anna');
  const ui = await mountDashboard();
  expect(ui.button('Gesamtbilanz: +2,40 €')).toBeTruthy();
  expect(ui.button('Spiele gesamt: 2')).toBeTruthy();
  let stats: ReturnType<typeof renderer.create>;
  await act(async () => {
    stats = renderer.create(<StatisticsScreen />);
  });
  const rendered = JSON.stringify(stats.toJSON());
  expect(rendered).toContain('+2,40 €');
  expect(rendered).toContain('Mein Spiel');
  await act(async () => {
    ui.view.unmount();
    stats.unmount();
  });
});

it.each([
  { username: 'Karl', display_name: 'Anderer Name' },
  { display_name: 'Karl' },
])(
  'uses the account name for the greeting without falling back to the email address',
  async (metadata) => {
    useAuthStore.setState({
      user: {
        id: 'account-karl',
        email: 'nicht-der-name@example.com',
        user_metadata: metadata,
      } as never,
    });
    const ui = await mountDashboard();
    const rendered = JSON.stringify(ui.view.toJSON());
    expect(rendered).toContain('Karl');
    expect(rendered).not.toContain('nicht-der-name');
    expect(rendered).not.toContain('Anderer Name');
    await act(async () => ui.view.unmount());
  },
);
it('shows running shared tables of the chosen game, even before they are opened here', async () => {
  useGameStore.getState().createTable(
    'Nur im Tischreiter',
    ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, isLocal: true })),
  );
  const state = useGameStore.getState();
  useAuthStore.setState({
    user: { id: 'account-karl', user_metadata: { username: 'Karl' } } as never,
  });
  useSharedTableStatus.setState({
    tablesUserId: 'account-karl',
    tables: [
      {
        id: 'shared-table',
        version: 1,
        name: 'Gemeinsamer Tisch',
        players: state.players,
        active: true,
      },
      {
        id: 'shared-watten',
        version: 1,
        name: 'Watten am Stammtisch',
        players: state.players,
        active: true,
        mode: 'watten',
      },
    ],
  });
  const ui = await mountDashboard();
  const rendered = JSON.stringify(ui.view.toJSON());
  expect(rendered).toContain('Nur im Tischreiter');
  expect(rendered).toContain('Gemeinsamer Tisch');
  expect(rendered).not.toContain('Watten am Stammtisch');
  expect(rendered).not.toContain('Tisch erstellen');
  expect(ui.button('Alle Tische ansehen')).toBeTruthy();
  await act(async () => ui.view.unmount());
});

it('lists recently finished tables with their payment state', async () => {
  for (const name of ['Erster Tisch', 'Zweiter Tisch']) {
    useGameStore.getState().createTable(
      name,
      ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, isLocal: true })),
    );
    seedLegacyRound({
      gameType: 'solo',
      winnerId: 'a',
      loserIds: ['b', 'c', 'd'],
      amount: 1.5,
    });
    await useGameStore.getState().finishGameDay();
  }
  const ui = await mountDashboard();
  const rendered = JSON.stringify(ui.view.toJSON());
  expect(rendered).toContain('Letzte Tische');
  expect(rendered).toContain('3 Zahlungen offen');
  await ui.press('Zweiter Tisch öffnen');
  expect(mockNavigate).toHaveBeenCalledWith('Settlement', {
    tableId: useGameStore
      .getState()
      .archivedGameDays.find((day) => day.table.name === 'Zweiter Tisch')!.table
      .id,
  });
  await act(async () => ui.view.unmount());
});

it('shows a guest their own games at tables they created', async () => {
  useGameStore.getState().createTable(
    'Gasttisch',
    ['a', 'b', 'c', 'd'].map((id) => ({
      id,
      name: id === 'a' ? 'Gast' : id.toUpperCase(),
      isLocal: true,
      ...(id === 'a' ? { guestSelf: true } : {}),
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
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<StatisticsScreen />);
  });
  const rendered = JSON.stringify(view!.toJSON());
  expect(rendered).toContain('Bilanz als Gast');
  expect(rendered).toContain('+0,20 €');
  await act(async () => view!.unmount());
});
