import { Prisma, TransactionType } from '@prisma/client';
import { prisma } from '../config/prisma';
import { auditWithin } from './audit.service';
import { assertWagerAllowed } from './riskConfig.service';
import { HOUSE_EDGE } from '../config/game.config';
import { randomUUID } from 'crypto';
import { BONUS_TYPES, BONUS_WAGER_MULTIPLIER, bonusRequirement } from './depositBonus.service';
import { assertNotExcluded } from './saferPlay.service';
import { consumeSeed } from './provableFair.service';
import type { SeedContext } from '../types/engine.types';

const D = Prisma.Decimal;

type Tx = Prisma.TransactionClient;

/**
 * Converts bonus money into cash once the wallet's bonus requirement is met:
 * everything in `bonusBalance` moves to `balance`, and every pending bonus is
 * marked COMPLETED. Bets count toward it whether paid with cash or bonus.
 */
async function reconcileBonus(tx: Tx, walletId: string): Promise<void> {
  const req = await bonusRequirement(tx, walletId);
  if (!req || req.wagered.lessThan(req.required)) return;

  const wallet = await tx.wallet.findUniqueOrThrow({
    where: { id: walletId },
    select: { bonusBalance: true },
  });
  await tx.wallet.update({
    where: { id: walletId },
    data: {
      balance: { increment: wallet.bonusBalance },
      bonusBalance: { decrement: wallet.bonusBalance },
    },
  });
  await tx.transaction.updateMany({
    where: { walletId, type: { in: BONUS_TYPES }, status: 'PENDING' },
    data: { status: 'COMPLETED' },
  });
}

/** What the player can stake: cash plus bonus money. */
function playable(wallet: { balance: Prisma.Decimal; bonusBalance: Prisma.Decimal }): string {
  return wallet.balance.plus(wallet.bonusBalance).toString();
}

export class InsufficientFundsError extends Error {
  constructor() {
    super('Insufficient funds');
    this.name = 'InsufficientFundsError';
  }
}

export class WalletNotFoundError extends Error {
  constructor() {
    super('Wallet not found');
    this.name = 'WalletNotFoundError';
  }
}

export class AccountFrozenError extends Error {
  constructor() {
    super('Account is frozen');
    this.name = 'AccountFrozenError';
  }
}

function toAmount(amount: string | number, field = 'amount'): Prisma.Decimal {
  let dec: Prisma.Decimal;
  try {
    dec = new D(amount);
  } catch {
    throw new Error(`ledger: invalid ${field}`);
  }
  if (!dec.isFinite() || dec.lessThanOrEqualTo(0)) {
    throw new Error(`ledger: ${field} must be a positive finite number`);
  }
  return dec;
}

export interface ProcessBetInput {
  userId: string;
  amount: string;
  gameType: string;
  currency?: string;
  /** More stake on a round already running, such as a Blackjack double. */
  midRound?: boolean;
}

export interface ProcessBetResult {
  transactionId: string;
  walletId: string;
  balance: string;
}

export async function processBet(
  input: ProcessBetInput
): Promise<ProcessBetResult> {
  const currency = input.currency ?? 'USD';
  const amount = toAmount(input.amount, 'bet amount');

  await assertWagerAllowed(input.gameType, amount, input.midRound);

  const result = await prisma.$transaction(async (tx) => {
    const account = await tx.user.findUnique({
      where: { id: input.userId },
      select: { frozen: true, selfExcludedUntil: true },
    });
    if (account?.frozen) throw new AccountFrozenError();
    assertNotExcluded(account?.selfExcludedUntil);

    const [wallet] = await tx.$queryRaw<
      Array<{ id: string; balance: Prisma.Decimal; bonusBalance: Prisma.Decimal }>
    >`SELECT id, balance, "bonusBalance" FROM "Wallet"
      WHERE "userId" = ${input.userId} AND currency = ${currency} FOR UPDATE`;
    if (!wallet) throw new WalletNotFoundError();

    // Cash first; bonus money covers only what cash cannot.
    const fromCash = D.min(new D(wallet.balance), amount);
    const fromBonus = amount.minus(fromCash);

    const debited = await tx.wallet.updateMany({
      where: {
        id: wallet.id,
        balance: { gte: fromCash },
        bonusBalance: { gte: fromBonus },
      },
      data: { balance: { decrement: fromCash }, bonusBalance: { decrement: fromBonus } },
    });

    if (debited.count !== 1) {
      throw new InsufficientFundsError();
    }

    const bet = await tx.transaction.create({
      data: {
        walletId: wallet.id,
        type: TransactionType.BET,
        amount,
        bonusAmount: fromBonus,
        status: 'COMPLETED',
      },
      select: { id: true },
    });

    await reconcileBonus(tx, wallet.id);

    const updated = await tx.wallet.findUniqueOrThrow({
      where: { id: wallet.id },
      select: { balance: true, bonusBalance: true },
    });

    return {
      transactionId: bet.id,
      walletId: wallet.id,
      balance: playable(updated),
    };
  });

  return result;
}

