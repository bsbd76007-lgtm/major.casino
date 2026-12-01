// Hearts of Aurora — 6×5, pays anywhere (8+), tumbles, heart orbs 2×–500×.
// Base game: a winning spin is multiplied by the sum of the hearts on it.
// Free spins (4+ stars → 15, 3+ in the feature → +5): every winning spin's
// hearts add to a running total that multiplies that spin's win.
// Max win 10,000× for the whole round. Feature buy: 100× bet for 15 spins.
//
// All art is original and lives in /public/slots/hearts-of-aurora/.

import type { SlotGameConfig } from '../types';

export const HEARTS_OF_AURORA: SlotGameConfig = {
  id: 'hearts-of-aurora',
  gameType: 'HEARTS_OF_AURORA',
  cols: 6,
  rows: 5,
  payMode: 'scatterPays',
  tumble: true,
  symbols: [
    { id: 'A', kind: 'regular', art: 'snow-owl' },
    { id: 'B', kind: 'regular', art: 'arctic-fox' },
    { id: 'C', kind: 'regular', art: 'reindeer' },
    { id: 'D', kind: 'regular', art: 'ice-lantern' },
    { id: 'E', kind: 'regular', art: 'gem-violet' },
    { id: 'F', kind: 'regular', art: 'gem-teal' },
    { id: 'G', kind: 'regular', art: 'gem-rose' },
    { id: 'H', kind: 'regular', art: 'gem-blue' },
    { id: 'I', kind: 'regular', art: 'gem-green' },
    { id: 'S', kind: 'scatter', art: 'aurora-star' },
    { id: 'M', kind: 'multiplier', art: 'heart-orb' },
  ],
  // Raw pays × bet for 8–9 / 10–11 / 12+ copies, before the RTP scale.
  paytable: {
    A: [[8, 10], [10, 25], [12, 50]],
    B: [[8, 2.5], [10, 10], [12, 25]],
    C: [[8, 2], [10, 5], [12, 15]],
    D: [[8, 1.5], [10, 2], [12, 12]],
    E: [[8, 1], [10, 1.5], [12, 10]],
    F: [[8, 0.8], [10, 1.2], [12, 8]],
    G: [[8, 0.5], [10, 1], [12, 5]],
    H: [[8, 0.4], [10, 0.9], [12, 4]],
    I: [[8, 0.25], [10, 0.75], [12, 2]],
  },
  scatterPays: [[4, 3], [5, 5], [6, 100]],
  reels: {
    base: { A: 3, B: 4, C: 5, D: 6, E: 8, F: 9, G: 10, H: 11, I: 12, S: 1.15, M: 0.35 },
    free: { A: 3, B: 4, C: 5, D: 6, E: 8, F: 9, G: 10, H: 11, I: 12, S: 1.0, M: 1.0 },
  },
  multiplier: {
    symbol: 'M',
    values: {
      base: [
        [2, 400], [3, 250], [4, 160], [5, 120], [6, 80], [8, 60], [10, 45], [12, 30], [15, 22],
        [20, 15], [25, 10], [50, 5], [100, 2], [250, 0.6], [500, 0.25],
      ],
      free: [
        [2, 400], [3, 250], [4, 160], [5, 120], [6, 80], [8, 60], [10, 45], [12, 30], [15, 22],
        [20, 15], [25, 10], [50, 5], [100, 2], [250, 0.6], [500, 0.25],
      ],
    },
    accumulateInFree: true,
  },
  freeSpins: {
    scatter: 'S',
    trigger: [[4, 15]],
    retrigger: [[3, 5]],
    maxTotal: 200,
  },
  buy: { cost: 100, spins: 15 },
  maxWin: 10_000,
  rtp: { target: 0.96, calibratedAt: 0.96, scale: 1 },
};
