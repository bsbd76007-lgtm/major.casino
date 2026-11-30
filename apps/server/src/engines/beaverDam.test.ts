import { describe, it, expect } from 'vitest';
import {
  BEAVER_DAM_MAX_WIN,
  BEAVER_DAM_RTP_TARGET,
  BLANK,
  BONUS,
  DEFAULT_RULES,
  PLANK,
  decodeCell,
  findGroups,
  fruitCode,
  playRound,
  symbolFor,
  walkGroup,
  type BeaverDamRules,
  type BeaverDamWeights,
  type CellPos,
} from '@major/shared/beaver-dam';

import { floatAt } from './provable';
import * as beaverDam from './beaverDam.engine';
import type { SeedContext } from '../types/engine.types';

const seed = (nonce: number): SeedContext => ({
  serverSeed: 'beaver-test-server-seed',
  clientSeed: 'beaver-test-client',
  nonce,
  hashedServerSeed: 'x',
});
const hmac = (s: SeedContext) => (cursor: number) => floatAt(s.serverSeed, s.clientSeed, s.nonce, cursor);

/** A float that lands inside `code`'s slice of the weight table. */
function rollFor(code: string, weights: BeaverDamWeights): number {
  for (let i = 0; i < 100_000; i += 1) {
    const roll = (i + 0.5) / 100_000;
    if (symbolFor(roll, weights) === code) return roll;
  }
  throw new Error(`no roll draws ${code}`);
}

/**
 * Feeds the engine the given cells in draw order (reel by reel, top to
 * bottom; refills the same way), then blanks forever.
 */
function scripted(codes: string[], weights: BeaverDamWeights) {
  const rolls = codes.map((c) => rollFor(c, weights));
  const blank = rollFor(BLANK, weights);
  return (cursor: number) => (cursor < rolls.length ? rolls[cursor] : blank);
}

/** Column-major draw order from a row-major picture of the grid. */
function columns(picture: string[]): string[] {
  const n = picture.length;
  const out: string[] = [];
  for (let c = 0; c < n; c += 1) for (let r = 0; r < n; r += 1) out.push(picture[r][c]);
  return out;
}

const R1 = fruitCode(0, 0); // red, tier 1
const R4 = fruitCode(0, 3); // red, tier 4
const G1 = fruitCode(1, 0);
const scale = DEFAULT_RULES.valueScale;
const tier = (t: number) => DEFAULT_RULES.tierValues[t] * scale;
const close = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-6);

