// The generic slot engine. Pure and synchronous: every random draw comes
// from `float(cursor)` with a cursor counting up from 0 across the whole
// round, in a fixed order (reels left to right, each top to bottom; a
// multiplier draws its value straight after it lands). The server feeds it
// HMAC-SHA256 floats; the browser verifier feeds it the same floats from a
// pure-JS HMAC and gets the identical round. No clock, no Math.random, no I/O.

import { evalCluster, evalLines, evalScatterPays, evalWays, tierValue, type EvalContext } from './evaluate';
import type {
  Cell,
  FloatSource,
  ReelSet,
  SlotGameConfig,
  SlotRound,
  SlotSpinRecord,
  SlotWin,
  Snapshot,
  Tiers,
  TumbleStep,
  ValueWeights,
  WeightTable,
} from './types';

const DEFAULT_MAX_TUMBLES = 100;

/** Sums are rounded to 8 places at each step on both sides, so the verifier matches to the digit. */
export const round8 = (x: number) => Math.round(x * 1e8) / 1e8;
const round2 = (x: number) => Math.round(x * 100) / 100;

interface Picker {
  ids: string[];
  cumulative: number[];
  total: number;
}

function picker(table: WeightTable): Picker {
  const ids: string[] = [];
  const cumulative: number[] = [];
  let running = 0;
  for (const [id, w] of Object.entries(table)) {
    if (!(w > 0)) continue;
    running += w;
    ids.push(id);
    cumulative.push(running);
  }
  if (running <= 0) throw new Error('slots: a reel weight table is empty');
  return { ids, cumulative, total: running };
}

export function pick(p: Picker, roll: number): string {
  const target = roll * p.total;
  for (let i = 0; i < p.cumulative.length; i += 1) if (target < p.cumulative[i]) return p.ids[i];
  return p.ids[p.ids.length - 1];
}

function valuePicker(values: ValueWeights): { values: number[]; cumulative: number[]; total: number } {
  const out: number[] = [];
  const cumulative: number[] = [];
  let running = 0;
  for (const [v, w] of values) {
    if (!(w > 0)) continue;
    running += w;
    out.push(v);
    cumulative.push(running);
  }
  return { values: out, cumulative, total: running };
}

function pickValue(p: ReturnType<typeof valuePicker>, roll: number): number {
  const target = roll * p.total;
  for (let i = 0; i < p.cumulative.length; i += 1) if (target < p.cumulative[i]) return p.values[i];
  return p.values[p.values.length - 1];
}

function reelPickers(set: ReelSet, cols: number): Picker[] {
  if (Array.isArray(set)) {
    if (set.length !== cols) throw new Error(`slots: ${set.length} reel tables for ${cols} reels`);
    return (set as readonly WeightTable[]).map(picker);
  }
  const one = picker(set as WeightTable);
  return Array.from({ length: cols }, () => one);
}

const scaleTiers = (tiers: Tiers, k: number): Tiers => tiers.map(([min, v]) => [min, round2(v * k)] as const);

/** A config with its pays scaled and its weight tables compiled. Build once per game. */
export interface ResolvedGame {
  config: SlotGameConfig;
  /** The scale applied to every raw pay. */
  scale: number;
  pays: Readonly<Record<string, Tiers>>;
  scatterPays: Tiers | undefined;
  eval: EvalContext;
  pickers: { base: Picker[]; free: Picker[] };
  values: { base: ReturnType<typeof valuePicker>; free: ReturnType<typeof valuePicker> } | null;
  scatter: string | null;
  multiplier: string | null;
}

export interface ResolveOptions {
  /** Overrides the calibrated scale — the simulation's --scale. */
  scale?: number;
  /** Minimum count for scatterPays / cluster (defaults: 8 / 5). */
  minCount?: number;
}

