export type Player = {
  isPaused?: boolean;
  id: string;
  name: string;
  isLocal: boolean;
  userId?: string;
  /** The guest's own seat at a table created without an account. */
  guestSelf?: boolean;
};

export type TableGameTypeId =
  | 'rufspiel'
  | 'solo'
  | 'wenz'
  | 'farbwenz'
  | 'geier'
  | 'farbgeier'
  | 'ramsch'
  | 'bettel'
  | 'hochzeit'
  | 'kreuzbock'
  | 'stock';
export type GameType = TableGameTypeId | 'sauspiel' | 'custom' | 'watten';
export type CardSuit = 'eichel' | 'gras' | 'herz' | 'schellen';

export type BonusRuleId =
  | 'laufende'
  | 'schneider'
  | 'schwarz'
  | 'stoss'
  | 'leger';

export type TableSettingEntry = {
  enabled: boolean;
  value: number;
  mode: 'price' | 'multiplier';
};

export type TableSettings = {
  misdealPenaltyEnabled?: boolean;
  stockStakeConfigured?: boolean;
  gameRules?: Partial<Record<TableGameTypeId, GameRuleOptions>>;
  games: Record<TableGameTypeId, TableSettingEntry>;
  bonusRules: Record<BonusRuleId, TableSettingEntry>;
  /** Only on Watten tables (see utils/watten). */
  watten?: WattenSettings;
};

/** Rules of a Watten table, fixed for the whole evening. */
export type WattenSettings = {
  /** A Partie ends when a pair reaches these points (13, 15, …). */
  targetPoints: number;
  /** A pair is "gespannt" from these points on; usually target − 2. */
  tensionAt: number;
  /** Euro each loser pays per Partie before the factor. */
  stakePerLoser: number;
  /** Losers end with 0 points. value = factor (2). */
  schneider: TableSettingEntry;
  /** Winners came back from 0 against a gespannt pair. value = factor (4). */
  retourSchneider: TableSettingEntry;
  /**
   * Who enters the points: each pair at its own end ('teams', the default
   * when missing) or one person for both ('single'). Only the starting view;
   * the counting screen can still switch.
   */
  entry?: WattenEntryMode;
  /**
   * Who draws the Gespannt-Strich: the app as soon as a pair is gespannt
   * ('auto', the default when missing) or the players by hand ('manual').
   * By hand only the drawn Strich counts as gespannt for the Retourschneider.
   */
  tensionMark?: WattenTensionMark;
};

export type WattenTensionMark = 'auto' | 'manual';

export type WattenEntryMode = 'teams' | 'single';

export type WattenTeam = 0 | 1;
export type WattenPair = [string, string];

/** One hand played: the winning pair and what it was worth. */
export type WattenHand = {
  id: string;
  team: WattenTeam;
  points: number;
  createdAt: string;
  actor: RoundHistoryActor;
  deletedAt?: string;
};

/** A Gespannt-Strich drawn by hand. */
export type WattenMark = {
  id: string;
  team: WattenTeam;
  /** Drawn after this many entries of hands (deleted ones included). */
  afterHands: number;
  createdAt: string;
  actor: RoundHistoryActor;
  deletedAt?: string;
};

/** Hands until one pair reaches the target. Only a finished Partie brings money. */
export type WattenPartie = {
  id: string;
  number: number;
  teams: [WattenPair, WattenPair];
  hands: WattenHand[];
  /** Strokes drawn by hand (tensionMark 'manual'). */
  marks?: WattenMark[];
  /** Euro per loser for this Partie when raised above the table amount. */
  stake?: number;
  finishedAt?: string;
  /** The money round booked for this Partie. */
  roundId?: string;
  /** A half Partie dropped when the evening ended. */
  discardedAt?: string;
};

export type WattenState = {
  current?: WattenPartie;
  /** Finished or discarded Partien, oldest first. */
  partien: WattenPartie[];
};

export type WattenResult = {
  partieId: string;
  score: [number, number];
  factor: number;
  reason?: 'schneider' | 'retourSchneider';
  target: number;
};

export type GameRuleOptions = {
  bonuses: Record<BonusRuleId, boolean>;
  laufendeMin: number;
  laufendeMax: number;
  ramschJungfrau: boolean;
  ramschDurchmarsch: boolean;
};
export type StockAction =
  | 'deposit'
  | 'payout'
  | 'double'
  | 'refund'
  | 'carryOut'
  | 'carryIn';

export type InterimPayment = {
  id: string;
  fromPlayerId: string;
  toPlayerId: string;
  amount: number;
  createdAt: string;
  voidedAt?: string;
};

