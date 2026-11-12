import { Prisma } from '@prisma/client';

import { prisma } from '../config/prisma';
import { tierFor, VIP_TIERS } from './bonus.service';

const D = Prisma.Decimal;

// Commission is a share of the house edge, so codes stack only up to this
// ceiling. An admin can still set any rate by hand on a single account.
export const PROMO_REVSHARE_CAP = new D(70);

export type PromoErrorCode =
  | 'invalid_code'
  | 'expired'
  | 'exhausted'
  | 'already_used'
  | 'rank_not_eligible'
  | 'at_cap';

export class PromoError extends Error {
  constructor(readonly code: PromoErrorCode) {
    super(code);
    this.name = 'PromoError';
  }
}

export const normalizePromoCode = (code: string) => code.trim().toUpperCase();

export const promoRanks = () => VIP_TIERS.map((tier) => tier.name);

export async function redeemPromoCode(input: { userId: string; code: string }) {
  const wagered = await prisma.gameSession.aggregate({
    _sum: { betAmount: true },
    where: { userId: input.userId },
  });
  const tier = tierFor(wagered._sum.betAmount ?? new D(0));

  try {
    return await prisma.$transaction(async (tx) => {
      // Held for the whole redemption, so two codes entered at once can't both
      // read the same rate and stack past the cap.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${input.userId} FOR UPDATE`;

      const promo = await tx.promoCode.findUnique({ where: { code: normalizePromoCode(input.code) } });
      if (!promo || !promo.active) throw new PromoError('invalid_code');
      if (promo.expiresAt && promo.expiresAt <= new Date()) throw new PromoError('expired');

      const used = await tx.promoRedemption.findUnique({
        where: { promoCodeId_userId: { promoCodeId: promo.id, userId: input.userId } },
        select: { id: true },
      });
      if (used) throw new PromoError('already_used');

      const bonus = (promo.rankBonuses as Record<string, string>)[tier.name];
      if (!bonus || new D(bonus).lessThanOrEqualTo(0)) throw new PromoError('rank_not_eligible');

      const user = await tx.user.findUniqueOrThrow({
        where: { id: input.userId },
        select: { revSharePercentage: true },
      });
      const room = PROMO_REVSHARE_CAP.minus(user.revSharePercentage);
      if (room.lessThanOrEqualTo(0)) throw new PromoError('at_cap');
      const granted = Prisma.Decimal.min(new D(bonus), room);

      const counted = await tx.promoCode.updateMany({
        where: {
          id: promo.id,
          ...(promo.maxRedemptions === null ? {} : { redemptionCount: { lt: promo.maxRedemptions } }),
        },
        data: { redemptionCount: { increment: 1 } },
      });
      if (counted.count === 0) throw new PromoError('exhausted');

      const updated = await tx.user.update({
        where: { id: input.userId },
        data: { revSharePercentage: { increment: granted } },
        select: { revSharePercentage: true },
      });
      await tx.promoRedemption.create({
        data: { promoCodeId: promo.id, userId: input.userId, amount: granted },
      });

      return {
        tier: tier.name,
        granted: granted.toFixed(2),
        revSharePercentage: updated.revSharePercentage.toFixed(2),
      };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new PromoError('already_used');
    }
    throw err;
  }
}