export interface ProcessWinInput {
  userId: string;
  betId: string;
  payoutAmount: string;
  currency?: string;
}

export interface ProcessWinResult {
  transactionId: string;
  balance: string;
}

export async function processWin(
  input: ProcessWinInput
): Promise<ProcessWinResult> {
  return prisma.$transaction((tx) => creditWin(tx, input));
}

/** processWin's body, usable inside a larger transaction. */
async function creditWin(tx: Tx, input: ProcessWinInput): Promise<ProcessWinResult> {
  const currency = input.currency ?? 'USD';
  const payout = toAmount(input.payoutAmount, 'payout amount');
  const idempotencyKey = `win:${input.betId}`;
  {
    const wallet = await tx.wallet.findUnique({
      where: { userId_currency: { userId: input.userId, currency } },
      select: { id: true, balance: true, bonusBalance: true },
    });
    if (!wallet) throw new WalletNotFoundError();

    const existing = await tx.transaction.findUnique({
      where: { txHash: idempotencyKey },
      select: { id: true },
    });
    if (existing) {
      return {
        transactionId: existing.id,
        balance: playable(wallet),
      };
    }

    // A win returns to the pots the stake came from, in the same proportion,
    // so bonus money cannot be turned into cash by winning with it. If the
    // bonus converted while the round was open, its share is cash already.
    const [bet, active] = await Promise.all([
      tx.transaction.findUnique({
        where: { id: input.betId },
        select: { amount: true, bonusAmount: true },
      }),
      tx.transaction.findFirst({
        where: { walletId: wallet.id, type: { in: BONUS_TYPES }, status: 'PENDING' },
        select: { id: true },
      }),
    ]);
    const toBonus =
      bet && active && bet.bonusAmount.gt(0)
        ? payout
            .mul(bet.bonusAmount)
            .dividedBy(bet.amount)
            .toDecimalPlaces(8, Prisma.Decimal.ROUND_DOWN)
        : new D(0);
    const toCash = payout.minus(toBonus);

    const win = await tx.transaction.create({
      data: {
        walletId: wallet.id,
        type: TransactionType.WIN,
        amount: payout,
        bonusAmount: toBonus,
        status: 'COMPLETED',
        txHash: idempotencyKey,
      },
      select: { id: true },
    });

    const updated = await tx.wallet.update({
      where: { id: wallet.id },
      data: { balance: { increment: toCash }, bonusBalance: { increment: toBonus } },
      select: { balance: true, bonusBalance: true },
    });

    return { transactionId: win.id, balance: playable(updated) };
  }
}

/**
 * Finishes a multi-step round (Blackjack and friends) atomically: the win, if
 * any, and the GameSession commit together, so a round is never paid without
 * being recorded — or recorded without being paid.
 */
export async function settleRound(input: {
  userId: string;
  currency?: string;
  betId: string;
  payout: string;
  session: Omit<Prisma.GameSessionUncheckedCreateInput, 'userId'>;
}): Promise<{ sessionId: string; balance: string }> {
  const currency = input.currency ?? 'USD';
  return prisma.$transaction(async (tx) => {
    let balance: string;
    if (new D(input.payout).gt(0)) {
      balance = (await creditWin(tx, { userId: input.userId, betId: input.betId, payoutAmount: input.payout, currency })).balance;
    } else {
      const wallet = await tx.wallet.findUnique({
        where: { userId_currency: { userId: input.userId, currency } },
        select: { balance: true, bonusBalance: true },
      });
      if (!wallet) throw new WalletNotFoundError();
      balance = playable(wallet);
    }
    const session = await tx.gameSession.create({
      data: { ...input.session, userId: input.userId },
      select: { id: true },
    });
    return { sessionId: session.id, balance };
  });
}