export type GameTable = {
  misdeals?: {
    id: string;
    playerId: string;
    occurredAt: string;
    actor: RoundHistoryActor;
    penaltyRoundId?: string;
  }[];
  shared?: {
    role?: 'read' | 'write';
    members?: { userId: string; role: 'read' | 'write' }[];
    userId: string;
    code?: string;
    ownerId?: string;
    version: number;
    baseline: string;
    updatedAt: string;
  };
  roundHistory?: RoundHistoryEvent[];
  interimPayments?: InterimPayment[];
  settlementRevisions?: {
    id: string;
    occurredAt: string;
    actor: RoundHistoryActor;
    balances: PlayerBalance[];
    settlements: Settlement[];
    carriedPaymentIds: string[];
  }[];
  id: string;
  hashCode: string;
  name: string;
  /**
   * Game mode. Missing means Schafkopf. Newer app versions may write other
   * modes; this version keeps such tables untouched and hides them
   * (see utils/tableMode).
   */
  mode?: 'schafkopf' | 'watten' | (string & {});
  /** Only on Watten tables (see utils/watten). */
  watten?: WattenState;
  createdAt: string;
  isActive: boolean;
  isFavorite?: boolean;
  sortOrder?: number;
  settings: TableSettings;
  dealerId?: string;
  turboRamschEnabled?: boolean;
  placedLegerPlayerIds?: string[];
};

export type GameRound = {
  misdealPlayerId?: string;
  stockRulesVersion?: 1;
  stockBeforeCents?: number;
  stockAfterCents?: number;
  participantIds?: string[];
  seatOrderIds?: string[];
  customAmounts?: PlayerBalance[];
  suit?: CardSuit;
  id: string;
  tableId: string;
  winnerId: string;
  winnerIds?: string[];
  loserIds: string[];
  amount: number;
  gameType: GameType;
  settingsSnapshot: TableSettings;
  createdAt: string;
  tariffOptions?: RoundTariffOptions;
  stockAction?: StockAction;
  stockCompletesDeal?: boolean;
  declarerId?: string;
  partnerId?: string;
  declarerWon?: boolean;
  roundContext?: RoundContext;
  updatedAt?: string;
  /** Set on the money round of a Watten Partie. */
  wattenResult?: WattenResult;
};

export type RoundHistoryActor =
  | { kind: 'account'; id: string; name: string }
  | { kind: 'local'; name: string };

export type RoundHistoryEvent = {
  undoOfEventId?: string;
  turnBefore?: RoundTurnState;
  turnAfter?: RoundTurnState;
  id: string;
  roundId: string;
  sequence: number;
  occurredAt: string;
  action: 'created' | 'updated' | 'deleted' | 'restored';
  actor: RoundHistoryActor;
  players: { id: string; name: string }[];
  before?: GameRound;
  after?: GameRound;
  causeRoundId?: string;
  /** Order before deletion, including legacy rounds without creation events. */
  roundOrderIds?: string[];
};

export type RoundTurnState = {
  signature: string;
  dealerId?: string;
  legerPlayerIds: string[];
  turboRamsch: boolean;
};

export type RoundTariffOptions = {
  jungfrauen?: number;
  durchmarsch?: boolean;
  laufende: number;
  schneider: boolean;
  schwarz: boolean;
  stoss: number;
  legerCount: number;
  turboRamsch: boolean;
};

export type RoundContext = {
  completesDeal?: boolean;
  dealerIdBefore: string;
  legerPlayerIds: string[];
  turboRamsch: boolean;
};

export type PlayerBalance = {
  playerId: string;
  amount: number;
};

export type Settlement = {
  id: string;
  fromPlayerId: string;
  toPlayerId: string;
  amount: number;
  isPaid: boolean;
};

export type ArchivedTable = {
  currentTable: GameTable;
  players: Player[];
  rounds: GameRound[];
  balances: PlayerBalance[];
  settlements: Settlement[];
  archivedAt: string;
};

export type CreateTablePayload = {
  existingHashCodes?: string[];
  name: string;
  players: Player[];
  settings?: TableSettings;
};

export type CreateRoundPayload = {
  misdealPlayerId?: string;
  declarerWon?: boolean;
  participantIds?: string[];
  participationRevision?: string;
  customAmounts?: PlayerBalance[];
  clearPartyMetadata?: boolean;
  legerPlayerIds?: string[];
  suit?: CardSuit;
  stockAction?: StockAction;
  stockCompletesDeal?: boolean;
  declarerId?: string;
  partnerId?: string;
  winnerId: string;
  winnerIds?: string[];
  loserIds: string[];
  amount: number;
  gameType: GameType;
  settingsSnapshot?: TableSettings;
  tariffOptions?: RoundTariffOptions;
};

export type ArchivedGameDay = {
  table: GameTable;
  players: Player[];
  rounds: GameRound[];
  balances: PlayerBalance[];
  settlements: Settlement[];
  completedAt: string | null;
};
