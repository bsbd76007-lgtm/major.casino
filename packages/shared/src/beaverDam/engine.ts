// Beaver Dam round logic. Pure and synchronous: every random draw comes from
// `float(cursor)` with a cursor that counts up from 0 across the whole round,
// so the server (HMAC via Node's crypto) and the browser verifier (a pure-JS
// HMAC) rebuild the identical round from the same seeds. Nothing here may
// read the clock, Math.random or any I/O.
//
// A round is one paid spin plus every free spin it triggers:
//   fill the grid → collect every group of 4+ same-colour fruit touching side
//   by side (each colour by its own beaver) → planks touching a collected
//   group are collected too and fill the floor meter → enough planks break
//   the floor and the grid grows a row and a column → the survivors fall,
//   new tiles drop in, repeat until nothing connects.
// Bonus symbols left on the settled grid award free spins. The grid size and
// the plank meter carry through the free spins of this round and are never
// carried into the next paid spin.

import {
  BEAVER_DAM_BONUS_TO_TRIGGER,
  BEAVER_DAM_COLOURS,
  BEAVER_DAM_FLOOR_THRESHOLDS,
  BEAVER_DAM_FREE_SPINS_AWARD,
  BEAVER_DAM_FREE_SPINS_MAX,
  BEAVER_DAM_GRID_MULTIPLIERS,
  BEAVER_DAM_MAX_CASCADES,
  BEAVER_DAM_MAX_SIZE,
  BEAVER_DAM_MAX_WIN,
  BEAVER_DAM_MIN_GROUP,
  BEAVER_DAM_START_SIZE,
  BEAVER_DAM_TIER_VALUES,
  BEAVER_DAM_TIERS,
  BEAVER_DAM_VALUE_SCALE,
  BEAVER_DAM_WEIGHTS,
  BLANK,
  BONUS,
  FRUIT_CODES,
  PLANK,
  type BeaverDamWeights,
} from './config';

export type FloatSource = (cursor: number) => number;

export interface BeaverDamRules {
  startSize: number;
  maxSize: number;
  minGroup: number;
  floorThresholds: readonly number[];
  bonusToTrigger: number;
  freeSpinsAward: number;
  freeSpinsMax: number;
  maxCascades: number;
  maxWin: number;
  /** Free spins: side length → what a collection on that grid pays ×. */
  gridMultipliers: Readonly<Record<number, number>>;
  tierValues: readonly number[];
  valueScale: number;
  weights: { base: BeaverDamWeights; free: BeaverDamWeights };
}

export const DEFAULT_RULES: BeaverDamRules = {
  startSize: BEAVER_DAM_START_SIZE,
  maxSize: BEAVER_DAM_MAX_SIZE,
  minGroup: BEAVER_DAM_MIN_GROUP,
  floorThresholds: BEAVER_DAM_FLOOR_THRESHOLDS,
  bonusToTrigger: BEAVER_DAM_BONUS_TO_TRIGGER,
  freeSpinsAward: BEAVER_DAM_FREE_SPINS_AWARD,
  freeSpinsMax: BEAVER_DAM_FREE_SPINS_MAX,
  maxCascades: BEAVER_DAM_MAX_CASCADES,
  maxWin: BEAVER_DAM_MAX_WIN,
  gridMultipliers: BEAVER_DAM_GRID_MULTIPLIERS,
  tierValues: BEAVER_DAM_TIER_VALUES,
  valueScale: BEAVER_DAM_VALUE_SCALE,
  weights: BEAVER_DAM_WEIGHTS,
};

/** [row, col]; row 0 is the top of the grid. */
export type CellPos = [number, number];

export interface Collection {
  colour: number;
  /** The group's cells in reading order. */
  cells: CellPos[];
  /**
   * The beaver's walk across the group: consecutive positions are side by
   * side, it starts at the group's first cell and visits every cell (a
   * depth-first walk, so it may step back over a tile it already took).
   */
  path: CellPos[];
  /** Sum of the group's tile values, × bet, before the grid multiplier. */
  value: number;
}