/**
 * Gives back the stakes of a round that could not be finished. Each bet is
 * marked CANCELED and its amount returns to the pots it came from (cash and
 * bonus). Idempotent: a bet that is already cancelled is not refunded twice.
 */
export async function refundBets(input: {
  userId: string;
  currency?: string;
  betIds: string[];
}): Promise<{ refunded: string; balance: string }> {
  const currency = input.currency ?? 'USD';
  return prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.findUnique({
      where: { userId_currency: { userId: input.userId, currency } },
      select: { id: true },
    });
    if (!wallet) throw new WalletNotFoundError();
    let cash = new D(0);
    let bonus = new D(0);
    for (const id of input.betIds) {
      const cancelled = await tx.transaction.updateMany({
        where: { id, walletId: wallet.id, type: TransactionType.BET, status: 'COMPLETED' },
        data: { status: 'CANCELED' },
      });
      if (cancelled.count !== 1) continue;
      const bet = await tx.transaction.findUniqueOrThrow({ where: { id }, select: { amount: true, bonusAmount: true } });
      cash = cash.plus(bet.amount.minus(bet.bonusAmount));
      bonus = bonus.plus(bet.bonusAmount);
    }
    const updated = await tx.wallet.update({
      where: { id: wallet.id },
      data: { balance: { increment: cash }, bonusBalance: { increment: bonus } },
      select: { balance: true, bonusBalance: true },
    });
    return { refunded: cash.plus(bonus).toFixed(8), balance: playable(updated) };
  });
}

export interface InstantRoundInput<R> {
  userId: string;
  gameType: string;
  /** What is debited (the stake, plus any fee such as Avia's safe landing). */
  charged: string;
  currency?: string;
  /** Decides the round from the consumed seed. Pure: no I/O. */
  play: (seed: SeedContext) => R & { multiplier: number };
  /** The (risk-capped) payout for a winning multiplier. */
  payoutFor: (multiplier: number) => Promise<string>;
  /** The GameSession.resultData to record. */
  resultData: (round: R) => Prisma.InputJsonValue;
  /**
   * The client's key for this bet click. Unique per user: a second round
   * with the same key fails on the unique index inside this transaction,
   * so it rolls back before any money moves (see findRoundByKey).
   */
  idempotencyKey?: string;
}

export interface InstantRoundResult<R> {
  betId: string;
  sessionId: string;
  seed: SeedContext;
  round: R & { multiplier: number };
  payout: string;
  balance: string;
}

/**
 * Settles a single-step game in ONE database transaction: consume the nonce,
 * lock the wallet, debit the stake, credit the win, write both ledger rows
 * and the GameSession. That is about 8 round trips instead of 11 (loss) or
 * 19 (win) for processBet + nextSeedContext + processWin + session insert,
 * which matters when every round trip crosses a region. It is also safer:
 * if any step fails — a missing enum value, a constraint — the whole round
 * rolls back, so a player is never debited for a round that was not recorded.
 *
 * Money semantics are exactly processBet + processWin: cash pays first and
 * bonus covers the rest; the bet counts toward the bonus wagering, and if
 * that completes the requirement the bonus converts to cash before the win
 * is credited; a win returns to the pots the stake came from only while a
 * bonus is still pending.
 */
