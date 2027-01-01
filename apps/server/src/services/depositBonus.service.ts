import { Prisma, TransactionType } from '@prisma/client';

import { prisma } from '../config/prisma';
import type { BonusView } from './bonusPage.service';

const D = Prisma.Decimal;

export const BONUS_WAGER_MULTIPLIER = 20;

/** What the next deposit earns, from the bonuses an admin has switched on. */
export async function bonusFor(
  db: Pick<Prisma.TransactionClient, 'bonus'>,
  priorDeposits: number,
  amount: Prisma.Decimal
): Promise<Prisma.Decimal | null> {
  const step = await db.bonus.findUnique({
    where: { deposit: priorDeposits + 1 },
    select: { rate: true, cap: true, active: true },
  });
  if (!step?.active || !step.rate || !step.cap) return null;
  const bonus = Prisma.Decimal.min(amount.mul(step.rate), step.cap).toDecimalPlaces(
    8,
    Prisma.Decimal.ROUND_DOWN
  );
  return bonus.gt(0) ? bonus : null;
}

/** Every kind of bonus credited to bonus money and played through before it is cash. */
export const BONUS_TYPES = [TransactionType.DEPOSIT_BONUS, TransactionType.WEEKLY_BONUS];

type Db = Pick<Prisma.TransactionClient, 'transaction'>;

/**
 * The wagering that converts a wallet's bonus money: BONUS_WAGER_MULTIPLIER ×
 * the sum of every bonus still PENDING, counted from the oldest of them. All
 * pending bonuses convert together, so a small new bonus can never shrink the
 * requirement a large earlier one carries. Null when no bonus is pending.
 */
export async function bonusRequirement(
  db: Db,
  walletId: string
): Promise<{ required: Prisma.Decimal; wagered: Prisma.Decimal } | null> {
  const pending = await db.transaction.aggregate({
    _sum: { amount: true },
    _min: { createdAt: true },
    where: { walletId, type: { in: BONUS_TYPES }, status: 'PENDING' },
  });
  const since = pending._min.createdAt;
  if (!since) return null;
  const bets = await db.transaction.aggregate({
    _sum: { amount: true },
    // A refunded (CANCELED) bet was never really wagered.
    where: { walletId, type: TransactionType.BET, status: { not: 'CANCELED' }, createdAt: { gte: since } },
  });
  return {
    required: (pending._sum.amount ?? new D(0)).mul(BONUS_WAGER_MULTIPLIER),
    wagered: bets._sum.amount ?? new D(0),
  };
}

/** Wagering still needed before the player's bonus money converts to cash. */
export async function wageringRemaining(userId: string): Promise<Prisma.Decimal> {
  const wallet = await prisma.wallet.findUnique({
    where: { userId_currency: { userId, currency: 'USD' } },
    select: { id: true },
  });
  if (!wallet) return new D(0);
  const req = await bonusRequirement(prisma, wallet.id);
  if (!req) return new D(0);
  const remaining = req.required.minus(req.wagered);
  return remaining.gt(0) ? remaining.toDecimalPlaces(2, Prisma.Decimal.ROUND_UP) : new D(0);
}

/** The ledger key of the bonus a payment earned. */
export const depositBonusTxHash = (paymentId: string) => `deposit-bonus:${paymentId}`;

export interface BonusStatus {
  ladder: Array<BonusView & { deposit: number; claimed: boolean; next: boolean; amount: string | null }>;
  wagerMultiplier: number;
  wageringRemaining: string;
  /** Bonus money not yet converted to cash; playable, not withdrawable. */
  bonusBalance: string;
}

export async function getBonusStatus(userId: string, steps: BonusView[]): Promise<BonusStatus> {
  const [earned, remaining, payments, wallet] = await Promise.all([
    prisma.transaction.findMany({
      where: { type: TransactionType.DEPOSIT_BONUS, wallet: { userId } },
      select: { amount: true, txHash: true },
    }),
    wageringRemaining(userId),
    // updatedAt is when a deposit was credited: nothing touches the row after.
    prisma.payment.findMany({
      where: { userId, transactionId: { not: null } },
      orderBy: { updatedAt: 'asc' },
      select: { id: true },
    }),
    prisma.wallet.findUnique({
      where: { userId_currency: { userId, currency: 'USD' } },
      select: { bonusBalance: true },
    }),
  ]);
  const amounts = new Map(earned.map((row) => [row.txHash, row.amount.toFixed(2)]));

  return {
    ladder: steps.map((step) => {
      const deposit = step.deposit!;
      const payment = payments[deposit - 1];
      return {
        ...step,
        deposit,
        claimed: payments.length >= deposit,
        next: payments.length + 1 === deposit,
        amount: (payment && amounts.get(depositBonusTxHash(payment.id))) ?? null,
      };
    }),
    wagerMultiplier: BONUS_WAGER_MULTIPLIER,
    wageringRemaining: remaining.toFixed(2),
    bonusBalance: (wallet?.bonusBalance ?? new D(0)).toFixed(2),
  };
}
