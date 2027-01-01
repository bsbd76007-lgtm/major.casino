import { randomBytes, randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { MINES, hashServerSeed } from '@major/shared';

import { INSTANT_ENGINES, blackjack, chicken, isInstantGame, mines } from '../engines';
import { computeCrashPoint } from '../engines/crash.engine';
import {
  BetLimitError,
  MaintenanceModeError,
  assertWagerAllowed,
  capPayout,
} from '../services/riskConfig.service';
import { SelfExcludedError } from '../services/saferPlay.service';
import type { EngineResult, SeedContext, ServerMessage } from '../types/engine.types';
import { CHICKEN_OPEN_MODES, blackjackView, checkInstantBet } from './betRules';
import { CrashRoundManager, type CrashRound } from './crashRound.manager';
import type { BlackjackState, ChickenState, CrashBet, MinesState } from './gameState.store';

// Demo play: every game with play money, on the same engines, odds, limits and
// payouts as the real ones. Do not give it its own odds — a demo that wins more
// than the real game misleads players about to deposit.
//
// This file must never import the ledger, config/prisma or the seed service.
// A demo round writes nothing: no wallet, transaction, GameSession, tickets,
// VIP or referral progress. The balance lives in memory and starts again at
// DEMO_BALANCE after a restart or a long break.

const D = Prisma.Decimal;
export const DEMO_BALANCE = '10000';
const IDLE_MS = 6 * 60 * 60 * 1000;

interface DemoPlayer {
  balance: Prisma.Decimal;
  lastSeen: number;
  mines?: MinesState;
  chicken?: ChickenState;
  blackjack?: BlackjackState;
  crash?: CrashBet;
}

export class DemoError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'DemoError';
  }
}

/** A throwaway seed per round: the player's real seed pair is never touched. */
function demoSeed(): SeedContext {
  const serverSeed = randomBytes(32).toString('hex');
  return {
    serverSeed,
    clientSeed: randomBytes(8).toString('hex'),
    nonce: 0,
    hashedServerSeed: hashServerSeed(serverSeed),
  };
}

const publicSeed = ({ hashedServerSeed, clientSeed, nonce }: SeedContext) => ({
  hashedServerSeed,
  clientSeed,
  nonce,
});

async function payoutOf(gameType: string, stake: string, multiplier: number): Promise<string> {
  const raw = new D(stake).mul(multiplier).toDecimalPlaces(8, Prisma.Decimal.ROUND_DOWN);
  return (await capPayout(gameType, raw)).payout.toString();
}

export class DemoTable {
  private players = new Map<string, DemoPlayer>();
  private crashRounds: CrashRoundManager;

  constructor(
    private readonly push: (userId: string, frame: ServerMessage) => void,
    /** Throws for a self-excluded player: demo play is play. */
    private readonly assertMayPlay: (userId: string) => Promise<void>
  ) {
    this.crashRounds = new CrashRoundManager(
      (round) =>
        this.push(round.userId, {
          type: 'CRASH_TICK',
          data: { roundId: round.roundId, multiplier: round.currentMultiplier },
        }),
      (round) => this.crashBust(round)
    );
  }

  stop() {
    this.crashRounds.stopAll();
    this.players.clear();
  }

  async handle(userId: string, gameType: string, envelope: Record<string, unknown>) {
    const payload = (envelope.payload ?? {}) as Record<string, unknown>;
    try {
      await this.route(userId, String(envelope.type ?? ''), gameType, payload);
    } catch (err) {
      const code =
        err instanceof DemoError
          ? err.code
          : err instanceof MaintenanceModeError
            ? err.code
            : err instanceof BetLimitError
              ? 'BET_LIMIT'
              : err instanceof SelfExcludedError
                ? 'SELF_EXCLUDED'
                : null;
      // Anything unexpected goes to the socket server's own handler and log,
      // but the demo page still needs its controls back.
      this.push(userId, {
        type: 'ERROR',
        data: {
          code: code ?? 'HANDLER_ERROR',
          message: code ? (err as Error).message : 'Something went wrong. Please try again.',
          ...(gameType ? { gameType } : {}),
        },
      });
      if (!code) throw err;
    }
  }

