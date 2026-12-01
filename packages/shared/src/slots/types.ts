// The slot framework's contract. A game is a SlotGameConfig: grid, symbols,
// per-reel weights, paytable, pay mode and feature rules. The engine
// (engine.ts) turns a config plus a `float(cursor)` source into a fully
// decided round, so the server and the browser verifier run identical code.

export type FloatSource = (cursor: number) => number;

export type PayMode = 'scatterPays' | 'cluster' | 'lines' | 'ways';

export type SymbolKind =
  /** Pays through the pay mode. */
  | 'regular'
  /** Substitutes for regular symbols in cluster, lines and ways. */
  | 'wild'
  /** Never pays as a regular; counted on the settled grid for scatter pays and free spins. */
  | 'scatter'
  /** Carries a value drawn when it lands; stays through tumbles; multiplies the spin's win. */
  | 'multiplier';

export interface SlotSymbolDef {
  /** One character: grids are stored as one string per reel. */
  id: string;
  kind: SymbolKind;
  /** Art lives at /public/slots/<game>/<art>.svg. */
  art: string;
}

/** Symbol id → weight. */
export type WeightTable = Readonly<Record<string, number>>;

/** One table for every reel, or one table per reel (length = cols). */
export type ReelSet = WeightTable | readonly WeightTable[];

/**
 * Ascending [minimum count, value] pairs; a count takes the highest tier it
 * reaches. Pays are × total bet.
 */
export type Tiers = ReadonlyArray<readonly [number, number]>;

/** [value, weight] pairs for a multiplier symbol. */
export type ValueWeights = ReadonlyArray<readonly [number, number]>;

export interface FreeSpinRules {
  scatter: string;
  /** Scatters on a settled base grid → free spins awarded. */
  trigger: Tiers;
  /** Scatters on a settled free-spin grid → extra spins. */
  retrigger?: Tiers;
  /** No round ever awards more than this many free spins in total. */
  maxTotal: number;
}

export interface MultiplierRules {
  symbol: string;
  values: { base: ValueWeights; free: ValueWeights };
  /**
   * In free spins, the orbs of every winning spin add to a running total,
   * and that total multiplies the spin's win. Otherwise (and always in the
   * base game) a winning spin is multiplied by the sum of its own orbs.
   */
  accumulateInFree: boolean;
}

export interface BuyRules {
  /** Cost × bet. */
  cost: number;
  /** A bought round is this many free spins, no base spin. */
  spins: number;
}

export interface RtpCalibration {
  /** The RTP this game is set to. Change this one number to move it. */
  target: number;
  /** The target that `scale` was calibrated for. */
  calibratedAt: number;
  /** Paytable scale that, with `calibratedAt`, measured on target. */
  scale: number;
}

export interface SlotGameConfig {
  id: string;
  /** The Prisma GameType this game settles as. */
  gameType: string;
  cols: number;
  rows: number;
  symbols: readonly SlotSymbolDef[];
  payMode: PayMode;
  /** Regular symbol id → pay tiers. Raw: multiplied by the RTP scale, rounded to 0.01. */
  paytable: Readonly<Record<string, Tiers>>;
  /** Lines mode: one row index per reel, per line. */
  lines?: ReadonlyArray<readonly number[]>;
  reels: { base: ReelSet; free: ReelSet };
  /** Winning symbols are removed, the rest fall, new ones drop in, until nothing pays. */
  tumble: boolean;
  /** Raw pays for scatters on a settled base grid (scaled like the paytable). */
  scatterPays?: Tiers;
  freeSpins?: FreeSpinRules;
  multiplier?: MultiplierRules;
  buy?: BuyRules;
  /** The whole round, base spin plus every free spin, never pays more than this × bet. */
  maxWin: number;
  rtp: RtpCalibration;
  /** A safety stop for tumble chains. */
  maxTumbles?: number;
}

// ── results ─────────────────────────────────────────────────────────────

/** [col, row]; row 0 is the top of the reel. */
export type Cell = [number, number];

/** A grid: one string per reel, top to bottom, plus the value on each multiplier. */
export interface Snapshot {
  reels: string[];
  /** [col, row, value] for every multiplier symbol on the grid. */
  mult: Array<[number, number, number]>;
}

export interface SlotWin {
  symbol: string;
  /** Matching symbols (scatter/cluster), line length (lines) or reels matched (ways). */
  count: number;
  cells: Cell[];
  /** × bet, before multipliers. */
  pay: number;
  line?: number;
  ways?: number;
}

export interface TumbleStep {
  wins: SlotWin[];
  /** What this step's wins pay, × bet, before multipliers. */
  pay: number;
  /** The grid after the winners left and new symbols dropped in (null when tumble is off). */
  board: Snapshot | null;
}

export interface SlotSpinRecord {
  kind: 'base' | 'free';
  initialBoard: Snapshot;
  steps: TumbleStep[];
  /** Scatters on the settled grid. */
  scatters: number;
  /** Sum of the multiplier values on the settled grid. */
  orbSum: number;
  /** What the spin's line/cluster win was multiplied by (1 when nothing applied). */
  applied: number;
  /** Free spins: the running total multiplier after this spin. */
  totalMultiplier: number;
  scatterPay: number;
  /** What this spin paid, × bet, after multipliers and the cap. */
  win: number;
  /** Free spins this spin added. */
  awarded: number;
}

export interface SlotRound {
  game: string;
  bought: boolean;
  spins: SlotSpinRecord[];
  /** Whole round, × bet, capped at maxWin. */
  multiplier: number;
  baseWin: number;
  freeWin: number;
  maxWin: boolean;
  freeSpinsAwarded: number;
  freeSpinsPlayed: number;
  tumbles: number;
  /** The last grid shown, for bet details and replays. */
  finalBoard: Snapshot;
  /** Draws consumed. */
  draws: number;
}
