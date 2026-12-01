// Pay evaluation for each pay mode. Pure: a grid in, the wins out.
// grid[col][row], row 0 at the top; '' never appears in a settled grid.

import type { Cell, SlotWin, Tiers } from './types';

export interface EvalContext {
  cols: number;
  rows: number;
  /** Resolved pays (already scaled and rounded), regular symbols only. */
  pays: Readonly<Record<string, Tiers>>;
  wilds: ReadonlySet<string>;
  /** Minimum count for scatterPays / cluster. */
  minCount: number;
  lines?: ReadonlyArray<readonly number[]>;
}

/** The value of the highest tier `count` reaches, or 0. */
export function tierValue(tiers: Tiers | undefined, count: number): number {
  if (!tiers) return 0;
  let value = 0;
  for (const [min, v] of tiers) if (count >= min) value = v;
  return value;
}

const byCell = (a: Cell, b: Cell) => a[0] - b[0] || a[1] - b[1];

/** Pays anywhere: every regular symbol with at least minCount copies on the grid. */
export function evalScatterPays(grid: string[][], ctx: EvalContext): SlotWin[] {
  const cells = new Map<string, Cell[]>();
  for (let c = 0; c < ctx.cols; c += 1) {
    for (let r = 0; r < ctx.rows; r += 1) {
      const s = grid[c][r];
      if (!ctx.pays[s]) continue;
      let list = cells.get(s);
      if (!list) cells.set(s, (list = []));
      list.push([c, r]);
    }
  }
  const wins: SlotWin[] = [];
  for (const symbol of Object.keys(ctx.pays)) {
    const list = cells.get(symbol);
    if (!list || list.length < ctx.minCount) continue;
    const pay = tierValue(ctx.pays[symbol], list.length);
    if (pay > 0) wins.push({ symbol, count: list.length, cells: list, pay });
  }
  return wins;
}

const NEIGHBOURS: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/**
 * Clusters: symbols touching side by side. A wild joins every cluster it
 * touches (so one wild can serve two symbols); a cluster needs at least one
 * real symbol. Each cluster pays on its own.
 */
export function evalCluster(grid: string[][], ctx: EvalContext): SlotWin[] {
  const wins: SlotWin[] = [];
  for (const symbol of Object.keys(ctx.pays)) {
    const seen = new Set<number>();
    for (let c = 0; c < ctx.cols; c += 1) {
      for (let r = 0; r < ctx.rows; r += 1) {
        if (grid[c][r] !== symbol || seen.has(c * ctx.rows + r)) continue;
        const cluster: Cell[] = [];
        const local = new Set<number>([c * ctx.rows + r]);
        const stack: Cell[] = [[c, r]];
        while (stack.length) {
          const [cc, cr] = stack.pop()!;
          cluster.push([cc, cr]);
          if (grid[cc][cr] === symbol) seen.add(cc * ctx.rows + cr);
          for (const [dc, dr] of NEIGHBOURS) {
            const nc = cc + dc;
            const nr = cr + dr;
            if (nc < 0 || nr < 0 || nc >= ctx.cols || nr >= ctx.rows) continue;
            const key = nc * ctx.rows + nr;
            if (local.has(key)) continue;
            const s = grid[nc][nr];
            if (s !== symbol && !ctx.wilds.has(s)) continue;
            local.add(key);
            stack.push([nc, nr]);
          }
        }
        if (cluster.length < ctx.minCount) continue;
        const pay = tierValue(ctx.pays[symbol], cluster.length);
        if (pay > 0) wins.push({ symbol, count: cluster.length, cells: cluster.sort(byCell), pay });
      }
    }
  }
  return wins;
}

/**
 * Paylines, left to right from reel 1. Wilds substitute; a line led by wilds
 * takes the first real symbol, or pays as the wild itself when the wild has
 * a pay and that pays more.
 */
export function evalLines(grid: string[][], ctx: EvalContext): SlotWin[] {
  const wins: SlotWin[] = [];
  const lines = ctx.lines ?? [];
  lines.forEach((rows, line) => {
    const along = rows.map((row, col) => grid[col][row]);
    let symbol: string | null = null;
    let count = 0;
    for (const s of along) {
      if (ctx.wilds.has(s)) {
        count += 1;
        continue;
      }
      if (symbol === null) {
        if (!ctx.pays[s]) break;
        symbol = s;
        count += 1;
        continue;
      }
      if (s === symbol) {
        count += 1;
        continue;
      }
      break;
    }
    // A pure-wild run, when the wild itself pays.
    let wildRun = 0;
    while (wildRun < along.length && ctx.wilds.has(along[wildRun])) wildRun += 1;
    const wildSymbol = wildRun > 0 ? along[0] : null;
    const wildPay = wildSymbol ? tierValue(ctx.pays[wildSymbol], wildRun) : 0;
    const symbolPay = symbol ? tierValue(ctx.pays[symbol], count) : 0;

    const best =
      wildPay > symbolPay
        ? { symbol: wildSymbol!, count: wildRun, pay: wildPay }
        : { symbol: symbol ?? '', count, pay: symbolPay };
    if (best.pay <= 0) return;
    const cells: Cell[] = [];
    for (let col = 0; col < best.count; col += 1) cells.push([col, rows[col]]);
    wins.push({ symbol: best.symbol, count: best.count, cells, pay: best.pay, line });
  });
  return wins;
}

/**
 * Ways: a symbol pays when it (or a wild) shows on consecutive reels from
 * reel 1; pay = tier(reels matched) × the number of ways (the product of
 * matches per reel).
 */
export function evalWays(grid: string[][], ctx: EvalContext): SlotWin[] {
  const wins: SlotWin[] = [];
  for (const symbol of Object.keys(ctx.pays)) {
    if (ctx.wilds.has(symbol)) continue;
    const cells: Cell[] = [];
    let ways = 1;
    let reels = 0;
    let real = false;
    for (let c = 0; c < ctx.cols; c += 1) {
      let hits = 0;
      for (let r = 0; r < ctx.rows; r += 1) {
        const s = grid[c][r];
        if (s === symbol || ctx.wilds.has(s)) {
          hits += 1;
          cells.push([c, r]);
          if (s === symbol) real = true;
        }
      }
      if (hits === 0) break;
      ways *= hits;
      reels += 1;
    }
    if (!real) continue;
    const per = tierValue(ctx.pays[symbol], reels);
    if (per <= 0) continue;
    // Only the reels that counted.
    const counted = cells.filter(([c]) => c < reels);
    wins.push({ symbol, count: reels, cells: counted, pay: per * ways, ways });
  }
  return wins;
}
