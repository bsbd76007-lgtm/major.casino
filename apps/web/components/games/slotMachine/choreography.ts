'use client';

import type { SlotSymbol } from '@major/shared/constants';

import { sfx } from '@/lib/sound';

export const TIMING = {
  accelerateMs: 380,
  minSpinMs: 1300,
  // Reels stop one by one with a real gap between them, so each one lands.
  stagger: 360,
  // The braking run: long enough to see each reel slow, roll its last few
  // symbols past and rock back into place.
  settleMs: 1000,
  topSpeed: 26,
  // How far past its mark a reel rocks before it settles back (easeOutBack's
  // overshoot). With SETTLE_TRAVEL and settleMs this starts the braking run at
  // about topSpeed, so the reel slows rather than jumping ahead.
  overshoot: 0.8,
  // Win presentation: all lines trace in, then each is shown on its own.
  traceMs: 600,
  lineMs: 1300,
} as const;

// Symbols a reel rolls through while braking. The settled column is written
// this far ahead of the reel when braking starts — out of sight below the
// window, so the landing is never visible early.
export const SETTLE_TRAVEL = 7;

export const STRIP_LENGTH = 64;

export type ReelPhase = 'idle' | 'accelerating' | 'spinning' | 'settling' | 'stopped';

export interface Reel {
  strip: SlotSymbol[];
  offset: number;
  velocity: number;
  phase: ReelPhase;
  settleAt: number | null;
  settleFrom: number;
  settleTo: number;
  settleStartedAt: number;
  // The server's column for this reel, written into the strip when braking
  // starts. Null on an error stop: the reel then halts wherever it brakes.
  landing: SlotSymbol[] | null;
  // The last strip index a braking reel ticked past, for the click.
  lastTick: number;
}

export interface SlotSpinResponse {
  sessionId: string;
  reelMatrix: SlotSymbol[][];
  winningLines: Array<{
    lineIndex: number;
    symbol: SlotSymbol;
    count: number;
    cells: Array<[number, number]>;
    payout: string;
  }>;
  totalWin: string;
  newBalance: string;
  betAmount: string;
  multiplier: number;
  hashedServerSeed: string;
  clientSeed: string;
  nonce: number;
}

export interface SlotSounds {
  onSpinStart: () => void;
  onReelStop: (reelIndex: number) => void;
  onWin: (totalWin: string) => void;
  onLose: () => void;
}

// Spin and reel-stop clicks go through the app-wide sound engine, so the
// game's sound toggle governs them; the win and loss stings come from the
// stage reaction when the result is revealed.
export const DEFAULT_SOUNDS: SlotSounds = {
  onSpinStart: () => sfx('spin'),
  // Each reel lands a step higher than the last, so the stops build up.
  onReelStop: (reelIndex) => sfx('reelStop', 1 + reelIndex * 0.12),
  onWin: () => {},
  onLose: () => {},
};