export interface CascadeStep {
  collections: Collection[];
  /** Planks taken this step (touching a collected group). */
  planks: CellPos[];
  /** The grid multiplier this step's collections paid at (1 in the base game). */
  multiplier: number;
  /** What this step paid, × bet: collection values × multiplier, after the round cap. */
  win: number;
  /** Planks collected in the round so far, after this step. */
  meter: number;
  /** Set when this step broke a floor: the new side length. */
  grewTo: number | null;
  /** The grid after the fall and refill (absent when the cap ended the round here). */
  board: string[] | null;
}

export interface SpinRecord {
  kind: 'base' | 'free';
  /** Side length when the spin started. */
  size: number;
  /** The grid as first dropped in. */
  initialBoard: string[];
  steps: CascadeStep[];
  /** Bonus symbols on the settled grid. */
  bonusCount: number;
  /** Free spins this spin added (after the 50 cap). */
  awarded: number;
  /** What this spin paid, × bet. */
  win: number;
}

export interface BeaverDamRound {
  spins: SpinRecord[];
  /** The whole round, × bet, capped at maxWin. */
  multiplier: number;
  baseWin: number;
  freeWin: number;
  maxWin: boolean;
  freeSpinsAwarded: number;
  freeSpinsPlayed: number;
  cascades: number;
  finalSize: number;
  /** The last grid shown, for bet details and replays. */
  finalBoard: string[];
  /** Draws consumed — the next cursor. */
  draws: number;
}

// ── symbols ─────────────────────────────────────────────────────────────

export function fruitCode(colour: number, tier: number): string {
  return FRUIT_CODES[colour * BEAVER_DAM_TIERS + tier];
}

export function decodeCell(code: string):
  | { kind: 'fruit'; colour: number; tier: number }
  | { kind: 'blank' | 'plank' | 'bonus' } {
  const i = FRUIT_CODES.indexOf(code);
  if (i >= 0) return { kind: 'fruit', colour: Math.floor(i / BEAVER_DAM_TIERS), tier: i % BEAVER_DAM_TIERS };
  if (code === PLANK) return { kind: 'plank' };
  if (code === BONUS) return { kind: 'bonus' };
  return { kind: 'blank' };
}

function colourOf(code: string): number {
  const i = FRUIT_CODES.indexOf(code);
  return i < 0 ? -1 : Math.floor(i / BEAVER_DAM_TIERS);
}

function tierOf(code: string): number {
  return FRUIT_CODES.indexOf(code) % BEAVER_DAM_TIERS;
}

interface Table {
  codes: string[];
  cumulative: number[];
  total: number;
}

const tableCache = new WeakMap<BeaverDamWeights, Table>();

function tableFor(weights: BeaverDamWeights): Table {
  const cached = tableCache.get(weights);
  if (cached) return cached;
  const codes: string[] = [];
  const cumulative: number[] = [];
  let running = 0;
  const push = (code: string, w: number) => {
    if (w <= 0) return;
    running += w;
    codes.push(code);
    cumulative.push(running);
  };
  weights.fruit.forEach((tiers, colour) => tiers.forEach((w, tier) => push(fruitCode(colour, tier), w)));
  push(BLANK, weights.blank);
  push(PLANK, weights.plank);
  push(BONUS, weights.bonus);
  const table = { codes, cumulative, total: running };
  tableCache.set(weights, table);
  return table;
}

export function symbolFor(roll: number, weights: BeaverDamWeights): string {
  const t = tableFor(weights);
  const target = roll * t.total;
  for (let i = 0; i < t.cumulative.length; i += 1) {
    if (target < t.cumulative[i]) return t.codes[i];
  }
  return t.codes[t.codes.length - 1];
}

// ── grid helpers ────────────────────────────────────────────────────────

/** Mutable grid: grid[row][col], '' is an empty cell waiting to be filled. */
type Grid = string[][];

const toStrings = (g: Grid): string[] => g.map((row) => row.join(''));

const NEIGHBOURS: ReadonlyArray<CellPos> = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];

/**
 * Every group of at least `minGroup` same-colour fruit touching side by side.
 * Groups come out ordered by colour, then by their first cell in reading order.
 */