export async function settleInstantRound<R>(input: InstantRoundInput<R>): Promise<InstantRoundResult<R>> {
  const currency = input.currency ?? 'USD';
  const amount = toAmount(input.charged, 'bet amount');

  await assertWagerAllowed(input.gameType, amount);

  return prisma.$transaction(async (tx) => {
    const seed = await consumeSeed(tx, input.userId);

    const [wallet] = await tx.$queryRaw<
      Array<{ id: string; balance: Prisma.Decimal; bonusBalance: Prisma.Decimal; frozen: boolean; selfExcludedUntil: Date | null }>
    >`SELECT w.id, w.balance, w."bonusBalance", u.frozen, u."selfExcludedUntil"
      FROM "Wallet" w JOIN "User" u ON u.id = w."userId"
      WHERE w."userId" = ${input.userId} AND w.currency = ${currency}
      FOR UPDATE OF w`;
    if (!wallet) {
      const account = await tx.user.findUnique({ where: { id: input.userId }, select: { frozen: true } });
      if (account?.frozen) throw new AccountFrozenError();
      throw new WalletNotFoundError();
    }
    if (wallet.frozen) throw new AccountFrozenError();
    assertNotExcluded(wallet.selfExcludedUntil);

    const balance = new D(wallet.balance);
    const bonusBalance = new D(wallet.bonusBalance);
    if (balance.plus(bonusBalance).lessThan(amount)) throw new InsufficientFundsError();
    const fromCash = D.min(balance, amount);
    const fromBonus = amount.minus(fromCash);

    // Bonus state: is one pending, and does this bet complete its wagering?
    const pending = await tx.transaction.aggregate({
      _sum: { amount: true },
      _min: { createdAt: true },
      where: { walletId: wallet.id, type: { in: BONUS_TYPES }, status: 'PENDING' },
    });
    let converts = false;
    if (pending._min.createdAt) {
      const bets = await tx.transaction.aggregate({
        _sum: { amount: true },
        where: { walletId: wallet.id, type: TransactionType.BET, status: { not: 'CANCELED' }, createdAt: { gte: pending._min.createdAt } },
      });
      const required = (pending._sum.amount ?? new D(0)).mul(BONUS_WAGER_MULTIPLIER);
      converts = (bets._sum.amount ?? new D(0)).plus(amount).greaterThanOrEqualTo(required);
    }
    const bonusStillPending = Boolean(pending._min.createdAt) && !converts;

    const round = input.play(seed);
    const payoutText = round.multiplier > 0 ? await input.payoutFor(round.multiplier) : '0';
    const payout = new D(payoutText);
    const toBonus =
      payout.gt(0) && bonusStillPending && fromBonus.gt(0)
        ? payout.mul(fromBonus).dividedBy(amount).toDecimalPlaces(8, Prisma.Decimal.ROUND_DOWN)
        : new D(0);
    const toCash = payout.minus(toBonus);

    // One wallet write for the whole round. When the bonus converts, the
    // remaining bonus money (after its share of the stake) becomes cash.
    const leftoverBonus = bonusBalance.minus(fromBonus);
    const cashDelta = converts
      ? toCash.minus(fromCash).plus(leftoverBonus)
      : toCash.minus(fromCash);
    // Converting empties the bonus pot entirely: the stake's bonus share plus the rest.
    const bonusDelta = converts ? bonusBalance.negated() : toBonus.minus(fromBonus);
    const updated = await tx.wallet.update({
      where: { id: wallet.id },
      data: { balance: { increment: cashDelta }, bonusBalance: { increment: bonusDelta } },
      select: { balance: true, bonusBalance: true },
    });
    if (converts) {
      await tx.transaction.updateMany({
        where: { walletId: wallet.id, type: { in: BONUS_TYPES }, status: 'PENDING' },
        data: { status: 'COMPLETED' },
      });
    }

    const betId = randomUUID();
    const placedAt = new Date();
    const rows: Prisma.TransactionCreateManyInput[] = [
      {
        id: betId,
        walletId: wallet.id,
        type: TransactionType.BET,
        amount,
        bonusAmount: fromBonus,
        status: 'COMPLETED',
        createdAt: placedAt,
      },
    ];
    if (payout.gt(0)) {
      rows.push({
        walletId: wallet.id,
        type: TransactionType.WIN,
        amount: payout,
        bonusAmount: toBonus,
        status: 'COMPLETED',
        txHash: `win:${betId}`,
        // A millisecond after the bet, so history sorts bet before win.
        createdAt: new Date(placedAt.getTime() + 1),
      });
    }
    await tx.transaction.createMany({ data: rows });

    const session = await tx.gameSession.create({
      data: {
        userId: input.userId,
        gameType: input.gameType as Prisma.GameSessionCreateInput['gameType'],
        betAmount: amount,
        payout,
        multiplier: round.multiplier,
        serverSeed: seed.serverSeed,
        clientSeed: seed.clientSeed,
        nonce: seed.nonce,
        resultData: input.resultData(round),
        idempotencyKey: input.idempotencyKey ?? null,
      },
      select: { id: true },
    });

    return {
      betId,
      sessionId: session.id,
      seed,
      round,
      payout: payoutText,
      balance: playable(updated),
    };
  });
}