describe('beaver dam — RNG and symbols', () => {
  it('rebuilds the identical round from the same seed', () => {
    for (let n = 0; n < 200; n += 1) {
      expect(playRound(hmac(seed(n)))).toEqual(playRound(hmac(seed(n))));
    }
  });

  it('draws a different round for the next nonce', () => {
    const a = playRound(hmac(seed(1)));
    const b = playRound(hmac(seed(2)));
    expect(a.spins[0].initialBoard).not.toEqual(b.spins[0].initialBoard);
  });

  it('maps every roll in [0, 1) to a symbol with its weighted share', () => {
    const w = DEFAULT_RULES.weights.base;
    const counts = new Map<string, number>();
    const N = 200_000;
    for (let i = 0; i < N; i += 1) {
      const s = symbolFor(i / N, w);
      counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    const total = w.fruit.flat().reduce((a, b) => a + b, 0) + w.blank + w.plank + w.bonus;
    close((counts.get(BLANK) ?? 0) / N, Math.round((w.blank / total) * N) / N);
    expect(symbolFor(0, w)).toBe(fruitCode(0, 0));
    expect(symbolFor(0.999999999, w)).toBe(BONUS);
  });

  it('decodes every fruit code to its colour and tier', () => {
    for (let c = 0; c < 4; c += 1) {
      for (let t = 0; t < 4; t += 1) expect(decodeCell(fruitCode(c, t))).toEqual({ kind: 'fruit', colour: c, tier: t });
    }
    expect(decodeCell(PLANK).kind).toBe('plank');
    expect(decodeCell(BONUS).kind).toBe('bonus');
    expect(decodeCell(BLANK).kind).toBe('blank');
  });
});

describe('beaver dam — collecting', () => {
  it('finds groups of 4+ touching side by side, not diagonally', () => {
    const board = [
      `${R1}${R1}..${G1}`,
      `${R1}${R1}.${G1}.`,
      `...${G1}${G1}`,
      `${R1}.${G1}..`,
      `.${R1}.${G1}.`,
    ];
    const groups = findGroups(board, 4);
    expect(groups).toHaveLength(1);
    expect(groups[0].colour).toBe(0);
    expect(groups[0].cells).toEqual([[0, 0], [0, 1], [1, 0], [1, 1]]);
  });

  it("walks the beaver over every tile of its group, one side-by-side step at a time", () => {
    const cells: CellPos[] = [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1], [1, 2]];
    const path = walkGroup(cells);
    expect(path[0]).toEqual([0, 0]);
    expect(new Set(path.map((p) => p.join()))).toEqual(new Set(cells.map((p) => p.join())));
    for (let i = 1; i < path.length; i += 1) {
      expect(Math.abs(path[i][0] - path[i - 1][0]) + Math.abs(path[i][1] - path[i - 1][1])).toBe(1);
    }
  });

  it('pays the sum of the group values and takes touching planks', () => {
    const w = DEFAULT_RULES.weights.base;
    const picture = [
      `${R1}${R1}${R4}..`,
      `${R1}${PLANK}...`,
      `.....`,
      `....${PLANK}`,
      `.....`,
    ];
    const round = playRound(scripted(columns(picture), w));
    const step = round.spins[0].steps[0];
    expect(step.collections).toHaveLength(1);
    expect(step.collections[0].cells).toHaveLength(4);
    close(step.collections[0].value, 3 * tier(0) + tier(3));
    expect(step.multiplier).toBe(1);
    close(step.win, 3 * tier(0) + tier(3));
    // Only the plank touching the group goes; the far one stays.
    expect(step.planks).toEqual([[1, 1]]);
    expect(step.meter).toBe(1);
    close(round.multiplier, step.win);
    expect(round.spins[0].steps).toHaveLength(1);
  });

  it('drops survivors and refills after a collection', () => {
    const w = DEFAULT_RULES.weights.base;
    const picture = [
      `${G1}....`,
      `${R1}....`,
      `${R1}....`,
      `${R1}....`,
      `${R1}....`,
    ];
    const round = playRound(scripted(columns(picture), w));
    const after = round.spins[0].steps[0].board!;
    // The green tile fell to the bottom of its reel; four blanks dropped in above it.
    expect(after.map((row) => row[0]).join('')).toBe(`....${G1}`);
  });
});

