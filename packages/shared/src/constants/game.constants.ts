/** There is no maximum bet: only a minimum is enforced. */
export const BET_LIMITS = {
  min: '0.10',
} as const;

export const MINES = {
  gridSize: 25,
  minMines: 5,
  maxMines: 24,
  minCashoutReveals: 3,
} as const;

export const CHICKEN = {
  // The road ends at the last lane paying no more than this; reaching it
  // cashes the round out automatically.
  maxMultiplier: 15,
  minCashoutMultiplier: 2,
  ramp: { start: 0.8, lanes: 5 },
  modes: {
    low: { hazard: 0.2 },
    medium: { hazard: 0.3 },
    high: { hazard: 0.5 },
    extreme: { hazard: 0.7 },
    hardcore: { hazard: 0.85 },
  },
} as const;

export type ChickenMode = keyof typeof CHICKEN.modes;

export function chickenHazardAt(mode: ChickenMode, lane: number): number {
  const { start, lanes } = CHICKEN.ramp;
  const progress = Math.min(1, (lane - 1) / (lanes - 1));
  return CHICKEN.modes[mode].hazard * (start + (1 - start) * progress);
}

export const AVIA = {
  maxMultiplier: 10_000,
  events: [
    { kind: 'add025', label: '+0.25', mul: 1, add: 0.25 },
    { kind: 'add05', label: '+0.5', mul: 1, add: 0.5 },
    { kind: 'add1', label: '+1', mul: 1, add: 1 },
    { kind: 'add2', label: '+2', mul: 1, add: 2 },
    { kind: 'add5', label: '+5', mul: 1, add: 5 },
    { kind: 'x2', label: 'x2', mul: 2, add: 0 },
    { kind: 'x3', label: 'x3', mul: 3, add: 0 },
    { kind: 'x5', label: 'x5', mul: 5, add: 0 },
    { kind: 'x10', label: 'x10', mul: 10, add: 0 },
    { kind: 'rocket', label: 'x0.5', mul: 0.5, add: 0 },
    { kind: 'bomb', label: 'x0.25', mul: 0.25, add: 0 },
  ],
  modes: {
    slow: {
      flightEvents: { min: 10, max: 16 },
      weights: {
        add025: 12, add05: 9, add1: 4, add2: 1.2, add5: 0.3,
        x2: 2.5, x3: 0.7, x5: 0.15, x10: 0.03, rocket: 9, bomb: 2,
      },
    },
    fast: {
      flightEvents: { min: 8, max: 13 },
      weights: {
        add025: 8, add05: 7, add1: 4.5, add2: 2, add5: 0.8,
        x2: 3.5, x3: 1.2, x5: 0.4, x10: 0.1, rocket: 11, bomb: 3.5,
      },
    },
    turbo: {
      flightEvents: { min: 6, max: 10 },
      weights: {
        add025: 4, add05: 5, add1: 4, add2: 3, add5: 1.6,
        x2: 4, x3: 2, x5: 0.8, x10: 0.25, rocket: 12, bomb: 5,
      },
    },
  },
  // Landing spots multiply the flight. The landing chance is priced off
  // E[flight] × E[spot] (aviaLandingChance), so richer spots mean fewer
  // landings at the same RTP. These (E[spot] 2.15, up from 1.35) cut every
  // mode's landing chance by ~37% — fewer wins, each worth more — while
  // turbo stays above the 5% floor the pricing test holds.
  spots: [
    { id: 'carrier', label: 'Carrier', mul: 1.5, weight: 6 },
    { id: 'island', label: 'Island', mul: 2.5, weight: 3 },
    { id: 'rig', label: 'Oil rig', mul: 5, weight: 1 },
  ],
  safeLanding: { fee: 5 },
} as const;

export const AVIA_SPOT_CURSOR = 1000;

export type AviaEventKind = (typeof AVIA.events)[number]['kind'];
export type AviaMode = keyof typeof AVIA.modes;
export type AviaSpotId = (typeof AVIA.spots)[number]['id'];

export interface AviaEventSpec {
  kind: AviaEventKind;
  label: string;
  mul: number;
  add: number;
  weight: number;
}

export function isAviaMode(value: unknown): value is AviaMode {
  return typeof value === 'string' && Object.hasOwn(AVIA.modes, value);
}

export function aviaEventTable(mode: AviaMode): AviaEventSpec[] {
  const weights = AVIA.modes[mode].weights as Record<AviaEventKind, number>;
  return AVIA.events
    .map((e) => ({ ...e, weight: weights[e.kind] ?? 0 }))
    .filter((e) => e.weight > 0);
}