/** The round a user already settled under this idempotency key, if any. */
export async function findRoundByKey(userId: string, idempotencyKey: string) {
  return prisma.gameSession.findUnique({
    where: { userId_idempotencyKey: { userId, idempotencyKey } },
    select: {
      id: true,
      gameType: true,
      betAmount: true,
      payout: true,
      multiplier: true,
      resultData: true,
      serverSeed: true,
      clientSeed: true,
      nonce: true,
    },
  });
}

/** Did this error come from a second round reusing an idempotency key? */
export function isDuplicateRoundKey(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') return false;
  const target = (err.meta as { target?: unknown } | undefined)?.target;
  return Array.isArray(target) ? target.includes('idempotencyKey') : String(target ?? '').includes('idempotencyKey');
}

export interface AwardBonusInput {
  userId: string;
  amount: string;
  currency?: string;
  txHash?: string;
}

export interface AwardBonusResult {
  transactionId: string;
  balance: string;
}

export async function awardBonus(
  input: AwardBonusInput
): Promise<AwardBonusResult> {
  const currency = input.currency ?? 'USD';
  const amount = toAmount(input.amount, 'bonus amount');

  return prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.upsert({
      where: { userId_currency: { userId: input.userId, currency } },
      update: {},
      create: { userId: input.userId, currency, balance: new D(0) },
      select: { id: true },
    });

    const updated = await tx.wallet.update({
      where: { id: wallet.id },
      data: { balance: { increment: amount } },
      select: { balance: true },
    });

    const bonusTx = await tx.transaction.create({
      data: {
        walletId: wallet.id,
        type: TransactionType.DEPOSIT,
        amount,
        status: 'COMPLETED',
        txHash:
          input.txHash ??
          `bonus:${input.userId}:${Date.now()}:${Math.random()
            .toString(36)
            .slice(2, 10)}`,
      },
      select: { id: true },
    });

    return { transactionId: bonusTx.id, balance: updated.balance.toString() };
  });
}

export interface TransferBetweenUsersInput {
  fromUserId: string;
  toUserId: string;
  amount: string;
  currency?: string;
}

export interface TransferBetweenUsersResult {
  fromBalance: string;
  toBalance: string;
}

export async function transferBetweenUsers(
  input: TransferBetweenUsersInput
): Promise<TransferBetweenUsersResult> {
  const currency = input.currency ?? 'USD';
  const amount = toAmount(input.amount, 'transfer amount');

  return prisma.$transaction(async (tx) => {
    const sender = await tx.user.findUnique({
      where: { id: input.fromUserId },
      select: { frozen: true },
    });
    if (sender?.frozen) throw new AccountFrozenError();

    const fromWallet = await tx.wallet.findUnique({
      where: { userId_currency: { userId: input.fromUserId, currency } },
      select: { id: true, balance: true },
    });
    if (!fromWallet) throw new WalletNotFoundError();

    const toWallet = await tx.wallet.upsert({
      where: { userId_currency: { userId: input.toUserId, currency } },
      update: {},
      create: { userId: input.toUserId, currency, balance: new D(0) },
      select: { id: true },
    });

    const debited = await tx.wallet.updateMany({
      where: { id: fromWallet.id, balance: { gte: amount } },
      data: { balance: { decrement: amount } },
    });
    if (debited.count !== 1) {
      throw new InsufficientFundsError();
    }

    await tx.transaction.create({
      data: {
        walletId: fromWallet.id,
        type: TransactionType.WITHDRAWAL,
        amount,
        status: 'COMPLETED',
        txHash: `tip:${input.fromUserId}:${input.toUserId}:${Date.now()}:${Math.random()
          .toString(36)
          .slice(2, 10)}`,
      },
    });

    const updatedTo = await tx.wallet.update({
      where: { id: toWallet.id },
      data: { balance: { increment: amount } },
      select: { balance: true },
    });

    const updatedFrom = await tx.wallet.findUniqueOrThrow({
      where: { id: fromWallet.id },
      select: { balance: true },
    });

    await tx.transaction.create({
      data: {
        walletId: toWallet.id,
        type: TransactionType.DEPOSIT,
        amount,
        status: 'COMPLETED',
        txHash: `tip:${input.fromUserId}:${input.toUserId}:${Date.now()}:${Math.random()
          .toString(36)
          .slice(2, 10)}`,
      },
    });

    return {
      fromBalance: updatedFrom.balance.toString(),
      toBalance: updatedTo.balance.toString(),
    };
  });
}