describe('beaver dam — growth, free spins and the cap', () => {
  it('breaks the floor when the plank meter fills and grows the grid', () => {
    const rules: BeaverDamRules = { ...DEFAULT_RULES, floorThresholds: [1, 99, 99] };
    const picture = [
      `${R1}${R1}${PLANK}..`,
      `${R1}${R1}...`,
      `.....`,
      `.....`,
      `.....`,
    ];
    const round = playRound(scripted(columns(picture), rules.weights.base), rules);
    const step = round.spins[0].steps[0];
    expect(step.grewTo).toBe(6);
    expect(step.board).toHaveLength(6);
    expect(step.board!.every((row) => row.length === 6)).toBe(true);
    expect(round.finalSize).toBe(6);
  });

  it('awards 5 free spins for 3 bonus symbols and keeps the grid size through them', () => {
    // One table for both phases, so the scripted blanks stay blank in free spins.
    const rules: BeaverDamRules = {
      ...DEFAULT_RULES,
      startSize: 6,
      weights: { base: DEFAULT_RULES.weights.base, free: DEFAULT_RULES.weights.base },
    };
    const picture = [
      `${BONUS}.....`,
      `..${BONUS}...`,
      `.....${BONUS}`,
      `......`,
      `......`,
      `......`,
    ];
    const round = playRound(scripted(columns(picture), rules.weights.base), rules);
    expect(round.spins[0].bonusCount).toBe(3);
    expect(round.spins[0].awarded).toBe(5);
    expect(round.freeSpinsPlayed).toBe(5);
    expect(round.spins.slice(1).every((s) => s.kind === 'free' && s.size === 6)).toBe(true);
  });

  it('multiplies free-spin collections by the grid size multiplier', () => {
    const rules: BeaverDamRules = { ...DEFAULT_RULES, startSize: 6, floorThresholds: [99, 99] };
    const base = columns([
      `${BONUS}.....`,
      `..${BONUS}...`,
      `.....${BONUS}`,
      `......`,
      `......`,
      `......`,
    ]);
    // The base grid is drawn from the base table and the first free spin from
    // the free table: build each slice of the float stream from its own table.
    const free = columns([
      `${R1}${R1}....`,
      `${R1}${R1}....`,
      `......`,
      `......`,
      `......`,
      `......`,
    ]);
    const rolls = [
      ...base.map((c) => rollFor(c, rules.weights.base)),
      ...free.map((c) => rollFor(c, rules.weights.free)),
    ];
    const blank = rollFor(BLANK, rules.weights.free);
    const round = playRound((k) => (k < rolls.length ? rolls[k] : blank), rules);
    const step = round.spins[1].steps[0];
    expect(round.spins[1].kind).toBe('free');
    expect(step.multiplier).toBe(rules.gridMultipliers[6]);
    close(step.win, 4 * tier(0) * rules.gridMultipliers[6]);
    expect(DEFAULT_RULES.gridMultipliers).toEqual({ 5: 1, 6: 2, 7: 3, 8: 5 });
  });

  it('never awards more than 50 free spins', () => {
    const all: BeaverDamWeights = { fruit: [[0], [0], [0], [0]], blank: 0, plank: 0, bonus: 1 };
    const rules: BeaverDamRules = { ...DEFAULT_RULES, weights: { base: all, free: all } };
    const round = playRound(() => 0.5, rules);
    expect(round.freeSpinsAwarded).toBe(50);
    expect(round.freeSpinsPlayed).toBe(50);
  });

  it('caps the whole round and ends the feature on the spot', () => {
    const rules: BeaverDamRules = { ...DEFAULT_RULES, maxWin: 20 };
    let capped = 0;
    for (let n = 0; n < 20_000 && capped < 20; n += 1) {
      const round = playRound(hmac(seed(n)), rules);
      expect(round.multiplier).toBeLessThanOrEqual(20 + 1e-9);
      if (!round.maxWin) continue;
      capped += 1;
      close(round.multiplier, 20);
      const last = round.spins[round.spins.length - 1];
      expect(last.steps[last.steps.length - 1].board).toBeNull();
      expect(last.awarded).toBe(0);
      if (round.freeSpinsAwarded > 0) expect(round.freeSpinsPlayed).toBeLessThanOrEqual(round.freeSpinsAwarded);
    }
    expect(capped).toBeGreaterThan(0);
    expect(DEFAULT_RULES.maxWin).toBe(BEAVER_DAM_MAX_WIN);
  });
});

describe('beaver dam — payouts and calibration', () => {
  it('pays the sum of its spins, and each spin the sum of its steps', () => {
    for (let n = 0; n < 2000; n += 1) {
      const round = playRound(hmac(seed(n)));
      close(round.multiplier, round.spins.reduce((s, spin) => s + spin.win, 0));
      for (const spin of round.spins) close(spin.win, spin.steps.reduce((s, st) => s + st.win, 0));
      close(round.baseWin + round.freeWin, round.multiplier);
    }
  });

  it('holds RTP near target and a 27–31% hit rate (400k seeded rounds)', () => {
    let s = 0x9e3779b9;
    const rng = () => {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
    const N = 400_000;
    let total = 0;
    let hits = 0;
    for (let i = 0; i < N; i += 1) {
      const r = playRound(() => rng());
      total += r.multiplier;
      if (r.multiplier > 0) hits += 1;
    }
    // ±6%: one high-volatility 400k sample; the 50M simulation pins it tighter.
    expect(Math.abs(total / N - BEAVER_DAM_RTP_TARGET)).toBeLessThan(0.06);
    expect(hits / N).toBeGreaterThan(0.27);
    expect(hits / N).toBeLessThan(0.31);
  });

  it('settles through the server engine with the round as resultData', () => {
    const result = beaverDam.play({}, seed(5));
    const round = playRound(hmac(seed(5)));
    expect(result.multiplier).toBe(round.multiplier);
    expect(result.win).toBe(round.multiplier > 0);
    expect((result.resultData as { finalBoard: string[] }).finalBoard).toEqual(round.finalBoard);
  });
});