  private route(userId: string, type: string, gameType: string, payload: Record<string, unknown>) {
    switch (`${type}:${gameType}`) {
      case 'BET:MINES':
        return this.minesStart(userId, payload);
      case 'REVEAL_TILE:MINES':
        return this.minesReveal(userId, payload);
      case 'CASHOUT:MINES':
        return this.minesCashout(userId);
      case 'RESUME:MINES':
        return this.minesResume(userId);
      case 'BET:CHICKEN':
        return this.chickenStart(userId, payload);
      case 'STEP:CHICKEN':
        return this.chickenStep(userId);
      case 'CASHOUT:CHICKEN':
        return this.chickenCashout(userId);
      case 'RESUME:CHICKEN':
        return this.chickenResume(userId);
      case 'BET:CRASH':
        return this.crashBet(userId, payload);
      case 'CASHOUT:CRASH':
        return this.crashCashout(userId);
      case 'RESUME:CRASH':
        return this.crashResume(userId);
      case 'BET:BLACKJACK':
        return this.blackjackStart(userId, payload);
      case 'HIT:BLACKJACK':
      case 'STAND:BLACKJACK':
      case 'DOUBLE:BLACKJACK':
        return this.blackjackMove(userId, type as 'HIT' | 'STAND' | 'DOUBLE');
      case 'RESUME:BLACKJACK':
        return this.blackjackResume(userId);
    }
    if (type === 'SYNC') return this.pushBalance(userId);
    if (type === 'REFILL') {
      this.player(userId).balance = new D(DEMO_BALANCE);
      return this.pushBalance(userId);
    }
    if ((type === 'BET' || type === 'SPIN') && isInstantGame(gameType)) {
      return this.instantBet(userId, gameType, payload);
    }
    throw new DemoError('BAD_REQUEST', `Unsupported demo action: ${type} ${gameType}`);
  }

  // --- Play money --------------------------------------------------------------

  private player(userId: string): DemoPlayer {
    const now = Date.now();
    let player = this.players.get(userId);
    if (!player) {
      for (const [id, other] of this.players) {
        if (now - other.lastSeen > IDLE_MS) this.players.delete(id);
      }
      player = { balance: new D(DEMO_BALANCE), lastSeen: now };
      this.players.set(userId, player);
    }
    player.lastSeen = now;
    return player;
  }

  private balance(userId: string): string {
    return this.player(userId).balance.toString();
  }

  private pushBalance(userId: string) {
    this.push(userId, { type: 'BALANCE', data: { balance: this.balance(userId) } });
  }

  /** Minimum bet and maintenance mode, as for a real bet. Awaits: check before debiting. */
  private async checkStake(userId: string, gameType: string, raw: unknown): Promise<string> {
    let amount: Prisma.Decimal;
    try {
      amount = new D(String(raw ?? ''));
    } catch {
      throw new DemoError('BAD_REQUEST', 'Invalid bet amount');
    }
    if (!amount.isFinite() || amount.lte(0) || amount.decimalPlaces() > 8) {
      throw new DemoError('BAD_REQUEST', 'Invalid bet amount');
    }
    await this.assertMayPlay(userId);
    await assertWagerAllowed(gameType, amount);
    return amount.toString();
  }

  /** Synchronous, so two racing frames cannot spend the same play money. */
  private debit(userId: string, amount: string) {
    const player = this.player(userId);
    if (player.balance.lt(amount)) throw new DemoError('INSUFFICIENT_FUNDS', 'Insufficient funds');
    player.balance = player.balance.minus(amount);
  }

  private credit(userId: string, amount: string) {
    const player = this.player(userId);
    player.balance = player.balance.plus(amount);
  }

  private result(userId: string, data: Record<string, unknown>) {
    const balance = this.balance(userId);
    this.push(userId, { type: 'GAME_RESULT', data: { ...data, balance } });
  }

