import { playRound } from '@major/shared/beaver-dam';

import { floatAt } from './provable';
import type { EngineResult, SeedContext } from '../types/engine.types';

// Beaver Dam on the server: the shared round logic fed with the live HMAC
// floats. The whole round — base spin, every cascade and free spin — is
// decided here before the client sees a frame; resultData carries the full
// script (and finalBoard) for the animation, bet details and the verifier.
// The game takes no parameters, so nothing in the payload can steer it.
export function play(_params: Record<string, unknown>, seed: SeedContext): EngineResult {
  const round = playRound((cursor) => floatAt(seed.serverSeed, seed.clientSeed, seed.nonce, cursor));
  return {
    win: round.multiplier > 0,
    multiplier: round.multiplier,
    resultData: round as unknown as Record<string, unknown>,
  };
}