export interface SettleAffiliateRewardInput {
  gameType: string;
  userId: string;
  betId: string;
  stake: string;
  payout?: string;
  currency?: string;
}

export interface AffiliateRewardResult {
  transactionId: string;
  referrerId: string;
  amount: string;
  affiliateBalance: string;
  replayed: boolean;
}

function affiliateEdge(gameType: string): Prisma.Decimal {
  if (gameType === 'ROULETTE') return new D(1).dividedBy(37);
  const edge = (HOUSE_EDGE as Record<string, number>)[gameType];
  return new D(typeof edge === 'number' && edge > 0 ? edge : 0);
}

export async function settleAffiliateReward(
  input: SettleAffiliateRewardInput
): Promise<AffiliateRewardResult | null> {
  const currency = input.currency ?? 'USD';
  let stake = toAmount(input.stake, 'stake');

  // Commission is paid on cash stakes only. Paying it on bonus-funded stakes
  // would let a self-referred account turn bonus money into affiliate cash.
  const bet = await prisma.transaction.findUnique({
    where: { id: input.betId },
    select: { amount: true, bonusAmount: true, type: true },
  });
  if (bet?.type === TransactionType.BET && bet.bonusAmount.gt(0)) {
    stake = stake
      .mul(bet.amount.minus(bet.bonusAmount))
      .dividedBy(bet.amount)
      .toDecimalPlaces(8, Prisma.Decimal.ROUND_DOWN);
  }

  const netLoss = stake.mul(affiliateEdge(input.gameType));
  if (netLoss.lessThanOrEqualTo(0)) return null;

  const idempotencyKey = `affiliate:${input.betId}`;

  const attempt = () => prisma.$transaction(async (tx) => {
    const player = await tx.user.findUnique({
      where: { id: input.userId },
      select: { referredById: true },
    });
    const referrerId = player?.referredById;
    if (!referrerId) return null;

    if (referrerId === input.userId) return null;

    const existing = await tx.transaction.findUnique({
      where: { txHash: idempotencyKey },
      select: {
        id: true,
        amount: true,
        wallet: { select: { userId: true, affiliateBalance: true } },
      },
    });
    if (existing) {
      return {
        transactionId: existing.id,
        referrerId: existing.wallet.userId,
        amount: existing.amount.toFixed(8),
        affiliateBalance: existing.wallet.affiliateBalance.toString(),
        replayed: true,
      };
    }

    const referrer = await tx.user.findUnique({
      where: { id: referrerId },
      select: { revSharePercentage: true },
    });
    if (!referrer) return null;

    const pct = referrer.revSharePercentage;
    if (pct.lessThanOrEqualTo(0)) return null;

    const reward = netLoss
      .mul(pct)
      .dividedBy(100)
      .toDecimalPlaces(8, Prisma.Decimal.ROUND_DOWN);
    if (reward.lessThanOrEqualTo(0)) return null;

    const wallet = await tx.wallet.upsert({
      where: { userId_currency: { userId: referrerId, currency } },
      update: {},
      create: { userId: referrerId, currency, balance: new D(0) },
      select: { id: true },
    });

    const credited = await tx.wallet.update({
      where: { id: wallet.id },
      data: { affiliateBalance: { increment: reward } },
      select: { affiliateBalance: true },
    });

    const record = await tx.transaction.create({
      data: {
        walletId: wallet.id,
        type: TransactionType.AFFILIATE_REWARD,
        amount: reward,
        status: 'COMPLETED',
        txHash: idempotencyKey,
      },
      select: { id: true },
    });

    return {
      transactionId: record.id,
      referrerId,
      amount: reward.toFixed(8),
      affiliateBalance: credited.affiliateBalance.toString(),
      replayed: false,
    };
  });

  try {
    return await attempt();
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      return attempt();
    }
    throw err;
  }
}

