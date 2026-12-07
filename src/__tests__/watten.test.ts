import { createGameTable } from '../services/game/createTable';
import {
  isValidWattenRound,
  isValidWattenSettings,
  isValidWattenState,
} from '../storage/validateWatten';
import type {
  Player,
  RoundHistoryActor,
  WattenPartie,
  WattenTeam,
} from '../types/game';
import { calculateRoundBalances, isValidRound } from '../utils/accounting';
import { isSupportedTable } from '../utils/tableMode';
import {
  addHand,
  buildPartieRound,
  createWattenSettings,
  createWattenState,
  discardPartie,
  finishPartie,
  partieOutcome,
  partieWinner,
  startPartie,
  undoLastHand,
  wattenPairings,
  wattenScore,
  wattenTension,
} from '../utils/watten';

const players: Player[] = ['anna', 'bernd', 'carlo', 'dora'].map((id) => ({
  id,
  name: id,
  isLocal: true,
}));
const ids = players.map((p) => p.id);
const actor: RoundHistoryActor = { kind: 'local', name: 'Anna' };
const settings = createWattenSettings();
const teams = wattenPairings(ids)[0]; // anna+bernd gegen carlo+dora

let counter = 0;
const next = () => ({
  id: `id-${++counter}`,
  now: new Date(Date.UTC(2027, 0, 1, 20, 0, counter)).toISOString(),
});

/** Play hands as [team, points] pairs into a fresh Partie. */
function play(hands: [WattenTeam, number][], rules = settings): WattenPartie {
  let partie = startPartie(createWattenState(), teams, next()).current!;
  for (const [team, points] of hands)
    partie = addHand(partie, rules, team, points, actor, next());
  return partie;
}

describe('Punkte und Spannung', () => {
  it('sums the points of each pair and ignores taken-back hands', () => {
    let partie = play([
      [0, 2],
      [1, 3],
      [0, 4],
    ]);
    expect(wattenScore(partie)).toEqual([6, 3]);
    partie = undoLastHand(partie);
    expect(wattenScore(partie)).toEqual([2, 3]);
    expect(partie.hands).toHaveLength(3);
  });

  it('takes back only the own pair’s latest hand', () => {
    const partie = undoLastHand(
      play([
        [0, 2],
        [0, 3],
        [1, 4],
      ]),
      0,
    );
    expect(wattenScore(partie)).toEqual([2, 4]);
    expect(undoLastHand(play([[1, 2]]), 0).hands[0].deletedAt).toBeUndefined();
  });

  it('marks a pair gespannt from target − 2', () => {
    expect(settings.tensionAt).toBe(11);
    expect(createWattenSettings({ targetPoints: 15 }).tensionAt).toBe(13);
    expect(wattenTension([10, 11], settings)).toEqual([false, true]);
  });
});

describe('Partie-Ende', () => {
  it('ends as soon as a pair reaches the target and refuses more hands', () => {
    const running = play([
      [0, 5],
      [0, 5],
    ]);
    expect(partieWinner(running, settings)).toBeNull();
    const done = addHand(running, settings, 0, 4, actor, next());
    expect(partieWinner(done, settings)).toBe(0);
    expect(wattenScore(done)).toEqual([14, 0]);
    expect(() => addHand(done, settings, 1, 2, actor)).toThrow(
      'schon entschieden',
    );
  });

  it('only accepts 2 to 10 points per hand', () => {
    const partie = play([]);
    for (const points of [0, 1, 11, 2.5])
      expect(() => addHand(partie, settings, 0, points, actor)).toThrow();
  });
});

describe('Faktoren und Betrag', () => {
  it('pays the plain stake for 13 : 9', () => {
    const outcome = partieOutcome(
      play([
        [1, 4],
        [0, 5],
        [1, 5],
        [0, 4],
        [0, 4],
      ]),
      settings,
    );
    expect(outcome).toEqual({
      winner: 0,
      score: [13, 9],
      factor: 1,
      amountPerPlayer: 0.5,
    });
  });

  it('doubles for Schneider when the losers have 0 points', () => {
    const partie = play([
      [0, 5],
      [0, 5],
      [0, 3],
    ]);
    expect(partieOutcome(partie, settings)).toMatchObject({
      factor: 2,
      reason: 'schneider',
      amountPerPlayer: 1,
    });
    const off = createWattenSettings({ schneider: false });
    expect(partieOutcome(partie, off)).toMatchObject({ factor: 1 });
  });

  it('quadruples for Retourschneider: back from 0 against a gespannt pair', () => {
    const partie = play([
      [1, 5],
      [1, 3],
      [1, 3], // carlo+dora 11 : 0, gespannt
      [0, 5],
      [0, 5],
      [0, 3], // anna+bernd win 13 : 11
    ]);
    expect(partieOutcome(partie, settings)).toEqual({
      winner: 0,
      score: [13, 11],
      factor: 4,
      reason: 'retourSchneider',
      amountPerPlayer: 2,
    });
    const off = createWattenSettings({ retourSchneider: false });
    expect(partieOutcome(partie, off)).toMatchObject({ factor: 1 });
  });

  it('gives no Retourschneider once the winners had scored before', () => {
    const partie = play([
      [0, 2],
      [1, 5],
      [1, 5],
      [1, 2], // 2 : 12, gespannt, but not against 0
      [0, 5],
      [0, 3],
      [0, 3],
    ]);
    expect(partieOutcome(partie, settings)).toMatchObject({ factor: 1 });
  });

  it('counts the taken-back hands out of the comeback check', () => {
    let partie = play([
      [0, 2],
      [1, 5],
      [1, 3],
      [1, 3],
    ]);
    partie = undoLastHand(partie, 1);
    partie = undoLastHand(partie, 0); // the 2 points were a typo
    partie = addHand(partie, settings, 1, 3, actor, next()); // 0 : 11
    for (const points of [5, 5, 3])
      partie = addHand(partie, settings, 0, points, actor, next());
    expect(partieOutcome(partie, settings)).toMatchObject({
      reason: 'retourSchneider',
    });
  });

  it('uses the factors set at the table', () => {
    const rules = createWattenSettings({ stakePerLoser: 0.3 });
    rules.schneider.value = 3;
    expect(
      partieOutcome(
        play(
          [
            [1, 5],
            [1, 5],
            [1, 5],
          ],
          rules,
        ),
        rules,
      ),
    ).toMatchObject({ winner: 1, factor: 3, amountPerPlayer: 0.9 });
  });
});

