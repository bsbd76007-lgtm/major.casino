import { HIGHWAY, calculateOutcome } from '@major/shared';

import { HOUSE_EDGE } from '../config/game.config';
import type { SeedContext } from '../types/engine.types';

// The highway game is a crash curve: the furthest the run can go comes from the
// seed before the car moves. Hitting traffic can only end it sooner.
export function computeHighwayEnd(seed: SeedContext): number {
  const u = calculateOutcome(seed.serverSeed, seed.clientSeed, seed.nonce);
  const raw = (1 - HOUSE_EDGE.HIGHWAY) / (1 - u);
  return Math.max(1, Math.floor(Math.min(raw, HIGHWAY.maxMultiplier) * 100) / 100);
}

export function highwayMultiplierAt(elapsedMs: number): number {
  const m = Math.exp((HIGHWAY.growthRatePerSec * Math.max(0, elapsedMs)) / 1000);
  return Math.max(1, Math.floor(m * 100) / 100);
}

export function highwayMsTo(multiplier: number): number {
  return multiplier <= 1 ? 0 : (Math.log(multiplier) / HIGHWAY.growthRatePerSec) * 1000;
}
