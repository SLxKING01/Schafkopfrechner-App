/**
 * Watten: rules and arithmetic as pure functions (concept: design/watten-konzept.md).
 *
 * A hand ("Spiel") gives points to one pair. A Partie runs until a pair reaches
 * the target; only then is money booked, as one ordinary round with two
 * winners and two losers. Nothing here touches stores or screens.
 */
import * as crypto from 'expo-crypto';

import { normalizeTableSettings } from '../constants/tableSettings';
import type {
  GameRound,
  GameTable,
  RoundHistoryActor,
  WattenHand,
  WattenPair,
  WattenPartie,
  WattenResult,
  WattenSettings,
  WattenState,
  WattenTeam,
} from '../types/game';
import { toSafeCents } from './accounting';

export const WATTEN_TABLE_MODE = 'watten';
export const WATTEN_PLAYER_COUNT = 4;
/** Values of the point keys; higher bids go through "mehr". */
export const WATTEN_POINT_KEYS = [2, 3, 4, 5] as const;
export const WATTEN_MAX_HAND_POINTS = 10;

export const defaultTensionAt = (targetPoints: number) => targetPoints - 2;

export function createWattenSettings(
  input: Partial<Pick<WattenSettings, 'targetPoints' | 'stakePerLoser'>> & {
    tensionAt?: number;
    schneider?: boolean;
    retourSchneider?: boolean;
  } = {},
): WattenSettings {
  const targetPoints = input.targetPoints ?? 13;
  return {
    targetPoints,
    tensionAt: input.tensionAt ?? defaultTensionAt(targetPoints),
    stakePerLoser: input.stakePerLoser ?? 0.5,
    schneider: {
      enabled: input.schneider ?? true,
      value: 2,
      mode: 'multiplier',
    },
    retourSchneider: {
      enabled: input.retourSchneider ?? true,
      value: 4,
      mode: 'multiplier',
    },
  };
}

export const otherTeam = (team: WattenTeam): WattenTeam => (team === 0 ? 1 : 0);

/** Hands that count: deleted ones stay stored for the history only. */
export function activeHands(partie: Pick<WattenPartie, 'hands'>) {
  return partie.hands.filter((hand) => hand.deletedAt === undefined);
}

export function wattenScore(
  partie: Pick<WattenPartie, 'hands'>,
): [number, number] {
  const score: [number, number] = [0, 0];
  for (const hand of activeHands(partie)) score[hand.team] += hand.points;
  return score;
}

/** Which pairs are gespannt (may no longer bid). The app only shows this. */
export function wattenTension(
  score: [number, number],
  settings: Pick<WattenSettings, 'tensionAt'>,
): [boolean, boolean] {
  return [score[0] >= settings.tensionAt, score[1] >= settings.tensionAt];
}

/** The pair that reached the target first, or null while the Partie runs. */
export function partieWinner(
  partie: Pick<WattenPartie, 'hands'>,
  settings: Pick<WattenSettings, 'targetPoints'>,
): WattenTeam | null {
  const score: [number, number] = [0, 0];
  for (const hand of activeHands(partie)) {
    score[hand.team] += hand.points;
    if (score[hand.team] >= settings.targetPoints) return hand.team;
  }
  return null;
}

/**
 * True if at some point the loser was gespannt while the winner still had 0
 * points: the winner came back from nothing.
 */
export function cameBackFromZero(
  partie: Pick<WattenPartie, 'hands'>,
  settings: Pick<WattenSettings, 'tensionAt'>,
  winner: WattenTeam,
): boolean {
  const loser = otherTeam(winner);
  const score: [number, number] = [0, 0];
  for (const hand of activeHands(partie)) {
    score[hand.team] += hand.points;
    if (score[winner] === 0 && score[loser] >= settings.tensionAt) return true;
  }
  return false;
}

export type PartieOutcome = {
  winner: WattenTeam;
  score: [number, number];
  factor: number;
  reason?: 'schneider' | 'retourSchneider';
  /** Euro each loser pays and each winner receives. */
  amountPerPlayer: number;
};

/** Result of a decided Partie, or null while it runs. */
export function partieOutcome(
  partie: Pick<WattenPartie, 'hands'>,
  settings: WattenSettings,
): PartieOutcome | null {
  const winner = partieWinner(partie, settings);
  if (winner === null) return null;
  const score = wattenScore(partie);
  const loserScore = score[otherTeam(winner)];
  let factor = 1;
  let reason: PartieOutcome['reason'];
  if (settings.schneider.enabled && loserScore === 0) {
    factor = settings.schneider.value;
    reason = 'schneider';
  } else if (
    settings.retourSchneider.enabled &&
    cameBackFromZero(partie, settings, winner)
  ) {
    factor = settings.retourSchneider.value;
    reason = 'retourSchneider';
  }
  const cents = toSafeCents(settings.stakePerLoser) ?? 0;
  return {
    winner,
    score,
    factor,
    ...(reason ? { reason } : {}),
    amountPerPlayer: Math.round(cents * factor) / 100,
  };
}

/** The three ways four players can split into two pairs. */
export function wattenPairings(
  playerIds: string[],
): [WattenPair, WattenPair][] {
  if (
    playerIds.length !== WATTEN_PLAYER_COUNT ||
    new Set(playerIds).size !== WATTEN_PLAYER_COUNT
  )
    throw new Error('Watten braucht genau 4 verschiedene Spieler.');
  const [a, b, c, d] = playerIds;
  return [
    [
      [a, b],
      [c, d],
    ],
    [
      [a, c],
      [b, d],
    ],
    [
      [a, d],
      [b, c],
    ],
  ];
}