export function resolveGame(config: SlotGameConfig, options: ResolveOptions = {}): ResolvedGame {
  const scale = options.scale ?? (config.rtp.scale * config.rtp.target) / config.rtp.calibratedAt;
  const pays: Record<string, Tiers> = {};
  for (const [id, tiers] of Object.entries(config.paytable)) pays[id] = scaleTiers(tiers, scale);
  const wilds = new Set(config.symbols.filter((s) => s.kind === 'wild').map((s) => s.id));
  const minCount =
    options.minCount ?? (config.payMode === 'scatterPays' ? 8 : config.payMode === 'cluster' ? 5 : 3);
  return {
    config,
    scale,
    pays,
    scatterPays: config.scatterPays ? scaleTiers(config.scatterPays, scale) : undefined,
    eval: { cols: config.cols, rows: config.rows, pays, wilds, minCount, lines: config.lines },
    pickers: { base: reelPickers(config.reels.base, config.cols), free: reelPickers(config.reels.free, config.cols) },
    values: config.multiplier
      ? { base: valuePicker(config.multiplier.values.base), free: valuePicker(config.multiplier.values.free) }
      : null,
    scatter: config.freeSpins?.scatter ?? config.symbols.find((s) => s.kind === 'scatter')?.id ?? null,
    multiplier: config.multiplier?.symbol ?? null,
  };
}

export function evaluate(game: ResolvedGame, grid: string[][]): SlotWin[] {
  switch (game.config.payMode) {
    case 'scatterPays':
      return evalScatterPays(grid, game.eval);
    case 'cluster':
      return evalCluster(grid, game.eval);
    case 'lines':
      return evalLines(grid, game.eval);
    case 'ways':
      return evalWays(grid, game.eval);
  }
}

// ── grid helpers ────────────────────────────────────────────────────────

/** grid[col][row]; '' is an empty cell. values[col][row] holds a multiplier's value. */
interface Grid {
  s: string[][];
  v: number[][];
}

function emptyGrid(cols: number, rows: number): Grid {
  return {
    s: Array.from({ length: cols }, () => new Array<string>(rows).fill('')),
    v: Array.from({ length: cols }, () => new Array<number>(rows).fill(0)),
  };
}

function snapshot(grid: Grid, multiplier: string | null): Snapshot {
  const mult: Array<[number, number, number]> = [];
  if (multiplier) {
    grid.s.forEach((reel, c) => reel.forEach((s, r) => s === multiplier && mult.push([c, r, grid.v[c][r]])));
  }
  return { reels: grid.s.map((reel) => reel.join('')), mult };
}

/** Survivors fall to the bottom of each reel, multiplier values with them. */
function gravity(grid: Grid): void {
  for (let c = 0; c < grid.s.length; c += 1) {
    const reel = grid.s[c];
    const vals = grid.v[c];
    let write = reel.length - 1;
    for (let r = reel.length - 1; r >= 0; r -= 1) {
      if (reel[r] === '') continue;
      const s = reel[r];
      const v = vals[r];
      reel[r] = '';
      vals[r] = 0;
      reel[write] = s;
      vals[write] = v;
      write -= 1;
    }
  }
}

// ── the round ───────────────────────────────────────────────────────────

export interface PlayOptions {
  /** A bought round: buy.spins free spins, no base spin. */
  buy?: boolean;
}