  // --- Single-step games ---------------------------------------------------------

  async playInstant(
    userId: string,
    gameType: keyof typeof INSTANT_ENGINES,
    amount: string,
    params: Record<string, unknown>
  ) {
    const check = checkInstantBet(gameType, amount, params);
    if (!check.ok) throw new DemoError(check.code, check.message);
    const charged = await this.checkStake(userId, gameType, check.charged);

    const seed = demoSeed();
    // Decided before the debit: a bad parameter throws without costing anything.
    const round: EngineResult = INSTANT_ENGINES[gameType](check.params, seed);
    this.debit(userId, charged);
    const payout = round.multiplier > 0 ? await payoutOf(gameType, amount, round.multiplier) : '0';
    this.credit(userId, payout);
    this.pushBalance(userId);

    return {
      sessionId: `demo-${randomUUID()}`,
      gameType,
      betAmount: charged,
      payout,
      multiplier: round.multiplier,
      win: round.win,
      resultData: round.resultData,
      ...publicSeed(seed),
      balance: this.balance(userId),
    };
  }

  private async instantBet(
    userId: string,
    gameType: keyof typeof INSTANT_ENGINES,
    payload: Record<string, unknown>
  ) {
    const params = (payload.params as Record<string, unknown>) ?? payload;
    this.result(userId, await this.playInstant(userId, gameType, String(payload.amount ?? ''), params));
  }

  // --- Mines ---------------------------------------------------------------------

  private async minesStart(userId: string, payload: Record<string, unknown>) {
    const minesCount = Number(
      (payload.params as { minesCount?: unknown } | undefined)?.minesCount ?? payload.minesCount
    );
    try {
      mines.assertValidMinesCount(minesCount);
    } catch (err) {
      throw new DemoError('BAD_PARAMS', err instanceof Error ? err.message : 'Invalid mines count');
    }
    const betAmount = await this.checkStake(userId, 'MINES', payload.amount);
    const player = this.player(userId);
    if (player.mines) throw new DemoError('GAME_IN_PROGRESS', 'You already have an active mines game');
    this.debit(userId, betAmount);

    const seed = demoSeed();
    player.mines = {
      userId,
      betTransactionId: 'demo',
      betAmount,
      currency: 'DEMO',
      layout: mines.generateLayout(minesCount, seed),
      seed,
      revealed: [],
      active: true,
    };
    this.push(userId, {
      type: 'BET_ACCEPTED',
      data: {
        gameType: 'MINES',
        minesCount,
        gridSize: 25,
        ...publicSeed(seed),
        balance: this.balance(userId),
      },
    });
  }

  private async minesReveal(userId: string, payload: Record<string, unknown>) {
    const player = this.player(userId);
    const state = player.mines;
    if (!state) throw new DemoError('NO_ACTIVE_GAME', 'No active mines game');
    const tile = Number(payload.tile);
    if (state.revealed.includes(tile)) throw new DemoError('ALREADY_REVEALED', 'Tile already revealed');

    if (mines.isMine(state.layout, tile)) {
      player.mines = undefined;
      return this.result(userId, {
        gameType: 'MINES',
        win: false,
        bust: true,
        hitTile: tile,
        minePositions: state.layout.minePositions,
        payout: '0',
        multiplier: 0,
      });
    }

    state.revealed.push(tile);
    const revealedCount = state.revealed.length;
    const multiplier = mines.multiplierAfter(state.layout.minesCount, revealedCount);
    const potentialPayout = await payoutOf('MINES', state.betAmount, multiplier);
    this.push(userId, {
      type: 'STATE_UPDATE',
      data: { gameType: 'MINES', revealedTile: tile, revealedCount, multiplier, potentialPayout },
    });
  }