export function findGroups(board: readonly string[] | Grid, minGroup: number): Array<{ colour: number; cells: CellPos[] }> {
  const n = board.length;
  const at = (r: number, c: number) => board[r][c];
  const seen: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const groups: Array<{ colour: number; cells: CellPos[] }> = [];

  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (seen[r][c]) continue;
      const colour = colourOf(at(r, c));
      if (colour < 0) continue;
      const cells: CellPos[] = [];
      const stack: CellPos[] = [[r, c]];
      seen[r][c] = true;
      while (stack.length) {
        const [cr, cc] = stack.pop()!;
        cells.push([cr, cc]);
        for (const [dr, dc] of NEIGHBOURS) {
          const nr = cr + dr;
          const nc = cc + dc;
          if (nr < 0 || nc < 0 || nr >= n || nc >= n || seen[nr][nc]) continue;
          if (colourOf(at(nr, nc)) !== colour) continue;
          seen[nr][nc] = true;
          stack.push([nr, nc]);
        }
      }
      if (cells.length >= minGroup) {
        cells.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        groups.push({ colour, cells });
      }
    }
  }
  groups.sort((a, b) => a.colour - b.colour || a.cells[0][0] - b.cells[0][0] || a.cells[0][1] - b.cells[0][1]);
  return groups;
}

/**
 * The beaver's walk: depth-first from the group's first cell, trying
 * neighbours up, right, down, left, stepping back along the way it came when
 * stuck. Every consecutive pair is side by side. It stops on the last new
 * cell rather than walking all the way home.
 */
export function walkGroup(cells: readonly CellPos[]): CellPos[] {
  const key = (p: CellPos) => `${p[0]},${p[1]}`;
  const inGroup = new Set(cells.map(key));
  const visited = new Set<string>();
  const path: CellPos[] = [];
  const trail: CellPos[] = [];

  let current: CellPos = cells[0];
  visited.add(key(current));
  path.push(current);
  trail.push(current);

  while (visited.size < inGroup.size) {
    let next: CellPos | null = null;
    for (const [dr, dc] of NEIGHBOURS) {
      const cand: CellPos = [current[0] + dr, current[1] + dc];
      const k = key(cand);
      if (inGroup.has(k) && !visited.has(k)) {
        next = cand;
        break;
      }
    }
    if (next) {
      visited.add(key(next));
      trail.push(next);
      path.push(next);
      current = next;
    } else {
      trail.pop();
      current = trail[trail.length - 1];
      path.push(current);
    }
  }
  return path;
}

/** Survivors fall to the bottom of each column; empties ('') rise to the top. */
function applyGravity(grid: Grid): void {
  const n = grid.length;
  for (let c = 0; c < n; c += 1) {
    let write = n - 1;
    for (let r = n - 1; r >= 0; r -= 1) {
      if (grid[r][c] !== '') {
        const v = grid[r][c];
        grid[r][c] = '';
        grid[write][c] = v;
        write -= 1;
      }
    }
  }
}

/** Fill empty cells column by column, top to bottom — the draw order is part of the fairness contract. */
function refill(grid: Grid, draw: () => number, weights: BeaverDamWeights): void {
  const n = grid.length;
  for (let c = 0; c < n; c += 1) {
    for (let r = 0; r < n; r += 1) {
      if (grid[r][c] === '') grid[r][c] = symbolFor(draw(), weights);
    }
  }
}

/** The floor breaks: a new empty row under the grid and a new empty column on its right. */
function grow(grid: Grid): void {
  for (const row of grid) row.push('');
  grid.push(new Array<string>(grid.length + 1).fill(''));
}

function tileValue(code: string, rules: BeaverDamRules): number {
  return rules.tierValues[tierOf(code)] * rules.valueScale;
}

// Values are summed as floats in a fixed order, then rounded, on both server
// and client — IEEE arithmetic is identical in every JS engine, so the
// verifier reproduces the multiplier to the last digit.
const round8 = (x: number) => Math.round(x * 1e8) / 1e8;

// ── the round ───────────────────────────────────────────────────────────

