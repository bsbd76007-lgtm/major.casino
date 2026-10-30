export const BET_LIMITS = {
  min: '0.10',
  max: '10000.00',
} as const;

export const MINES = {
  gridSize: 25,
  minMines: 5,
  maxMines: 24,
  minCashoutReveals: 3,
} as const;

export const CHICKEN = {
  maxMultiplier: 10_000,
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
  spots: [
    { id: 'carrier', label: 'Carrier', mul: 1, weight: 6 },
    { id: 'island', label: 'Island', mul: 1.5, weight: 3 },
    { id: 'rig', label: 'Oil rig', mul: 3, weight: 1 },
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
    8: [5.29, 1.99, 1.04, 0.95, 0.48, 0.95, 1.04, 1.99, 5.29],
    12: [9.5, 2.85, 1.54, 1.32, 1.05, 0.95, 0.47, 0.95, 1.05, 1.32, 1.54, 2.85, 9.5],
    16: [15.19, 8.54, 1.9, 1.31, 1.33, 1.14, 1.04, 0.95, 0.48, 0.95, 1.04, 1.14, 1.33, 1.31, 1.9, 8.54, 15.19],
  },
  MEDIUM: {
    8: [12.37, 2.87, 1.22, 0.67, 0.38, 0.67, 1.22, 2.87, 12.37],
    12: [31.33, 10.42, 3.8, 1.9, 1.04, 0.57, 0.29, 0.57, 1.04, 1.9, 3.8, 10.42, 31.33],
    16: [104.46, 38.93, 9.51, 4.73, 2.84, 1.44, 0.94, 0.47, 0.3, 0.47, 0.94, 1.44, 2.84, 4.73, 9.51, 38.93, 104.46],
  },
  HIGH: {
    8: [27.5, 3.81, 1.43, 0.28, 0.19, 0.28, 1.43, 3.81, 27.5],
    12: [161.22, 22.77, 7.66, 1.91, 0.66, 0.19, 0.19, 0.19, 0.66, 1.91, 7.66, 22.77, 161.22],
    16: [949.71, 123.46, 24.71, 8.55, 3.8, 1.9, 0.18, 0.19, 0.2, 0.19, 0.18, 1.9, 3.8, 8.55, 24.71, 123.46, 949.71],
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
  1: { 0: 0, 1: 3.76 },
  2: { 0: 0, 1: 1, 2: 9.63 },
  3: { 0: 0, 1: 0, 2: 4.13, 3: 30.97 },
  4: { 0: 0, 1: 0, 2: 1.71, 3: 10.21, 4: 74.99 },
  5: { 0: 0, 1: 0, 2: 0, 3: 6.62, 4: 35.35, 5: 198.65 },
  6: { 0: 0, 1: 0, 2: 0, 3: 3.07, 4: 15.33, 5: 81.69, 6: 459.55 },
  7: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 11.12, 5: 55.61, 6: 277.99, 7: 1667.8 },
  8: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 5.29, 5: 26.52, 6: 132.46, 7: 662.49, 8: 4637.44 },
  9: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 22.78, 6: 91.16, 7: 379.77, 8: 1519.08, 9: 10633.56 },
  10: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 11.3, 6: 45.18, 7: 225.96, 8: 1016.66, 9: 3389.02, 10: 22593.48 },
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
  CHERRY: { 3: 5, 4: 24, 5: 96 },
  LEMON: { 3: 7, 4: 28, 5: 144 },
  ORANGE: { 3: 10, 4: 35, 5: 168 },
  PLUM: { 3: 11, 4: 53, 5: 216 },
  BELL: { 3: 17, 4: 67, 5: 263 },
  BAR: { 3: 29, 4: 144, 5: 527 },
  SEVEN: { 3: 53, 4: 263, 5: 2395 },
  WILD: { 3: 240, 4: 958, 5: 9580 },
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


export const GIVEAWAY = {
  startsAt: Date.UTC(2026, 9, 29, 0, 0, 0),
  drawAt: Date.UTC(2026, 11, 31, 20, 0, 0),
  wagerPerTicket: 100,
} as const;
