import { useGameStore } from '../store/gameStore';
import type { GameTable, Player, WattenPartie } from '../types/game';
import {
  lockScreenSummary,
  lockScreenTapURL,
} from '../utils/lockScreenSummary';
import { createWattenSettings } from '../utils/watten';

jest.mock('../lib/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: {},
}));

const players: Player[] = ['Anna', 'Berkay', 'Chris', 'Dani'].map(
  (name, index) => ({
    id: `${index}`,
    name,
    isLocal: index !== 0,
    ...(index === 0 ? { userId: 'me' } : {}),
  }),
);

beforeEach(() => {
  useGameStore.setState({
    archivedGameDays: [],
    currentTable: null,
    players: [],
    rounds: [],
    balances: [],
    settlements: [],
    activeGame: false,
  });
});

describe('Schafkopf', () => {
  beforeEach(() => {
    expect(useGameStore.getState().createTable('Freitagsrunde', players)).toBe(
      true,
    );
  });

  it('shows table, game number and dealer before the first round', () => {
    const summary = lockScreenSummary(useGameStore.getState(), 'me');
    expect(summary).toMatchObject({
      mode: 'schafkopf',
      tableName: 'Freitagsrunde',
      detail: 'Schafkopf · Spiel 1',
      dealer: 'Anna',
      factor: '',
      ownLabel: '',
      lastRound: '',
    });
  });

  it('shows the own result of the last round and the open amount', () => {
    useGameStore.getState().addRound({
      winnerId: '0',
      winnerIds: ['0', '1'],
      loserIds: ['2', '3'],
      amount: 0.4,
      gameType: 'rufspiel',
    });
    const summary = lockScreenSummary(useGameStore.getState(), 'me');
    expect(summary).toMatchObject({
      detail: 'Schafkopf · Spiel 2',
      dealer: 'Berkay',
      ownLabel: 'Du bekommst',
      ownTone: 'positive',
      lastRoundTone: 'positive',
    });
    expect(summary?.ownAmount).toMatch(/^\d+,\d{2} €$/);
    expect(summary?.lastRound).toMatch(/^Gewonnen · /);
  });

  it('names a lost round and the amount to pay', () => {
    useGameStore.getState().addRound({
      winnerId: '2',
      winnerIds: ['2', '3'],
      loserIds: ['0', '1'],
      amount: 0.4,
      gameType: 'rufspiel',
    });
    const summary = lockScreenSummary(useGameStore.getState(), 'me');
    expect(summary).toMatchObject({
      ownLabel: 'Du zahlst',
      ownTone: 'negative',
      lastRoundTone: 'negative',
    });
    expect(summary?.lastRound).toMatch(/^Verloren · /);
  });

  it('names the winners and hides the amount for someone without a seat', () => {
    useGameStore.getState().addRound({
      winnerId: '2',
      winnerIds: ['2', '3'],
      loserIds: ['0', '1'],
      amount: 0.4,
      gameType: 'rufspiel',
    });
    const summary = lockScreenSummary(useGameStore.getState(), undefined);
    expect(summary?.ownLabel).toBe('');
    expect(summary?.lastRound).toMatch(/^Chris und Dani · /);
    expect(summary?.lastRoundTone).toBe('neutral');
  });

  it('uses account display names', () => {
    const summary = lockScreenSummary(useGameStore.getState(), 'me', {
      me: 'Anni',
    });
    expect(summary?.dealer).toBe('Anni');
  });

  it('shows the factor from 2× on', () => {
    useGameStore.setState((state) => ({
      currentTable: { ...state.currentTable!, turboRamschEnabled: true },
    }));
    expect(lockScreenSummary(useGameStore.getState(), 'me')?.factor).toBe('2×');
  });

  it('shows nothing once the evening is finished', () => {
    useGameStore.setState({ activeGame: false });
    expect(lockScreenSummary(useGameStore.getState(), 'me')).toBeNull();
  });
});

describe('Watten', () => {
  const partie: WattenPartie = {
    id: 'p3',
    number: 3,
    teams: [
      ['0', '2'],
      ['1', '3'],
    ],
    hands: [
      {
        id: 'h1',
        team: 0,
        points: 3,
        createdAt: '2026-12-09T20:00:00.000Z',
        actor: { kind: 'local', name: 'Anna' },
      },
      {
        id: 'h2',
        team: 1,
        points: 2,
        createdAt: '2026-12-09T20:01:00.000Z',
        actor: { kind: 'local', name: 'Anna' },
      },
    ],
  };
  const table = (current?: WattenPartie): GameTable => ({
    id: 't',
    hashCode: 't',
    name: 'Watten am Eck',
    mode: 'watten',
    createdAt: '2026-12-09T19:00:00.000Z',
    isActive: true,
    settings: {
      games: {} as GameTable['settings']['games'],
      bonusRules: {} as GameTable['settings']['bonusRules'],
      watten: createWattenSettings({ targetPoints: 15 }),
    },
    watten: { current, partien: [] },
  });
  const state = (current?: WattenPartie) => ({
    activeGame: true,
    currentTable: table(current),
    players,
    rounds: [],
    balances: [],
  });

  it('puts the own pair right with "Du" and no amount', () => {
    expect(lockScreenSummary(state(partie), 'me')).toMatchObject({
      mode: 'watten',
      detail: 'Partie 3 · bis 15',
      raisedStake: '',
      leftPair: 'Berkay / Dani',
      rightPair: 'Du / Chris',
      leftScore: '2',
      rightScore: '3',
      rightIsOwn: true,
      ownLabel: '',
    });
  });

  it('shows a raised stake', () => {
    expect(
      lockScreenSummary(state({ ...partie, stake: 1 }), 'me')?.raisedStake,
    ).toBe('1,00 €');
  });

  it('keeps the table order for someone without a seat', () => {
    expect(lockScreenSummary(state(partie), undefined)).toMatchObject({
      leftPair: 'Anna / Chris',
      rightPair: 'Berkay / Dani',
      rightIsOwn: false,
    });
  });

  it('waits for the pairs between two Partien', () => {
    expect(lockScreenSummary(state(), 'me')).toMatchObject({
      detail: 'Wer spielt mit wem?',
      leftScore: '',
    });
  });
});

describe('lockScreenTapURL (#20)', () => {
  it('opens the game entry for Schafkopf only', () => {
    expect(lockScreenTapURL({ mode: 'schafkopf' })).toBe(
      'stammtischrechner://spiel-eintragen',
    );
    expect(lockScreenTapURL({ mode: 'watten' })).toBeUndefined();
  });
});
