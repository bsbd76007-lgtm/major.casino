import type { ChickenMode } from '@major/shared';
import type { MinesLayout } from '../engines/mines.engine';
import type { BlackjackHandState } from '../engines/blackjack.engine';
import type { SeedContext } from '../types/engine.types';

export interface MinesState {
  userId: string;
  betTransactionId: string;
  betAmount: string;
  currency: string;
  layout: MinesLayout;
  seed: SeedContext;
  revealed: number[];
  active: boolean;
}

export interface ChickenState {
  userId: string;
  betTransactionId: string;
  betAmount: string;
  currency: string;
  mode: ChickenMode;
  seed: SeedContext;
  lane: number;
  maxLanes: number;
  bustLane: number | null;
  active: boolean;
}

export interface CrashBet {
  userId: string;
  betTransactionId: string;
  amount: string;
  currency: string;
  cashedOutAt?: number;
  settled: boolean;
}

export interface BlackjackState {
  userId: string;
  // One stake per bet transaction: the opening bet, then any double.
  bets: Array<{ transactionId: string; amount: string }>;
  currency: string;
  seed: SeedContext;
  hand: BlackjackHandState;
  // Cleared the moment a move starts settling, so a double-tap cannot act twice.
  active: boolean;
}

export interface HighwayState {
  userId: string;
  betTransactionId: string;
  amount: string;
  currency: string;
  seed: SeedContext;
  endAt: number;
  startedAt: number;
  roundId: string;
  timer: ReturnType<typeof setTimeout> | null;
  settled: boolean;
}

class GameStateStore {
  readonly blackjack = new Map<string, BlackjackState>();
  readonly highway = new Map<string, HighwayState>();
  private mines = new Map<string, MinesState>();
  private crashBets = new Map<string, CrashBet>();
  private chicken = new Map<string, ChickenState>();

  setMines(state: MinesState) {
    this.mines.set(state.userId, state);
  }
  getMines(userId: string): MinesState | undefined {
    return this.mines.get(userId);
  }
  clearMines(userId: string) {
    this.mines.delete(userId);
  }

  setChicken(state: ChickenState) {
    this.chicken.set(state.userId, state);
  }
  getChicken(userId: string): ChickenState | undefined {
    return this.chicken.get(userId);
  }
  clearChicken(userId: string) {
    this.chicken.delete(userId);
  }

  addCrashBet(bet: CrashBet) {
    this.crashBets.set(bet.userId, bet);
  }
  getCrashBet(userId: string): CrashBet | undefined {
    return this.crashBets.get(userId);
  }
  clearCrashBet(userId: string) {
    this.crashBets.delete(userId);
  }
  allCrashBets(): CrashBet[] {
    return [...this.crashBets.values()];
  }
}

export const gameState = new GameStateStore();
