import { Prisma, TransactionType } from '@prisma/client';

import { prisma } from '../config/prisma';

const D = Prisma.Decimal;

export const DEPOSIT_BONUSES = [
  { deposit: 1, rate: 1.5 },
  { deposit: 2, rate: 0.05 },
  { deposit: 3, rate: 0.03 },
] as const;

export const BONUS_CAP = '100';
export const BONUS_WAGER_MULTIPLIER = 20;

export function bonusFor(priorDeposits: number, amount: Prisma.Decimal): Prisma.Decimal | null {
  const step = DEPOSIT_BONUSES.find((b) => b.deposit === priorDeposits + 1);
  if (!step) return null;
  const bonus = Prisma.Decimal.min(amount.mul(step.rate), new D(BONUS_CAP)).toDecimalPlaces(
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

export interface BonusStatus {
  ladder: Array<{ deposit: number; rate: number; claimed: boolean; amount: string | null }>;
  cap: string;
  wagerMultiplier: number;
  nextRate: number | null;
  wageringRemaining: string;
  /** Bonus money not yet converted to cash; playable, not withdrawable. */
  bonusBalance: string;
}

export async function getBonusStatus(userId: string): Promise<BonusStatus> {
  const [bonuses, remaining] = await Promise.all([
    prisma.transaction.findMany({
      where: { type: TransactionType.DEPOSIT_BONUS, wallet: { userId } },
      orderBy: { createdAt: 'asc' },
      select: { amount: true },
    }),
    wageringRemaining(userId),
  ]);
  const [deposits, wallet] = await Promise.all([
    prisma.payment.count({ where: { userId, transactionId: { not: null } } }),
    prisma.wallet.findUnique({
      where: { userId_currency: { userId, currency: 'USD' } },
      select: { bonusBalance: true },
    }),
  ]);

  return {
    ladder: DEPOSIT_BONUSES.map((step, i) => ({
      deposit: step.deposit,
      rate: step.rate,
      claimed: deposits >= step.deposit,
      amount: bonuses[i]?.amount.toFixed(2) ?? null,
    })),
    cap: BONUS_CAP,
    wagerMultiplier: BONUS_WAGER_MULTIPLIER,
    nextRate: DEPOSIT_BONUSES.find((b) => b.deposit === deposits + 1)?.rate ?? null,
    wageringRemaining: remaining.toFixed(2),
    bonusBalance: (wallet?.bonusBalance ?? new D(0)).toFixed(2),
  };
}