export function aviaPick<T extends { weight: number }>(table: readonly T[], u: number): T {
  const total = table.reduce((sum, e) => sum + e.weight, 0);
  let roll = u * total;
  for (const entry of table) {
    roll -= entry.weight;
    if (roll < 0) return entry;
  }
  return table[table.length - 1];
}

export function aviaExpectedMultiplier(mode: AviaMode): number {
  const table = aviaEventTable(mode);
  const total = table.reduce((sum, e) => sum + e.weight, 0);
  const meanMul = table.reduce((s, e) => s + e.weight * e.mul, 0) / total;
  const meanAdd = table.reduce((s, e) => s + e.weight * e.add, 0) / total;
  const { min, max } = AVIA.modes[mode].flightEvents;
  let sum = 0;
  for (let n = min; n <= max; n += 1) {
    let m = 1;
    for (let i = 0; i < n; i += 1) m = meanMul * m + meanAdd;
    sum += m;
  }
  return sum / (max - min + 1);
}

export function aviaExpectedSpot(): number {
  const total = AVIA.spots.reduce((sum, s) => sum + s.weight, 0);
  return AVIA.spots.reduce((s, spot) => s + spot.weight * spot.mul, 0) / total;
}

export function aviaLandingChance(mode: AviaMode, edge: number): number {
  return (1 - edge) / (aviaExpectedMultiplier(mode) * aviaExpectedSpot());
}

export function aviaSafeLandingMaxStake(mode: AviaMode, edge: number): number {
  const rtp = 1 - edge;
  const value = aviaExpectedMultiplier(mode) * aviaExpectedSpot();
  if (value <= rtp) return Number.POSITIVE_INFINITY;
  return Math.floor(((rtp * AVIA.safeLanding.fee) / (value - rtp)) * 100) / 100;
}

export const CRASH = {
  bettingWindowMs: 5000,
  tickMs: 100,
  growthRatePerSec: 0.078,
  maxMultiplier: 1_000_000,
} as const;

export const ROULETTE_RED: ReadonlySet<number> = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export const ROULETTE_WHEEL_ORDER: readonly number[] = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
  16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

export const PLINKO_TABLES: Record<
  'LOW' | 'MEDIUM' | 'HIGH',
  Record<number, number[]>
> = {
  LOW: {
    8: [5.18, 1.94, 1.02, 0.93, 0.47, 0.93, 1.02, 1.94, 5.18],
    12: [10.37, 3.11, 1.67, 1.44, 0.93, 0.93, 0.46, 0.93, 0.93, 1.44, 1.67, 3.11, 10.37],
    16: [18.5, 10.4, 2.73, 1.7, 1.4, 1.15, 0.93, 0.93, 0.47, 0.93, 0.93, 1.15, 1.4, 1.7, 2.73, 10.4, 18.5],
  },
  MEDIUM: {
    8: [12.11, 2.8, 1.19, 0.66, 0.37, 0.66, 1.19, 2.8, 12.11],
    12: [32.35, 10.76, 3.91, 1.96, 0.93, 0.56, 0.28, 0.56, 0.93, 1.96, 3.91, 10.76, 32.35],
    16: [102.24, 38.1, 9.31, 4.64, 2.78, 1.41, 0.92, 0.46, 0.29, 0.46, 0.92, 1.41, 2.78, 4.64, 9.31, 38.1, 102.24],
  },
  HIGH: {
    8: [26.92, 3.73, 1.4, 0.27, 0.19, 0.27, 1.4, 3.73, 26.92],
    12: [157.79, 22.29, 7.5, 1.87, 0.65, 0.18, 0.19, 0.18, 0.65, 1.87, 7.5, 22.29, 157.79],
    16: [929.5, 120.83, 24.18, 8.37, 3.73, 1.86, 0.18, 0.18, 0.2, 0.18, 0.18, 1.86, 3.73, 8.37, 24.18, 120.83, 929.5],
  },
};

export const PLINKO_ROWS = [8, 12, 16] as const;
export type PlinkoRisk = 'LOW' | 'MEDIUM' | 'HIGH';

export type RoulettePocketColor = 'GREEN' | 'RED' | 'BLACK';

export function pocketColor(pocket: number): RoulettePocketColor {
  if (pocket === 0) return 'GREEN';
  return ROULETTE_RED.has(pocket) ? 'RED' : 'BLACK';
}

export const LIMBO = {
  minMultiplier: 1.01,
  maxMultiplier: 1_000_000,
} as const;

export const KENO_TILE_COUNT = 40;
export const KENO_DRAW_COUNT = 10;
export const KENO_MAX_PICKS = 10;

