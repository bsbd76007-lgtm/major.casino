'use client';

import type { SlotSymbol } from '@major/shared';

import { sfx } from '@/lib/sound';

export const TIMING = {
  accelerateMs: 380,
  minSpinMs: 1500,
  // Reels stop one by one with a real gap between them, so each one lands.
  stagger: 420,
  settleMs: 620,
  topSpeed: 26,
} as const;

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

export const SILENT: SlotSounds = {
  onSpinStart: () => {},
  onReelStop: () => {},
  onWin: () => {},
  onLose: () => {},
};

// Spin and reel-stop clicks go through the app-wide sound engine, so the
// game's sound toggle governs them; the win and loss stings come from the
// stage reaction when the result is revealed.
export const DEFAULT_SOUNDS: SlotSounds = {
  onSpinStart: () => sfx('spin'),
  onReelStop: () => sfx('reelStop'),
  onWin: () => {},
  onLose: () => {},
};