  private async minesCashout(userId: string) {
    const player = this.player(userId);
    const state = player.mines;
    if (!state) throw new DemoError('NO_ACTIVE_GAME', 'No active mines game');
    if (state.revealed.length < MINES.minCashoutReveals) {
      throw new DemoError(
        'CASHOUT_LOCKED',
        `Reveal at least ${MINES.minCashoutReveals} tiles before cashing out`
      );
    }
    player.mines = undefined;
    const multiplier = mines.multiplierAfter(state.layout.minesCount, state.revealed.length);
    const payout = await payoutOf('MINES', state.betAmount, multiplier);
    this.credit(userId, payout);
    this.result(userId, {
      gameType: 'MINES',
      win: true,
      multiplier,
      payout,
      revealed: state.revealed,
      minePositions: state.layout.minePositions,
    });
  }

  private async minesResume(userId: string) {
    const state = this.player(userId).mines;
    if (!state) return this.push(userId, { type: 'RESUME_NONE', data: { gameType: 'MINES' } });
    const multiplier = mines.multiplierAfter(state.layout.minesCount, state.revealed.length);
    const potentialPayout =
      state.revealed.length > 0 ? await payoutOf('MINES', state.betAmount, multiplier) : null;
    this.push(userId, {
      type: 'BET_ACCEPTED',
      data: {
        gameType: 'MINES',
        resumed: true,
        amount: state.betAmount,
        minesCount: state.layout.minesCount,
        gridSize: 25,
        revealed: state.revealed,
        multiplier,
        potentialPayout,
        ...publicSeed(state.seed),
      },
    });
  }

  // --- Chicken Road ----------------------------------------------------------------

  private async chickenStart(userId: string, payload: Record<string, unknown>) {
    const mode = ((payload.params ?? {}) as Record<string, unknown>).mode;
    if (!chicken.isChickenMode(mode)) throw new DemoError('BAD_PARAMS', 'Unknown traffic mode');
    if (!CHICKEN_OPEN_MODES.has(mode)) throw new DemoError('BAD_PARAMS', 'That traffic mode is closed');
    const betAmount = await this.checkStake(userId, 'CHICKEN', payload.amount);
    const player = this.player(userId);
    if (player.chicken) {
      throw new DemoError('GAME_IN_PROGRESS', 'You already have a chicken round running');
    }
    this.debit(userId, betAmount);

    const seed = demoSeed();
    const maxLanes = chicken.maxLanes(mode);
    player.chicken = {
      userId,
      betTransactionId: 'demo',
      betAmount,
      currency: 'DEMO',
      mode,
      seed,
      lane: 0,
      maxLanes,
      bustLane: chicken.bustLane(mode, seed),
      active: true,
    };
    this.push(userId, {
      type: 'BET_ACCEPTED',
      data: {
        gameType: 'CHICKEN',
        mode,
        maxLanes,
        ...publicSeed(seed),
        balance: this.balance(userId),
      },
    });
  }

  private async chickenStep(userId: string) {
    const player = this.player(userId);
    const state = player.chicken;
    if (!state) throw new DemoError('NO_ACTIVE_GAME', 'No active chicken round');
    const lane = state.lane + 1;

    if (state.bustLane === lane) {
      player.chicken = undefined;
      return this.result(userId, {
        gameType: 'CHICKEN',
        win: false,
        bust: true,
        lane,
        bustLane: lane,
        payout: '0',
        multiplier: 0,
      });
    }

    state.lane = lane;
    if (lane >= state.maxLanes) return this.chickenPay(userId, state, true);
    const multiplier = chicken.multiplierAt(state.mode, lane);
    const potentialPayout = await payoutOf('CHICKEN', state.betAmount, multiplier);
    this.push(userId, {
      type: 'STATE_UPDATE',
      data: { gameType: 'CHICKEN', lane, multiplier, potentialPayout },
    });
  }

  private chickenCashout(userId: string) {
    const state = this.player(userId).chicken;
    if (!state) throw new DemoError('NO_ACTIVE_GAME', 'No active chicken round');
    const unlocksAt = chicken.minCashoutLane(state.mode);
    if (state.lane < unlocksAt) {
      throw new DemoError(
        'CASHOUT_LOCKED',
        `Cash out unlocks at lane ${unlocksAt} (${chicken.multiplierAt(state.mode, unlocksAt)}x)`
      );
    }
    return this.chickenPay(userId, state, false);
  }