export const KENO_PAYTABLE: Record<number, Record<number, number>> = {
  1: { 0: 0, 1: 3.68 },
  2: { 0: 0, 1: 0.98, 2: 9.43 },
  3: { 0: 0, 1: 0, 2: 4.04, 3: 30.31 },
  4: { 0: 0, 1: 0, 2: 1.67, 3: 9.99, 4: 73.39 },
  5: { 0: 0, 1: 0, 2: 0, 3: 6.48, 4: 34.6, 5: 194.42 },
  6: { 0: 0, 1: 0, 2: 0, 3: 3, 4: 15, 5: 79.95, 6: 449.77 },
  7: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 10.88, 5: 54.43, 6: 272.08, 7: 1632.31 },
  8: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 5.18, 5: 25.96, 6: 129.64, 7: 648.39, 8: 4538.77 },
  9: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 22.3, 6: 89.22, 7: 371.69, 8: 1486.76, 9: 10407.31 },
  10: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 11.06, 6: 44.22, 7: 221.15, 8: 995.03, 9: 3316.91, 10: 22112.77 },
};

export const SLOTS_REELS = 5;
export const SLOTS_ROWS = 3;

export const SLOTS_SYMBOLS = [
  'CHERRY',
  'LEMON',
  'ORANGE',
  'PLUM',
  'BELL',
  'BAR',
  'SEVEN',
  'WILD',
] as const;

export type SlotSymbol = (typeof SLOTS_SYMBOLS)[number];

export const SLOTS_WEIGHTS: Record<SlotSymbol, number> = {
  CHERRY: 22,
  LEMON: 20,
  ORANGE: 18,
  PLUM: 15,
  BELL: 11,
  BAR: 7,
  SEVEN: 4,
  WILD: 3,
};

export const SLOTS_PAYTABLE: Record<SlotSymbol, Record<3 | 4 | 5, number>> = {
  CHERRY: { 3: 5, 4: 23, 5: 94 },
  LEMON: { 3: 7, 4: 27, 5: 141 },
  ORANGE: { 3: 10, 4: 34, 5: 164 },
  PLUM: { 3: 11, 4: 52, 5: 211 },
  BELL: { 3: 17, 4: 66, 5: 257 },
  BAR: { 3: 28, 4: 141, 5: 516 },
  SEVEN: { 3: 52, 4: 257, 5: 2343 },
  WILD: { 3: 235, 4: 937, 5: 9372 },
};

export const SLOTS_PAYLINES: readonly (readonly number[])[] = [
  [0, 0, 0, 0, 0],
  [1, 1, 1, 1, 1],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
] as const;

export const SLOTS_PAYLINE_NAMES = [
  'Top row',
  'Middle row',
  'Bottom row',
  'V shape',
  'Inverted V',
] as const;

export const PASSWORD_POLICY = {
  minLength: 8,
  maxLength: 200,
} as const;

export interface PasswordProblem {
  code: 'too_short' | 'too_long' | 'missing_uppercase' | 'missing_lowercase' | 'missing_digit';
  message: string;
}

export function passwordProblems(password: string): PasswordProblem[] {
  const problems: PasswordProblem[] = [];
  if (password.length < PASSWORD_POLICY.minLength) {
    problems.push({
      code: 'too_short',
      message: `At least ${PASSWORD_POLICY.minLength} characters`,
    });
  }
  if (password.length > PASSWORD_POLICY.maxLength) {
    problems.push({
      code: 'too_long',
      message: `At most ${PASSWORD_POLICY.maxLength} characters`,
    });
  }
  if (!/[A-Z]/.test(password)) {
    problems.push({ code: 'missing_uppercase', message: 'An uppercase letter' });
  }
  if (!/[a-z]/.test(password)) {
    problems.push({ code: 'missing_lowercase', message: 'A lowercase letter' });
  }
  if (!/[0-9]/.test(password)) {
    problems.push({ code: 'missing_digit', message: 'A number' });
  }
  return problems;
}

export function isPasswordAcceptable(password: string): boolean {
  return passwordProblems(password).length === 0;
}


// Draw dates live in the Tournament table ('urus' and 'mega').
export const GIVEAWAY = {
  wagerPerTicket: 100,
} as const;

// The $500,000 draw on the Free Money page. Crossing the whole Chicken Road
// on a stake of at least minBetUsd earns one Mega ticket, and a bigger stake
// earns no more. There is a single prize. Wagering earns nothing here, and
// Mega tickets never enter the Urus giveaway above.
export const MEGA_DRAW = {
  prizeUsd: 500_000,
  ticketsPerMega: 100,
  minBetUsd: 1,
} as const;