export function playRound(float: FloatSource, rules: BeaverDamRules = DEFAULT_RULES): BeaverDamRound {
  let cursor = 0;
  const draw = () => float(cursor++);

  let size = rules.startSize;
  let meter = 0;
  let total = 0;
  let freeWin = 0;
  let capped = false;
  let freeLeft = 0;
  let freeAwarded = 0;
  let freePlayed = 0;
  let cascades = 0;
  let finalBoard: string[] = [];
  const spins: SpinRecord[] = [];

  const playSpin = (kind: 'base' | 'free'): SpinRecord => {
    const weights = kind === 'base' ? rules.weights.base : rules.weights.free;
    const grid: Grid = Array.from({ length: size }, () => new Array<string>(size).fill(''));
    refill(grid, draw, weights);
    const record: SpinRecord = {
      kind,
      size,
      initialBoard: toStrings(grid),
      steps: [],
      bonusCount: 0,
      awarded: 0,
      win: 0,
    };

    for (let i = 0; i < rules.maxCascades; i += 1) {
      const groups = findGroups(grid, rules.minGroup);
      if (groups.length === 0) break;
      cascades += 1;

      const collections: Collection[] = groups.map((g) => {
        let value = 0;
        for (const [r, c] of g.cells) value += tileValue(grid[r][c], rules);
        return { colour: g.colour, cells: g.cells, path: walkGroup(g.cells), value: round8(value) };
      });

      // Planks touching any collected cell, each once, in reading order.
      const plankKeys = new Set<number>();
      for (const col of collections) {
        for (const [r, c] of col.cells) {
          for (const [dr, dc] of NEIGHBOURS) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
            if (grid[nr][nc] === PLANK) plankKeys.add(nr * size + nc);
          }
        }
      }
      const planks: CellPos[] = [...plankKeys].sort((a, b) => a - b).map((k) => [Math.floor(k / size), k % size]);

      const multiplier = kind === 'free' ? (rules.gridMultipliers[size] ?? 1) : 1;
      let stepWin = round8(collections.reduce((s, col) => s + col.value, 0) * multiplier);
      if (total + stepWin >= rules.maxWin) {
        stepWin = round8(rules.maxWin - total);
        capped = true;
      }
      total = round8(total + stepWin);
      record.win = round8(record.win + stepWin);
      meter += planks.length;

      if (capped) {
        record.steps.push({ collections, planks, multiplier, win: stepWin, meter, grewTo: null, board: null });
        // The cap ends the round on this step: the grid is shown as collected.
        for (const col of collections) for (const [r, c] of col.cells) grid[r][c] = '';
        for (const [r, c] of planks) grid[r][c] = '';
        finalBoard = grid.map((row) => row.map((v) => (v === '' ? BLANK : v)).join(''));
        return record;
      }

      for (const col of collections) for (const [r, c] of col.cells) grid[r][c] = '';
      for (const [r, c] of planks) grid[r][c] = '';

      let grewTo: number | null = null;
      while (size < rules.maxSize && meter >= rules.floorThresholds[size - rules.startSize]) {
        grow(grid);
        size += 1;
        grewTo = size;
      }
      applyGravity(grid);
      refill(grid, draw, weights);
      record.steps.push({ collections, planks, multiplier, win: stepWin, meter, grewTo, board: toStrings(grid) });
    }

    let bonus = 0;
    for (const row of grid) for (const v of row) if (v === BONUS) bonus += 1;
    record.bonusCount = bonus;
    if (bonus >= rules.bonusToTrigger) {
      const room = rules.freeSpinsMax - freeAwarded;
      record.awarded = Math.max(0, Math.min(rules.freeSpinsAward, room));
      freeAwarded += record.awarded;
      freeLeft += record.awarded;
    }
    finalBoard = toStrings(grid);
    return record;
  };

  const base = playSpin('base');
  spins.push(base);
  const baseWin = base.win;

  while (!capped && freeLeft > 0) {
    freeLeft -= 1;
    freePlayed += 1;
    const spin = playSpin('free');
    spins.push(spin);
    freeWin = round8(freeWin + spin.win);
  }

  return {
    spins,
    multiplier: total,
    baseWin,
    freeWin,
    maxWin: capped,
    freeSpinsAwarded: freeAwarded,
    freeSpinsPlayed: freePlayed,
    cascades,
    finalSize: size,
    finalBoard,
    draws: cursor,
  };
}

export { BEAVER_DAM_COLOURS };