  /** No Mega ticket here: those are counted from saved real rounds only. */
  private async chickenPay(userId: string, state: ChickenState, auto: boolean) {
    this.player(userId).chicken = undefined;
    const multiplier = chicken.multiplierAt(state.mode, state.lane);
    const payout = await payoutOf('CHICKEN', state.betAmount, multiplier);
    this.credit(userId, payout);
    this.result(userId, {
      gameType: 'CHICKEN',
      win: true,
      auto,
      lane: state.lane,
      bustLane: state.bustLane,
      multiplier,
      payout,
    });
  }

  private chickenResume(userId: string) {
    const state = this.player(userId).chicken;
    if (!state) return this.push(userId, { type: 'RESUME_NONE', data: { gameType: 'CHICKEN' } });
    this.push(userId, {
      type: 'BET_ACCEPTED',
      data: {
        gameType: 'CHICKEN',
        resumed: true,
        amount: state.betAmount,
        mode: state.mode,
        lane: state.lane,
        maxLanes: state.maxLanes,
        multiplier: chicken.multiplierAt(state.mode, state.lane),
        ...publicSeed(state.seed),
      },
    });
  }

  // --- Crash -----------------------------------------------------------------------

  private async crashBet(userId: string, payload: Record<string, unknown>) {
    const amount = await this.checkStake(userId, 'CRASH', payload.amount);
    const player = this.player(userId);
    if (player.crash) throw new DemoError('ROUND_IN_PROGRESS', 'Your round is still running');
    this.debit(userId, amount);

    const seed = demoSeed();
    player.crash = { userId, betTransactionId: 'demo', amount, currency: 'DEMO', settled: false };
    const round = this.crashRounds.start(userId, seed, computeCrashPoint(seed));
    this.push(userId, {
      type: 'BET_ACCEPTED',
      data: {
        gameType: 'CRASH',
        amount,
        balance: this.balance(userId),
        roundId: round.roundId,
        ...publicSeed(seed),
      },
    });
    this.push(userId, {
      type: 'CRASH_ROUND_START',
      data: { roundId: round.roundId, phase: 'RUNNING', ...publicSeed(seed) },
    });
  }

  private async crashCashout(userId: string) {
    const player = this.player(userId);
    const bet = player.crash;
    const round = this.crashRounds.get(userId);
    if (!bet || !round) throw new DemoError('NO_ACTIVE_BET', 'No active crash bet');
    const multiplier = this.crashRounds.liveMultiplier(userId);
    if (multiplier >= round.crashPoint) {
      throw new DemoError('ALREADY_CRASHED', 'Too late — already crashed');
    }
    this.crashRounds.end(userId);
    player.crash = undefined;
    this.push(userId, {
      type: 'CRASH_ROUND_END',
      data: { roundId: round.roundId, cashedOut: true, multiplier, crashPoint: round.crashPoint },
    });
    const payout = await payoutOf('CRASH', bet.amount, multiplier);
    this.credit(userId, payout);
    this.result(userId, { gameType: 'CRASH', win: true, multiplier, payout });
  }

  private crashBust(round: CrashRound) {
    const { userId } = round;
    this.player(userId).crash = undefined;
    this.push(userId, {
      type: 'CRASH_ROUND_END',
      data: { roundId: round.roundId, cashedOut: false, crashPoint: round.crashPoint },
    });
    this.result(userId, {
      gameType: 'CRASH',
      win: false,
      multiplier: 0,
      crashPoint: round.crashPoint,
      payout: '0',
    });
  }

