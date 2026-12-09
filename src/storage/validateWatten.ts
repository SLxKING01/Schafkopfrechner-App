/**
 * Checks for the Watten fields of a stored table (concept section 3.4),
 * used by validateGameState.
 *
 * The rules of a table may change during the evening, so a booked Partie is
 * checked against the rules stored with its round, not the table's current
 * ones.
 */
import type {
  GameRound,
  WattenPartie,
  WattenSettings,
  WattenState,
} from '../types/game';
import { toSafeCents } from '../utils/accounting';
import {
  isValidHandPoints,
  otherTeam,
  partieOutcome,
  partieWinner,
  WATTEN_PLAYER_COUNT,
} from '../utils/watten';

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
const text = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;
const time = (value: unknown) =>
  text(value) && Number.isFinite(Date.parse(value));
const positiveInt = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) > 0;

function factor(value: unknown): boolean {
  return (
    record(value) &&
    typeof value.enabled === 'boolean' &&
    value.mode === 'multiplier' &&
    typeof value.value === 'number' &&
    Number.isFinite(value.value) &&
    value.value >= 1
  );
}

export function isValidWattenSettings(value: unknown): value is WattenSettings {
  if (!record(value)) return false;
  const cents = toSafeCents(value.stakePerLoser as number);
  return (
    positiveInt(value.targetPoints) &&
    positiveInt(value.tensionAt) &&
    value.tensionAt < value.targetPoints &&
    cents !== null &&
    cents > 0 &&
    factor(value.schneider) &&
    factor(value.retourSchneider) &&
    (value.entry === undefined ||
      value.entry === 'teams' ||
      value.entry === 'single') &&
    (value.tensionMark === undefined ||
      value.tensionMark === 'auto' ||
      value.tensionMark === 'manual')
  );
}

function actor(value: unknown): boolean {
  return (
    record(value) &&
    text(value.name) &&
    (value.kind === 'local' || (value.kind === 'account' && text(value.id)))
  );
}

function teams(value: unknown, roster: Set<string>): boolean {
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    !value.every((pair) => Array.isArray(pair) && pair.length === 2)
  )
    return false;
  const ids = (value as unknown[][]).flat();
  return (
    ids.every((id) => text(id) && roster.has(id)) &&
    new Set(ids).size === WATTEN_PLAYER_COUNT
  );
}

function partie(
  value: unknown,
  roster: Set<string>,
  handIds: Set<string>,
): value is WattenPartie {
  if (
    !record(value) ||
    !text(value.id) ||
    !positiveInt(value.number) ||
    !teams(value.teams, roster) ||
    !Array.isArray(value.hands) ||
    (value.finishedAt !== undefined && !time(value.finishedAt)) ||
    (value.discardedAt !== undefined && !time(value.discardedAt)) ||
    (value.roundId !== undefined && !text(value.roundId)) ||
    (value.finishedAt !== undefined) !== (value.roundId !== undefined) ||
    (value.finishedAt !== undefined && value.discardedAt !== undefined) ||
    (value.stake !== undefined &&
      !((toSafeCents(value.stake as number) ?? 0) > 0)) ||
    (value.marks !== undefined && !Array.isArray(value.marks))
  )
    return false;
  for (const hand of value.hands as unknown[]) {
    if (
      !record(hand) ||
      !text(hand.id) ||
      handIds.has(hand.id) ||
      (hand.team !== 0 && hand.team !== 1) ||
      !isValidHandPoints(hand.points) ||
      !time(hand.createdAt) ||
      !actor(hand.actor) ||
      (hand.deletedAt !== undefined && !time(hand.deletedAt))
    )
      return false;
    handIds.add(hand.id);
  }
  for (const mark of (value.marks ?? []) as unknown[]) {
    if (
      !record(mark) ||
      !text(mark.id) ||
      handIds.has(mark.id) ||
      (mark.team !== 0 && mark.team !== 1) ||
      !Number.isInteger(mark.afterHands) ||
      (mark.afterHands as number) < 0 ||
      (mark.afterHands as number) > value.hands.length ||
      !time(mark.createdAt) ||
      !actor(mark.actor) ||
      (mark.deletedAt !== undefined && !time(mark.deletedAt))
    )
      return false;
    handIds.add(mark.id);
  }
  return true;
}

/** No counted hand may follow the one that decided the Partie. */
function endsWithDecision(
  entry: WattenPartie,
  settings: Pick<WattenSettings, 'targetPoints'>,
) {
  const counted = entry.hands.filter((hand) => hand.deletedAt === undefined);
  return (
    partieWinner(entry, settings) !== null &&
    partieWinner({ hands: counted.slice(0, -1) }, settings) === null
  );
}

/**
 * The Watten state of a table: pairings from its players, unique hand ids,
 * Partien numbered in order, finished ones booked once. Whether a finished
 * Partie was decided is checked with its round (isValidWattenRound).
 */
export function isValidWattenState(
  value: unknown,
  playerIds: string[],
): value is WattenState {
  if (!record(value) || !Array.isArray(value.partien)) return false;
  const roster = new Set(playerIds);
  const handIds = new Set<string>();
  const all = [...value.partien, ...(value.current ? [value.current] : [])];
  if (value.current !== undefined && !record(value.current)) return false;
  if (
    !all.every((entry) => partie(entry, roster, handIds)) ||
    new Set(all.map((entry) => (entry as WattenPartie).id)).size !== all.length
  )
    return false;
  const list = all as WattenPartie[];
  if (list.some((entry, index) => entry.number !== index + 1)) return false;
  const closed = value.partien as WattenPartie[];
  if (closed.some((entry) => !entry.finishedAt && !entry.discardedAt))
    return false;
  const current = value.current as WattenPartie | undefined;
  if (current && (current.finishedAt || current.discardedAt)) return false;
  const roundIds = closed.flatMap((entry) =>
    entry.roundId ? [entry.roundId] : [],
  );
  return new Set(roundIds).size === roundIds.length;
}

/**
 * The money round of a Partie must match the Partie under the rules stored
 * with the round: same pairs, the winner the Partie names and the amount its
 * factor gives.
 */
export function isValidWattenRound(
  round: GameRound,
  state: WattenState,
): boolean {
  if (round.gameType !== 'watten') return round.wattenResult === undefined;
  const result = round.wattenResult;
  if (!record(result) || !text(result.partieId)) return false;
  const entry = state.partien.find(
    (candidate) => candidate.id === result.partieId,
  );
  const snapshot = round.settingsSnapshot?.watten;
  if (!entry || entry.roundId !== round.id || !isValidWattenSettings(snapshot))
    return false;
  const outcome = partieOutcome(entry, snapshot);
  if (!outcome || !endsWithDecision(entry, snapshot)) return false;
  const winners = entry.teams[outcome.winner];
  const losers = entry.teams[otherTeam(outcome.winner)];
  const same = (a: string[] | undefined, b: string[]) =>
    !!a && a.length === b.length && a.every((id, i) => id === b[i]);
  return (
    same(round.winnerIds, winners) &&
    round.winnerId === winners[0] &&
    same(round.loserIds, losers) &&
    result.target === snapshot.targetPoints &&
    result.factor === outcome.factor &&
    result.reason === outcome.reason &&
    Array.isArray(result.score) &&
    result.score[0] === outcome.score[0] &&
    result.score[1] === outcome.score[1] &&
    toSafeCents(round.amount) ===
      (toSafeCents(outcome.amountPerPlayer) ?? 0) * losers.length
  );
}