export function playSlotRound(game: ResolvedGame, float: FloatSource, options: PlayOptions = {}): SlotRound {
  const cfg = game.config;
  let cursor = 0;
  const draw = () => float(cursor++);
  const maxTumbles = cfg.maxTumbles ?? DEFAULT_MAX_TUMBLES;

  let total = 0;
  let capped = false;
  let tumbles = 0;
  let totalMultiplier = 0;
  let freeLeft = 0;
  let freeAwarded = 0;
  let freePlayed = 0;
  let finalBoard: Snapshot = { reels: [], mult: [] };
  const spins: SlotSpinRecord[] = [];

  const fill = (grid: Grid, kind: 'base' | 'free') => {
    const pickers = game.pickers[kind];
    for (let c = 0; c < cfg.cols; c += 1) {
      for (let r = 0; r < cfg.rows; r += 1) {
        if (grid.s[c][r] !== '') continue;
        const s = pick(pickers[c], draw());
        grid.s[c][r] = s;
        if (s === game.multiplier && game.values) grid.v[c][r] = pickValue(game.values[kind], draw());
      }
    }
  };

  const award = (kind: 'base' | 'free', scatters: number): number => {
    const rules = cfg.freeSpins;
    if (!rules) return 0;
    const wanted = tierValue(kind === 'base' ? rules.trigger : rules.retrigger, scatters);
    const given = Math.max(0, Math.min(wanted, rules.maxTotal - freeAwarded));
    freeAwarded += given;
    freeLeft += given;
    return given;
  };

  const playSpin = (kind: 'base' | 'free'): SlotSpinRecord => {
    const grid = emptyGrid(cfg.cols, cfg.rows);
    fill(grid, kind);
    const initialBoard = snapshot(grid, game.multiplier);
    const steps: TumbleStep[] = [];
    let lineWin = 0;

    for (let i = 0; i < maxTumbles; i += 1) {
      const wins = evaluate(game, grid.s);
      if (wins.length === 0) break;
      const pay = round8(wins.reduce((sum, w) => sum + w.pay, 0));
      lineWin = round8(lineWin + pay);
      tumbles += 1;
      if (!cfg.tumble) {
        steps.push({ wins, pay, board: null });
        break;
      }
      const gone = new Set<number>();
      for (const w of wins) for (const [c, r] of w.cells) gone.add(c * cfg.rows + r);
      for (const key of gone) {
        const c = Math.floor(key / cfg.rows);
        const r = key % cfg.rows;
        grid.s[c][r] = '';
        grid.v[c][r] = 0;
      }
      gravity(grid);
      fill(grid, kind);
      steps.push({ wins, pay, board: snapshot(grid, game.multiplier) });
    }

    let scatters = 0;
    let orbSum = 0;
    for (let c = 0; c < cfg.cols; c += 1) {
      for (let r = 0; r < cfg.rows; r += 1) {
        const s = grid.s[c][r];
        if (s === game.scatter) scatters += 1;
        else if (s === game.multiplier) orbSum += grid.v[c][r];
      }
    }

    // Multipliers only touch a spin that won and has orbs on it.
    let applied = 1;
    if (cfg.multiplier && lineWin > 0 && orbSum > 0) {
      if (kind === 'free' && cfg.multiplier.accumulateInFree) {
        totalMultiplier += orbSum;
        applied = totalMultiplier;
      } else {
        applied = orbSum;
      }
    }

    const scatterPay = kind === 'base' ? tierValue(game.scatterPays, scatters) : 0;
    let win = round8(lineWin * applied + scatterPay);
    if (total + win >= cfg.maxWin) {
      win = round8(cfg.maxWin - total);
      capped = true;
    }
    total = round8(total + win);

    const record: SlotSpinRecord = {
      kind,
      initialBoard,
      steps,
      scatters,
      orbSum,
      applied,
      totalMultiplier,
      scatterPay,
      win,
      awarded: capped ? 0 : award(kind, scatters),
    };
    finalBoard = snapshot(grid, game.multiplier);
    return record;
  };

  const bought = Boolean(options.buy);
  let baseWin = 0;
  if (bought) {
    if (!cfg.buy || !cfg.freeSpins) throw new Error(`slots: ${cfg.id} has no feature buy`);
    freeAwarded = cfg.buy.spins;
    freeLeft = cfg.buy.spins;
  } else {
    const base = playSpin('base');
    spins.push(base);
    baseWin = base.win;
  }

  let freeWin = 0;
  while (!capped && freeLeft > 0) {
    freeLeft -= 1;
    freePlayed += 1;
    const spin = playSpin('free');
    spins.push(spin);
    freeWin = round8(freeWin + spin.win);
  }

  return {
    game: cfg.id,
    bought,
    spins,
    multiplier: total,
    baseWin,
    freeWin,
    maxWin: capped,
    freeSpinsAwarded: freeAwarded,
    freeSpinsPlayed: freePlayed,
    tumbles,
    finalBoard,
    draws: cursor,
  };
}

/** Every cell a spin's wins touched, for highlighting. */
export function winningCells(wins: readonly SlotWin[]): Cell[] {
  const seen = new Set<string>();
  const out: Cell[] = [];
  for (const w of wins) {
    for (const cell of w.cells) {
      const k = `${cell[0]},${cell[1]}`;
      if (!seen.has(k)) {
        seen.add(k);
        out.push(cell);
      }
    }
  }
  return out;
}