  private crashResume(userId: string) {
    const bet = this.player(userId).crash;
    const round = this.crashRounds.get(userId);
    if (!bet || !round) return this.push(userId, { type: 'RESUME_NONE', data: { gameType: 'CRASH' } });
    const shared = { roundId: round.roundId, ...publicSeed(round.seed), resumed: true };
    this.push(userId, {
      type: 'BET_ACCEPTED',
      data: { gameType: 'CRASH', amount: bet.amount, ...shared },
    });
    this.push(userId, { type: 'CRASH_ROUND_START', data: { phase: 'RUNNING', ...shared } });
    this.push(userId, {
      type: 'CRASH_TICK',
      data: { roundId: round.roundId, multiplier: this.crashRounds.liveMultiplier(userId) },
    });
  }

  // --- Blackjack -------------------------------------------------------------------

  private async blackjackStart(userId: string, payload: Record<string, unknown>) {
    const amount = await this.checkStake(userId, 'BLACKJACK', payload.amount);
    const player = this.player(userId);
    if (player.blackjack) throw new DemoError('GAME_IN_PROGRESS', 'Finish the hand you are playing');
    this.debit(userId, amount);

    const seed = demoSeed();
    const state: BlackjackState = {
      userId,
      bets: [{ transactionId: 'demo', amount }],
      currency: 'DEMO',
      seed,
      hand: blackjack.dealBlackjack(seed),
      active: true,
    };
    player.blackjack = state;
    this.push(userId, {
      type: 'BET_ACCEPTED',
      data: { ...blackjackView(state.hand), ...publicSeed(seed), balance: this.balance(userId) },
    });
    if (blackjack.isNatural(state.hand.player) || blackjack.isNatural(state.hand.dealer)) {
      await this.blackjackFinish(userId, state);
    }
  }

  private async blackjackMove(userId: string, move: 'HIT' | 'STAND' | 'DOUBLE') {
    const state = this.player(userId).blackjack;
    if (!state) throw new DemoError('NO_ACTIVE_GAME', 'No hand in play');
    if (move === 'STAND') return this.blackjackFinish(userId, state);

    if (move === 'DOUBLE') {
      if (state.hand.player.length !== 2) {
        throw new DemoError('BAD_PARAMS', 'You can only double on two cards');
      }
      this.debit(userId, state.bets[0].amount);
      state.bets.push({ transactionId: 'demo', amount: state.bets[0].amount });
      blackjack.drawToPlayer(state.hand);
      return this.blackjackFinish(userId, state);
    }

    blackjack.drawToPlayer(state.hand);
    if (blackjack.handTotal(state.hand.player).total >= 21) return this.blackjackFinish(userId, state);
    this.push(userId, { type: 'STATE_UPDATE', data: blackjackView(state.hand) });
  }

  private async blackjackFinish(userId: string, state: BlackjackState) {
    this.player(userId).blackjack = undefined;
    const { hand } = state;
    if (blackjack.handTotal(hand.player).total <= 21) blackjack.playDealer(hand);
    const { outcome, multiplier } = blackjack.settleBlackjack(hand);
    const stake = state.bets.reduce((sum, bet) => sum.plus(bet.amount), new D(0)).toString();
    const payout = multiplier > 0 ? await payoutOf('BLACKJACK', stake, multiplier) : '0';
    this.credit(userId, payout);
    this.result(userId, {
      sessionId: `demo-${randomUUID()}`,
      gameType: 'BLACKJACK',
      betAmount: stake,
      payout,
      multiplier,
      win: multiplier > 0,
      resultData: {
        outcome,
        player: hand.player,
        dealer: hand.dealer,
        playerTotal: blackjack.handTotal(hand.player).total,
        dealerTotal: blackjack.handTotal(hand.dealer).total,
        doubled: state.bets.length > 1,
      },
      ...publicSeed(state.seed),
    });
  }

  private blackjackResume(userId: string) {
    const state = this.player(userId).blackjack;
    if (!state) return this.push(userId, { type: 'RESUME_NONE', data: { gameType: 'BLACKJACK' } });
    this.push(userId, {
      type: 'BET_ACCEPTED',
      data: { ...blackjackView(state.hand), amount: state.bets[0].amount, resumed: true },
    });
  }
}
