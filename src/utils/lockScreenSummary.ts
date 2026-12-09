import type {
  GameRound,
  GameTable,
  Player,
  PlayerBalance,
  WattenTeam,
} from '../types/game';
import { isPlayedRound, roundWinnerIds } from './accounting';
import { formatRoundGameType } from './cardSuits';
import { getCurrentDealerId } from './dealerOrder';
import { outstandingBalances } from './interimPayments';
import { quickRoundURL } from './quickRound';
import { isSchafkopfTable, isWattenTable } from './tableMode';
import { otherTeam, partieStake, wattenScore } from './watten';

/**
 * What the lock screen shows for the running table (Live Activity on iOS,
 * ongoing notification on Android). Only plain strings and numbers: the
 * props travel to a separate native runtime that cannot run app code.
 * Empty strings mean "leave this line out".
 */
export type LockScreenSummary = {
  mode: 'schafkopf' | 'watten';
  tableName: string;
  /** Schafkopf: "Schafkopf · Spiel 12". Watten: "Partie 3 · bis 15". */
  detail: string;
  /** Watten: a raised stake for this Partie ("1,00 €"), shown in gold. */
  raisedStake: string;
  /** Schafkopf only. */
  dealer: string;
  /** Schafkopf: "4×" from 2× on, otherwise empty. */
  factor: string;
  /** Schafkopf: "Du bekommst" / "Du zahlst", empty for guests and at 0. */
  ownLabel: string;
  ownAmount: string;
  ownTone: 'positive' | 'negative' | 'neutral';
  /** Schafkopf: "Gewonnen · Sauspiel", "Sepp und Toni · Wenz". */
  lastRound: string;
  lastRoundTone: 'positive' | 'negative' | 'neutral';
  /** Watten: the other pair left, the own pair (if any) right. */
  leftPair: string;
  rightPair: string;
  leftScore: string;
  rightScore: string;
  /** Watten: whether the right pair is the user's own. */
  rightIsOwn: boolean;
};

export type LockScreenInput = {
  activeGame: boolean;
  currentTable: GameTable | null;
  players: Player[];
  rounds: GameRound[];
  balances: PlayerBalance[];
};

export function formatLockScreenAmount(amount: number) {
  return `${Math.abs(amount).toFixed(2).replace('.', ',')} €`;
}

function joinNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`;
}

/**
 * The summary for the running table, or null when nothing should be shown
 * (no table, evening finished, table left, unsupported mode).
 */
export function lockScreenSummary(
  state: LockScreenInput,
  userId: string | undefined,
  /** Account display names by user id, as the table screen shows them. */
  displayNames: Record<string, string> = {},
): LockScreenSummary | null {
  const table = state.currentTable;
  if (!state.activeGame || !table) return null;
  const name = (id: string | undefined) => {
    const player = state.players.find((p) => p.id === id);
    if (!player) return '?';
    return displayNames[player.userId ?? ''] ?? player.name;
  };
  const ownId = userId
    ? state.players.find((p) => p.userId === userId)?.id
    : undefined;
  const base: LockScreenSummary = {
    mode: 'schafkopf',
    tableName: table.name,
    detail: '',
    raisedStake: '',
    dealer: '',
    factor: '',
    ownLabel: '',
    ownAmount: '',
    ownTone: 'neutral',
    lastRound: '',
    lastRoundTone: 'neutral',
    leftPair: '',
    rightPair: '',
    leftScore: '',
    rightScore: '',
    rightIsOwn: false,
  };

  if (isWattenTable(table)) {
    const settings = table.settings.watten;
    const current = table.watten?.current;
    if (!settings || !current)
      return { ...base, mode: 'watten', detail: 'Wer spielt mit wem?' };
    const ownTeam = current.teams.findIndex((pair) =>
      pair.includes(ownId ?? ''),
    );
    const right: WattenTeam = ownTeam === 0 ? 0 : 1;
    const left = otherTeam(right);
    const pairLabel = (team: WattenTeam) =>
      current.teams[team]
        .map((id) => (id === ownId ? 'Du' : name(id)))
        // "Du" first, as one says it at the table.
        .sort((a, b) => Number(b === 'Du') - Number(a === 'Du'))
        .join(' / ');
    const score = wattenScore(current);
    return {
      ...base,
      mode: 'watten',
      detail: `Partie ${current.number} · bis ${settings.targetPoints}`,
      raisedStake:
        current.stake !== undefined
          ? formatLockScreenAmount(partieStake(current, settings))
          : '',
      leftPair: pairLabel(left),
      rightPair: pairLabel(right),
      leftScore: String(score[left]),
      rightScore: String(score[right]),
      rightIsOwn: ownTeam >= 0,
    };
  }

  if (!isSchafkopfTable(table)) return null;
  const played = state.rounds.filter(isPlayedRound);
  const placedCoins = table.placedLegerPlayerIds?.length ?? 0;
  const leger = table.settings.bonusRules.leger;
  const multiplier =
    (leger.enabled ? leger.value ** placedCoins : 1) *
    (table.turboRamschEnabled ? 2 : 1);
  const summary: LockScreenSummary = {
    ...base,
    detail: `Schafkopf · Spiel ${played.length + 1}`,
    dealer: name(
      getCurrentDealerId(table, state.players, state.rounds.length) ??
        undefined,
    ),
    factor: multiplier >= 2 ? `${multiplier}×` : '',
  };

  if (ownId) {
    let open = 0;
    try {
      open =
        outstandingBalances(state.balances, table.interimPayments).find(
          (balance) => balance.playerId === ownId,
        )?.amount ?? 0;
    } catch {
      open = 0;
    }
    if (Math.round(open * 100) !== 0) {
      summary.ownLabel = open > 0 ? 'Du bekommst' : 'Du zahlst';
      summary.ownAmount = formatLockScreenAmount(open);
      summary.ownTone = open > 0 ? 'positive' : 'negative';
    }
  }

  const last = played.at(-1);
  if (last) {
    const gameType = formatRoundGameType(last.gameType, last.suit);
    const winners = roundWinnerIds(last);
    if (ownId && winners.includes(ownId)) {
      summary.lastRound = `Gewonnen · ${gameType}`;
      summary.lastRoundTone = 'positive';
    } else if (ownId && last.loserIds.includes(ownId)) {
      summary.lastRound = `Verloren · ${gameType}`;
      summary.lastRoundTone = 'negative';
    } else {
      summary.lastRound = `${joinNames(winners.map(name))} · ${gameType}`;
    }
  }
  return summary;
}

/** Whether two summaries show the same thing, to skip needless updates. */
export function sameLockScreenSummary(
  a: LockScreenSummary | null,
  b: LockScreenSummary | null,
) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * A tap opens the game entry (#20). It is Schafkopf only, so a Watten table
 * just opens the app where it was.
 */
export const lockScreenTapURL = (summary: Pick<LockScreenSummary, 'mode'>) =>
  summary.mode === 'schafkopf' ? quickRoundURL : undefined;