describe('Paarungen', () => {
  it('offers the three pairings of four players', () => {
    const pairings = wattenPairings(ids);
    expect(pairings).toHaveLength(3);
    const keys = pairings.map((p) =>
      p
        .map((pair) => [...pair].sort().join('+'))
        .sort()
        .join(' gegen '),
    );
    expect(new Set(keys).size).toBe(3);
    expect(() => wattenPairings(ids.slice(0, 3))).toThrow();
    expect(() => wattenPairings(['a', 'a', 'b', 'c'])).toThrow();
  });

  it('numbers the Partien and refuses a second running one', () => {
    let state = startPartie(createWattenState(), teams, next());
    expect(state.current!.number).toBe(1);
    expect(() => startPartie(state, teams)).toThrow('läuft noch');
    state = discardPartie(state, next());
    state = startPartie(state, wattenPairings(ids)[1], next());
    expect(state.current!.number).toBe(2);
    expect(state.partien[0].discardedAt).toBeDefined();
  });
});

describe('Buchung als Runde', () => {
  const table = { ...createGameTable({ name: 'Watten', players }) };

  it('books a Partie as an ordinary 2 against 2 round', () => {
    const partie = play([
      [1, 5],
      [1, 5],
      [1, 3],
    ]);
    const round = buildPartieRound(table, partie, settings, next());
    expect(round).toMatchObject({
      gameType: 'watten',
      winnerIds: ['carlo', 'dora'],
      loserIds: ['anna', 'bernd'],
      amount: 2,
      wattenResult: { score: [0, 13], factor: 2, reason: 'schneider' },
    });
    expect(isValidRound(round, players)).toBe(true);
    const balances = Object.fromEntries(
      calculateRoundBalances(players, [round]).map((b) => [
        b.playerId,
        b.amount,
      ]),
    );
    expect(balances).toEqual({ anna: -1, bernd: -1, carlo: 1, dora: 1 });
  });

  it('refuses to book a running Partie', () => {
    expect(() => buildPartieRound(table, play([[0, 5]]), settings)).toThrow();
  });

  it('closes the Partie with the booked round', () => {
    let state = startPartie(createWattenState(), teams, next());
    for (const points of [5, 5, 4])
      state = {
        ...state,
        current: addHand(state.current!, settings, 0, points, actor, next()),
      };
    const round = buildPartieRound(table, state.current!, settings, next());
    state = finishPartie(state, round.id, next());
    expect(state.current).toBeUndefined();
    expect(state.partien[0]).toMatchObject({ roundId: round.id });
    expect(isValidWattenState(state, ids, settings)).toBe(true);
    expect(isValidWattenRound(round, state)).toBe(true);
    expect(isValidWattenRound({ ...round, amount: 5 }, state)).toBe(false);
    expect(
      isValidWattenRound({ ...round, winnerIds: ['carlo', 'dora'] }, state),
    ).toBe(false);
  });
});

describe('Validierung', () => {
  it('accepts sensible settings and rejects broken ones', () => {
    expect(isValidWattenSettings(settings)).toBe(true);
    expect(isValidWattenSettings({ ...settings, tensionAt: 13 })).toBe(false);
    expect(isValidWattenSettings({ ...settings, stakePerLoser: 0 })).toBe(
      false,
    );
    expect(
      isValidWattenSettings({
        ...settings,
        schneider: { ...settings.schneider, mode: 'price' },
      }),
    ).toBe(false);
  });

  it('accepts a running Partie and rejects broken states', () => {
    const current = play([
      [0, 2],
      [1, 3],
    ]);
    const valid = { current, partien: [] };
    expect(isValidWattenState(valid, ids, settings)).toBe(true);

    const stranger = {
      ...current,
      teams: [
        ['anna', 'x'],
        ['carlo', 'dora'],
      ],
    };
    const twice = { ...current, hands: [current.hands[0], current.hands[0]] };
    const badPoints = {
      ...current,
      hands: [{ ...current.hands[0], points: 1 }],
    };
    const afterEnd = play([
      [0, 5],
      [0, 5],
      [0, 3],
    ]);
    afterEnd.hands.push({ ...afterEnd.hands[0], id: 'late', team: 1 });
    const unbooked = { ...current, finishedAt: next().now };
    for (const state of [
      { current: stranger, partien: [] },
      { current: twice, partien: [] },
      { current: badPoints, partien: [] },
      { current: afterEnd, partien: [] },
      { partien: [unbooked] },
      { partien: [current] },
      { current: { ...current, number: 2 }, partien: [] },
    ])
      expect(isValidWattenState(state, ids, settings)).toBe(false);
  });
});

it('keeps Watten tables behind the forward protection for now', () => {
  expect(isSupportedTable({ mode: 'watten' })).toBe(false);
});
