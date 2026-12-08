/**
 * Watten figures for the statistics (concept 4, package 6). A Partie is booked
 * as a normal round with gameType 'watten'; its winners and losers are the two
 * pairs. Hands are only known where this device still has the Partie.
 */
import type {
  StatisticsEntry,
  StatisticsRound,
  StatisticsTable,
} from './statistics';

/** Base worth of a hand. A hand worth more had a bid ("geboten"). */
export const WATTEN_BASE_HAND_POINTS = 2;

export const isWattenRound = (round: { gameType?: string }) =>
  round.gameType === 'watten';

export type WattenTally = { partien: number; won: number; balance: number };
type Split = { won: number; lost: number };

export type WattenPartner = WattenTally & { id: string; name: string };

export type WattenPersonalSummary = WattenTally & {
  lost: number;
  schneider: Split;
  retourSchneider: Split;
  /** Partien whose hands are stored on this device. */
  handPartien: number;
  hands: number;
  handsWon: number;
  bidHands: number;
  bidHandsWon: number;
  partners: WattenPartner[];
};

const tally = (): WattenTally => ({ partien: 0, won: 0, balance: 0 });

function partnerOf(round: StatisticsRound, playerId: string) {
  const pair = round.winners.includes(playerId)
    ? round.winners
    : round.loserIds;
  return pair.find((id) => id !== playerId);
}

/** The signed-in player's Watten Partien, with each partner across tables. */
export function summarizeWatten(
  entries: StatisticsEntry[],
  tables: StatisticsTable[],
): WattenPersonalSummary {
  const out: WattenPersonalSummary = {
    ...tally(),
    lost: 0,
    schneider: { won: 0, lost: 0 },
    retourSchneider: { won: 0, lost: 0 },
    handPartien: 0,
    hands: 0,
    handsWon: 0,
    bidHands: 0,
    bidHandsWon: 0,
    partners: [],
  };
  const byId = new Map(tables.map((table) => [table.id, table]));
  const partners = new Map<string, WattenPartner>();
  for (const { round, playerId } of entries) {
    if (!playerId || !isWattenRound(round)) continue;
    if (!round.participants.includes(playerId)) continue;
    const won = round.winners.includes(playerId);
    const cents = round.deltas[playerId] ?? 0;
    out.partien++;
    if (won) out.won++;
    else out.lost++;
    out.balance += cents;
    const reason = round.wattenResult?.reason;
    if (reason) out[reason][won ? 'won' : 'lost']++;
    if (round.wattenHands) {
      out.handPartien++;
      for (const hand of round.wattenHands) {
        const handWon = hand.winners.includes(playerId);
        const bid = hand.points > WATTEN_BASE_HAND_POINTS;
        out.hands++;
        if (handWon) out.handsWon++;
        if (bid) out.bidHands++;
        if (bid && handWon) out.bidHandsWon++;
      }
    }
    // The same person across tables: by account, otherwise by name.
    const partner = byId
      .get(round.tableKey)
      ?.players.find((p) => p.id === partnerOf(round, playerId));
    if (!partner) continue;
    const id = partner.userId
      ? `user:${partner.userId}`
      : `name:${partner.name.trim().toLocaleLowerCase('de-DE')}`;
    const entry = partners.get(id) ?? { ...tally(), id, name: partner.name };
    entry.partien++;
    if (won) entry.won++;
    entry.balance += cents;
    partners.set(id, entry);
  }
  out.partners = [...partners.values()].sort(
    (a, b) => b.partien - a.partien || a.name.localeCompare(b.name, 'de-DE'),
  );
  return out;
}

export type WattenPairTally = WattenTally & { ids: [string, string] };

export type WattenTableSummary = {
  partien: number;
  pairs: WattenPairTally[];
  schneider: number;
  retourSchneider: number;
  handPartien: number;
  hands: number;
  bidHands: number;
};

/** Figures of one Watten table: every pair that played together. */
export function wattenTableSummary(table: StatisticsTable): WattenTableSummary {
  const out: WattenTableSummary = {
    partien: 0,
    pairs: [],
    schneider: 0,
    retourSchneider: 0,
    handPartien: 0,
    hands: 0,
    bidHands: 0,
  };
  const pairs = new Map<string, WattenPairTally>();
  for (const round of table.rounds) {
    if (!isWattenRound(round)) continue;
    out.partien++;
    const reason = round.wattenResult?.reason;
    if (reason) out[reason]++;
    if (round.wattenHands) {
      out.handPartien++;
      out.hands += round.wattenHands.length;
      out.bidHands += round.wattenHands.filter(
        (hand) => hand.points > WATTEN_BASE_HAND_POINTS,
      ).length;
    }
    for (const [ids, won] of [
      [round.winners, true],
      [round.loserIds, false],
    ] as const) {
      if (ids.length !== 2) continue;
      const sorted = [...ids].sort() as [string, string];
      const key = sorted.join('|');
      const pair = pairs.get(key) ?? { ...tally(), ids: sorted };
      pair.partien++;
      if (won) pair.won++;
      pair.balance += sorted.reduce(
        (sum, id) => sum + (round.deltas[id] ?? 0),
        0,
      );
      pairs.set(key, pair);
    }
  }
  out.pairs = [...pairs.values()].sort(
    (a, b) =>
      b.partien - a.partien ||
      b.won - a.won ||
      a.ids.join().localeCompare(b.ids.join()),
  );
  return out;
}