export class NothingToClaimError extends Error {
  constructor() {
    super('No affiliate earnings to claim');
    this.name = 'NothingToClaimError';
  }
}

export interface ClaimAffiliateResult {
  transactionId: string;
  claimed: string;
  balance: string;
  affiliateBalance: string;
}

export async function claimAffiliateEarnings(input: {
  userId: string;
  currency?: string;
}): Promise<ClaimAffiliateResult> {
  const currency = input.currency ?? 'USD';

  return prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.findUnique({
      where: { userId_currency: { userId: input.userId, currency } },
      select: { id: true, affiliateBalance: true },
    });
    if (!wallet) throw new WalletNotFoundError();

    const amount = wallet.affiliateBalance;
    if (amount.lessThanOrEqualTo(0)) throw new NothingToClaimError();

    const swept = await tx.wallet.updateMany({
      where: { id: wallet.id, affiliateBalance: { gte: amount } },
      data: {
        affiliateBalance: { decrement: amount },
        balance: { increment: amount },
      },
    });
    if (swept.count !== 1) throw new NothingToClaimError();

    const record = await tx.transaction.create({
      data: {
        walletId: wallet.id,
        type: TransactionType.AFFILIATE_CLAIM,
        amount,
        status: 'COMPLETED',
      },
      select: { id: true },
    });

    const updated = await tx.wallet.findUniqueOrThrow({
      where: { id: wallet.id },
      select: { balance: true, affiliateBalance: true },
    });

    return {
      transactionId: record.id,
      claimed: amount.toFixed(8),
      balance: updated.balance.toString(),
      affiliateBalance: updated.affiliateBalance.toString(),
    };
  });
}

export async function getBalance(
  userId: string,
  currency = 'USD'
): Promise<string> {
  const wallet = await prisma.wallet.findUnique({
    where: { userId_currency: { userId, currency } },
    select: { balance: true, bonusBalance: true },
  });
  if (!wallet) throw new WalletNotFoundError();
  return playable(wallet);
}

export interface AdjustBalanceInput {
  userId: string;
  amount: string;
  direction: 'CREDIT' | 'DEBIT';
  currency?: string;
  idempotencyKey: string;
  audit: { adminId: string; reason: string };
}

export interface AdjustBalanceResult {
  transactionId: string;
  balance: string;
  replayed: boolean;
}

export async function adjustBalance(
  input: AdjustBalanceInput
): Promise<AdjustBalanceResult> {
  const currency = input.currency ?? 'USD';
  const amount = toAmount(input.amount, 'adjustment amount');
  const idempotencyKey = `adj:${input.idempotencyKey}`;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.transaction.findUnique({
      where: { txHash: idempotencyKey },
      select: { id: true, wallet: { select: { balance: true } } },
    });
    if (existing) {
      return {
        transactionId: existing.id,
        balance: existing.wallet.balance.toString(),
        replayed: true,
      };
    }

    const wallet = await tx.wallet.upsert({
      where: { userId_currency: { userId: input.userId, currency } },
      update: {},
      create: { userId: input.userId, currency, balance: new D(0) },
      select: { id: true },
    });

    if (input.direction === 'DEBIT') {
      const debited = await tx.wallet.updateMany({
        where: { id: wallet.id, balance: { gte: amount } },
        data: { balance: { decrement: amount } },
      });
      if (debited.count !== 1) throw new InsufficientFundsError();
    } else {
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { balance: { increment: amount } },
      });
    }

    const record = await tx.transaction.create({
      data: {
        walletId: wallet.id,
        type:
          input.direction === 'CREDIT'
            ? TransactionType.DEPOSIT
            : TransactionType.WITHDRAWAL,
        amount,
        status: 'COMPLETED',
        txHash: idempotencyKey,
      },
      select: { id: true },
    });

    const updated = await tx.wallet.findUniqueOrThrow({
      where: { id: wallet.id },
      select: { balance: true },
    });

    await auditWithin(tx, {
      adminId: input.audit.adminId,
      action: 'BALANCE_ADJUSTED',
      targetUserId: input.userId,
      details: {
        amount: input.amount,
        direction: input.direction,
        reason: input.audit.reason,
        transactionId: record.id,
        balanceAfter: updated.balance.toString(),
      },
    });

    return {
      transactionId: record.id,
      balance: updated.balance.toString(),
      replayed: false,
    };
  });
}