type Stamp = { id?: string; now?: string };
const stamp = (input: Stamp) => ({
  id: input.id ?? crypto.randomUUID(),
  now: input.now ?? new Date().toISOString(),
});

export function createWattenState(): WattenState {
  return { partien: [] };
}

/** Begin the next Partie with the pairing the players chose. */
export function startPartie(
  state: WattenState,
  teams: [WattenPair, WattenPair],
  options: Stamp = {},
): WattenState {
  if (state.current) throw new Error('Es läuft noch eine Partie.');
  const players = [...teams[0], ...teams[1]];
  wattenPairings(players);
  const last = state.partien[state.partien.length - 1];
  return {
    ...state,
    current: {
      id: stamp(options).id,
      number: (last?.number ?? 0) + 1,
      teams: [[...teams[0]], [...teams[1]]],
      hands: [],
    },
  };
}

export function isValidHandPoints(points: unknown): points is number {
  return (
    Number.isInteger(points) &&
    (points as number) >= 2 &&
    (points as number) <= WATTEN_MAX_HAND_POINTS
  );
}

/** Book one hand. Refused once the Partie is decided. */
export function addHand(
  partie: WattenPartie,
  settings: WattenSettings,
  team: WattenTeam,
  points: number,
  actor: RoundHistoryActor,
  options: Stamp = {},
): WattenPartie {
  if (!isValidHandPoints(points))
    throw new Error('Ein Spiel zählt 2 bis 10 Punkte.');
  if (partie.finishedAt || partie.discardedAt)
    throw new Error('Die Partie ist schon abgeschlossen.');
  if (partieWinner(partie, settings) !== null)
    throw new Error('Die Partie ist schon entschieden.');
  const { id, now } = stamp(options);
  const hand: WattenHand = { id, team, points, createdAt: now, actor };
  return { ...partie, hands: [...partie.hands, hand] };
}

/**
 * Take back the latest hand that still counts; with a team, only that pair's
 * latest hand, so one pair cannot remove the other's points.
 */
export function undoLastHand(
  partie: WattenPartie,
  team?: WattenTeam,
  options: Pick<Stamp, 'now'> = {},
): WattenPartie {
  if (partie.finishedAt || partie.discardedAt)
    throw new Error('Die Partie ist schon abgeschlossen.');
  for (let i = partie.hands.length - 1; i >= 0; i -= 1) {
    const hand = partie.hands[i];
    if (hand.deletedAt !== undefined) continue;
    if (team !== undefined && hand.team !== team) continue;
    const hands = [...partie.hands];
    hands[i] = { ...hand, deletedAt: stamp(options).now };
    return { ...partie, hands };
  }
  return partie;
}

/** Remove one hand of the running Partie from the count (history, typo). */
export function deleteHand(
  partie: WattenPartie,
  handId: string,
  options: Pick<Stamp, 'now'> = {},
): WattenPartie {
  if (partie.finishedAt || partie.discardedAt)
    throw new Error('Die Partie ist schon abgeschlossen.');
  const index = partie.hands.findIndex(
    (hand) => hand.id === handId && hand.deletedAt === undefined,
  );
  if (index < 0) return partie;
  const hands = [...partie.hands];
  hands[index] = { ...hands[index], deletedAt: stamp(options).now };
  return { ...partie, hands };
}

/** The money round for a decided Partie: an ordinary round, 2 against 2. */
export function buildPartieRound(
  table: Pick<GameTable, 'id' | 'settings'>,
  partie: WattenPartie,
  settings: WattenSettings,
  options: Stamp = {},
): GameRound {
  const outcome = partieOutcome(partie, settings);
  if (!outcome) throw new Error('Die Partie ist noch nicht entschieden.');
  const winners = partie.teams[outcome.winner];
  const losers = partie.teams[otherTeam(outcome.winner)];
  const { id, now } = stamp(options);
  const wattenResult: WattenResult = {
    partieId: partie.id,
    score: outcome.score,
    factor: outcome.factor,
    ...(outcome.reason ? { reason: outcome.reason } : {}),
    target: settings.targetPoints,
  };
  return {
    id,
    tableId: table.id,
    participantIds: [...winners, ...losers],
    winnerId: winners[0],
    winnerIds: [...winners],
    loserIds: [...losers],
    // The booking splits amount over the losers, so it is the total paid.
    amount: ((toSafeCents(outcome.amountPerPlayer) ?? 0) * losers.length) / 100,
    gameType: 'watten',
    settingsSnapshot: {
      ...normalizeTableSettings(table.settings),
      watten: {
        ...settings,
        schneider: { ...settings.schneider },
        retourSchneider: { ...settings.retourSchneider },
      },
    },
    createdAt: now,
    wattenResult,
  };
}

/** Close the running Partie after its round was booked. */
export function finishPartie(
  state: WattenState,
  roundId: string,
  options: Pick<Stamp, 'now'> = {},
): WattenState {
  if (!state.current) throw new Error('Es läuft keine Partie.');
  return {
    partien: [
      ...state.partien,
      { ...state.current, finishedAt: stamp(options).now, roundId },
    ],
  };
}

/** Drop a half Partie at the end of the evening; it stays in the history. */
export function discardPartie(
  state: WattenState,
  options: Pick<Stamp, 'now'> = {},
): WattenState {
  if (!state.current) return state;
  return {
    partien: [
      ...state.partien,
      { ...state.current, discardedAt: stamp(options).now },
    ],
  };
}
