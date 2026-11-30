// Beaver Dam — every number that shapes the maths lives in this file.
//
// RTP is set by one constant. Tile values are written as relative units and
// scaled by RTP_TARGET / UNSCALED_RTP, where UNSCALED_RTP is what the
// simulation measures with the scale at 1 (`npm run sim:beaver -w apps/server
// -- --unscaled`). A win is linear in the values, so changing RTP_TARGET moves
// the RTP exactly; changing any weight, threshold or value means re-measuring
// UNSCALED_RTP and pasting the new figure here.

export const BEAVER_DAM_RTP_TARGET = 0.96;

/** Measured by the simulation with the value scale at 1. Re-measure after touching anything below. */
// Calibrated on 50M rounds with live HMAC-SHA256 seeds (the xorshift tuning
// generator reads ~0.6% high on this game, so always calibrate on HMAC).
export const BEAVER_DAM_UNSCALED_RTP = 1.55155;

export const BEAVER_DAM_VALUE_SCALE = BEAVER_DAM_RTP_TARGET / BEAVER_DAM_UNSCALED_RTP;

/**
 * Free spins only: every collection pays × the multiplier of the grid size
 * it was collected on. The base game always pays × 1.
 */
export const BEAVER_DAM_GRID_MULTIPLIERS: Readonly<Record<number, number>> = { 5: 1, 6: 2, 7: 3, 8: 5 };

/** The whole round — base spin plus every free spin — never pays more than this × bet. */
export const BEAVER_DAM_MAX_WIN = 5000;

export const BEAVER_DAM_START_SIZE = 5;
export const BEAVER_DAM_MAX_SIZE = 8;

/** Fruit of one colour touching side by side, at least this many, is collected. */
export const BEAVER_DAM_MIN_GROUP = 4;

/**
 * Planks collected in the round (cumulative) needed to break each floor:
 * index 0 grows 5→6, index 1 grows 6→7, index 2 grows 7→8.
 */
export const BEAVER_DAM_FLOOR_THRESHOLDS = [3, 7, 12] as const;

export const BEAVER_DAM_BONUS_TO_TRIGGER = 3;
export const BEAVER_DAM_FREE_SPINS_AWARD = 5;
export const BEAVER_DAM_FREE_SPINS_MAX = 50;

/** A safety stop; a spin has never come close in simulation. */
export const BEAVER_DAM_MAX_CASCADES = 200;

export const BEAVER_DAM_COLOURS = ['red', 'green', 'blue', 'yellow'] as const;
export type BeaverDamColour = (typeof BEAVER_DAM_COLOURS)[number];

export const BEAVER_DAM_TIERS = 4;

// Cell codes, one character each so a board is an array of short strings:
//   A–P  fruit — colour index × 4 + tier (A red·tier 1 … P yellow·tier 4)
//   .    blank        #  plank        *  bonus
export const FRUIT_CODES = 'ABCDEFGHIJKLMNOP';
export const BLANK = '.';
export const PLANK = '#';
export const BONUS = '*';

/** Relative value of one fruit tile by tier, before the RTP scale. */
export const BEAVER_DAM_TIER_VALUES = [0.2, 0.6, 2, 8] as const;

export interface BeaverDamWeights {
  /** Per colour, per tier. */
  fruit: readonly (readonly number[])[];
  blank: number;
  plank: number;
  bonus: number;
}

// Free spins are where the grid grows: few blanks, more than twice the
// planks, and the top two tiers several times as common — and there every
// collection pays × the grid multiplier. The free-spin bonus weight is the
// most sensitive number here: a 7×7 or 8×8 grid holds many bonus symbols,
// so a small rise multiplies retriggers.
export const BEAVER_DAM_WEIGHTS: { base: BeaverDamWeights; free: BeaverDamWeights } = {
  base: {
    fruit: [
      [12, 3.5, 0.8, 0.15],
      [12, 3.5, 0.8, 0.15],
      [12, 3.5, 0.8, 0.15],
      [12, 3.5, 0.8, 0.15],
    ],
    blank: 26.5,
    plank: 7,
    bonus: 1.2,
  },
  free: {
    fruit: [
      [17, 5, 1.6, 0.8],
      [17, 5, 1.6, 0.8],
      [17, 5, 1.6, 0.8],
      [17, 5, 1.6, 0.8],
    ],
    blank: 3,
    plank: 17,
    bonus: 0.85,
  },
};