export class WithdrawalStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WithdrawalStateError';
  }
}

export async function requestWithdrawal(input: {
  userId: string;
  amount: string;
  currency?: string;
}): Promise<{ transactionId: string; balance: string }> {
  const currency = input.currency ?? 'USD';
  const amount = toAmount(input.amount, 'withdrawal amount');

  return prisma.$transaction(async (tx) => {
    const account = await tx.user.findUnique({
      where: { id: input.userId },
      select: { frozen: true },
    });
    if (account?.frozen) throw new AccountFrozenError();

    const wallet = await tx.wallet.findUnique({
      where: { userId_currency: { userId: input.userId, currency } },
      select: { id: true },
    });
    if (!wallet) throw new WalletNotFoundError();

    const debited = await tx.wallet.updateMany({
      where: { id: wallet.id, balance: { gte: amount } },
      data: { balance: { decrement: amount } },
    });
    if (debited.count !== 1) throw new InsufficientFundsError();

    const record = await tx.transaction.create({
      data: {
        walletId: wallet.id,
        type: TransactionType.WITHDRAWAL,
        amount,
        status: 'PENDING',
      },
      select: { id: true },
    });

    const updated = await tx.wallet.findUniqueOrThrow({
      where: { id: wallet.id },
      select: { balance: true },
    });

    return { transactionId: record.id, balance: updated.balance.toString() };
  });
}

export async function approveWithdrawal(input: {
  transactionId: string;
  auditWithin: (
    tx: Prisma.TransactionClient,
    details: Record<string, unknown>
  ) => Promise<unknown>;
}): Promise<{ transactionId: string; status: 'COMPLETED' }> {
  return prisma.$transaction(async (tx) => {
    const settled = await tx.transaction.updateMany({
      where: {
        id: input.transactionId,
        type: TransactionType.WITHDRAWAL,
        status: 'PENDING',
      },
      data: { status: 'COMPLETED' },
    });
    if (settled.count !== 1) {
      throw new WithdrawalStateError('withdrawal is not pending');
    }

    const row = await tx.transaction.findUniqueOrThrow({
      where: { id: input.transactionId },
      select: { amount: true, wallet: { select: { userId: true } } },
    });

    await input.auditWithin(tx, {
      transactionId: input.transactionId,
      amount: row.amount.toFixed(8),
      targetUserId: row.wallet.userId,
      outcome: 'APPROVED',
    });

    return { transactionId: input.transactionId, status: 'COMPLETED' as const };
  });
}

export async function rejectWithdrawal(input: {
  transactionId: string;
  auditWithin: (
    tx: Prisma.TransactionClient,
    details: Record<string, unknown>
  ) => Promise<unknown>;
}): Promise<{ transactionId: string; status: 'FAILED'; refunded: string; balance: string }> {
  return prisma.$transaction(async (tx) => {
    const rejected = await tx.transaction.updateMany({
      where: {
        id: input.transactionId,
        type: TransactionType.WITHDRAWAL,
        status: 'PENDING',
      },
      data: { status: 'FAILED' },
    });
    if (rejected.count !== 1) {
      throw new WithdrawalStateError('withdrawal is not pending');
    }

    const row = await tx.transaction.findUniqueOrThrow({
      where: { id: input.transactionId },
      select: { amount: true, walletId: true, wallet: { select: { userId: true } } },
    });

    const wallet = await tx.wallet.update({
      where: { id: row.walletId },
      data: { balance: { increment: row.amount } },
      select: { balance: true },
    });

    await tx.transaction.create({
      data: {
        walletId: row.walletId,
        type: TransactionType.DEPOSIT,
        amount: row.amount,
        status: 'COMPLETED',
        txHash: `refund:${input.transactionId}`,
      },
    });

    await input.auditWithin(tx, {
      transactionId: input.transactionId,
      amount: row.amount.toFixed(8),
      targetUserId: row.wallet.userId,
      outcome: 'REJECTED_AND_REFUNDED',
      balanceAfter: wallet.balance.toString(),
    });

    return {
      transactionId: input.transactionId,
      status: 'FAILED' as const,
      refunded: row.amount.toFixed(8),
      balance: wallet.balance.toString(),
    };
  });
}
