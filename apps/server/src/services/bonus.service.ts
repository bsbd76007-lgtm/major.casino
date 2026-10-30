import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { awardBonus } from './ledger.service';

const D = Prisma.Decimal;

export const VIP_TIERS = [
  { name: 'Unranked', threshold: '0', rakeback: 0 },
  { name: 'Iron', threshold: '750', rakeback: 0.005 },
  { name: 'Bronze', threshold: '3750', rakeback: 0.01 },
  { name: 'Silver', threshold: '11250', rakeback: 0.02 },
  { name: 'Gold', threshold: '26250', rakeback: 0.03 },
  { name: 'Platinum', threshold: '48750', rakeback: 0.04 },
  { name: 'Diamond', threshold: '75000', rakeback: 0.05 },
  { name: 'Elite', threshold: '150000', rakeback: 0.06 },
  { name: 'Legend', threshold: '375000', rakeback: 0.07 },
] as const;

export const RAKEBACK_MIN_CLAIM = '1';

export type TierName = (typeof VIP_TIERS)[number]['name'];

export class NothingToClaimError extends Error {
  constructor() {
    super('No rakeback available to claim');
    this.name = 'NothingToClaimError';
  }
}

export function tierFor(wagered: Prisma.Decimal): (typeof VIP_TIERS)[number] {
  for (let i = VIP_TIERS.length - 1; i >= 0; i -= 1) {
    if (wagered.greaterThanOrEqualTo(new D(VIP_TIERS[i].threshold))) {
      return VIP_TIERS[i];
    }
  }
  return VIP_TIERS[0];
}

export function nextTierFor(
  wagered: Prisma.Decimal
): (typeof VIP_TIERS)[number] | null {
  for (const tier of VIP_TIERS) {
    if (wagered.lessThan(new D(tier.threshold))) return tier;
  }
  return null;
}

export interface VipStatus {
  tier: TierName;
  rakebackRate: number;
  totalWagered: string;
  nextTier: { name: TierName; threshold: string; remaining: string } | null;
  progress: number;
  claimable: string;
  balance: string;
  currency: string;
}

export async function getVipStatus(input: {
  userId: string;
  currency?: string;
}): Promise<VipStatus> {
  const currency = input.currency ?? 'USD';

  const [sessions, wallet, claimed, bonusBets, bonusWins] = await Promise.all([
    prisma.gameSession.aggregate({
      _sum: { betAmount: true, payout: true },
      where: { userId: input.userId },
    }),
    prisma.wallet.findUnique({
      where: { userId_currency: { userId: input.userId, currency } },
      select: { balance: true },
    }),
    prisma.rakebackClaim.aggregate({
      _sum: { amount: true },
      where: { userId: input.userId },
    }),
    prisma.transaction.aggregate({
      _sum: { bonusAmount: true },
      where: { type: 'BET', wallet: { userId: input.userId } },
    }),
    prisma.transaction.aggregate({
      _sum: { bonusAmount: true },
      where: { type: 'WIN', wallet: { userId: input.userId } },
    }),
  ]);

  const wagered = sessions._sum.betAmount ?? new D(0);
  const returned = sessions._sum.payout ?? new D(0);
  const alreadyClaimed = claimed._sum.amount ?? new D(0);

  const tier = tierFor(wagered);
  const next = nextTierFor(wagered);

  // Rakeback is a share of cash losses: bonus money staked and lost is taken
  // out, or losing a bonus would pay rakeback in cash.
  const bonusLost = (bonusBets._sum.bonusAmount ?? new D(0)).minus(
    bonusWins._sum.bonusAmount ?? new D(0)
  );
  const edge = wagered.minus(returned).minus(Prisma.Decimal.max(bonusLost, new D(0)));
  const entitlement = edge.lessThanOrEqualTo(0)
    ? new D(0)
    : edge.mul(tier.rakeback);
  const claimable = Prisma.Decimal.max(
    new D(0),
    entitlement.minus(alreadyClaimed)
  ).toDecimalPlaces(8, Prisma.Decimal.ROUND_DOWN);

  let progress = 1;
  if (next) {
    const floor = new D(tier.threshold);
    const ceiling = new D(next.threshold);
    const span = ceiling.minus(floor);
    progress = span.lessThanOrEqualTo(0)
      ? 1
      : Math.min(
          1,
          Math.max(0, wagered.minus(floor).div(span).toNumber())
        );
  }

  return {
    tier: tier.name,
    rakebackRate: tier.rakeback,
    totalWagered: wagered.toFixed(8),
    nextTier: next
      ? {
          name: next.name,
          threshold: next.threshold,
          remaining: new D(next.threshold).minus(wagered).toFixed(8),
        }
      : null,
    progress,
    claimable: claimable.toFixed(8),
    balance: wallet?.balance.toString() ?? '0',
    currency,
  };
}

export async function claimRakeback(input: {
  userId: string;
  currency?: string;
}): Promise<{ claimed: string; balance: string; currency: string }> {
  const currency = input.currency ?? 'USD';

  const claim = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${input.userId} FOR UPDATE`;

    const status = await getVipStatus({ userId: input.userId, currency });
    const amount = new D(status.claimable);
    if (amount.lessThan(RAKEBACK_MIN_CLAIM)) throw new NothingToClaimError();

    const row = await tx.rakebackClaim.create({
      data: { userId: input.userId, amount, currency },
      select: { id: true },
    });
    return { id: row.id, amount };
  });

  const bonus = await awardBonus({
    userId: input.userId,
    amount: claim.amount.toFixed(8),
    currency,
    txHash: `rakeback:${claim.id}`,
  });

  return {
    claimed: claim.amount.toFixed(8),
    balance: bonus.balance,
    currency,
  };
}
