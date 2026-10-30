import { Prisma, TransactionType } from '@prisma/client';

import { prisma } from '../config/prisma';
import { tierFor } from './bonus.service';

const D = Prisma.Decimal;

/** Coverage below this is a cash-gap warning; below 1 is a cash gap. */
export const COVERAGE_WATCH = 1.5;
export const COVERAGE_DANGER = 1.2;
/** A single win should never be able to take more than this share of reserve. */
export const MAX_WIN_RESERVE_SHARE = 0.05;

export type CoverageStatus = 'ok' | 'watch' | 'danger' | 'unset';

export interface LiquidityReport {
  /** Money the operator owes now, by source. */
  owed: {
    playerCash: string;
    pendingWithdrawals: string;
    affiliateBalances: string;
    unclaimedRakeback: string;
    total: string;
  };
  /** Bonus money: not owed yet, but becomes cash once wagering is met. */
  bonusMoney: string;
  reserve: string;
  reserveUpdatedAt: string | null;
  /** reserve / owed; null when nothing is owed. */
  coverage: number | null;
  status: CoverageStatus;
  /** Largest single win the reserve can absorb under MAX_WIN_RESERVE_SHARE. */
  safeMaxWin: string;
  /** Games whose max-win cap is unset (0) or above safeMaxWin. */
  maxWinRisks: Array<{ gameType: string; maxWin: string; reason: 'uncapped' | 'above_safe' }>;
  generatedAt: string;
}

async function unclaimedRakeback(): Promise<Prisma.Decimal> {
  const [sessions, claims] = await Promise.all([
    prisma.gameSession.groupBy({ by: ['userId'], _sum: { betAmount: true, payout: true } }),
    prisma.rakebackClaim.groupBy({ by: ['userId'], _sum: { amount: true } }),
  ]);
  const claimed = new Map(claims.map((c) => [c.userId, c._sum.amount ?? new D(0)]));
  let total = new D(0);
  for (const s of sessions) {
    const wagered = s._sum.betAmount ?? new D(0);
    const netLoss = wagered.minus(s._sum.payout ?? new D(0));
    if (netLoss.lte(0)) continue;
    const owed = netLoss.mul(tierFor(wagered).rakeback).minus(claimed.get(s.userId) ?? new D(0));
    if (owed.gt(0)) total = total.plus(owed);
  }
  return total;
}

export function coverageStatus(coverage: number | null, reserve: Prisma.Decimal): CoverageStatus {
  if (reserve.lte(0)) return 'unset';
  if (coverage === null || coverage >= COVERAGE_WATCH) return 'ok';
  return coverage >= COVERAGE_DANGER ? 'watch' : 'danger';
}

export async function getLiquidityReport(): Promise<LiquidityReport> {
  const [wallets, pending, config, limits, rakeback] = await Promise.all([
    prisma.wallet.aggregate({
      _sum: { balance: true, bonusBalance: true, affiliateBalance: true },
    }),
    prisma.transaction.aggregate({
      _sum: { amount: true },
      where: { type: TransactionType.WITHDRAWAL, status: 'PENDING' },
    }),
    prisma.platformConfig.findUnique({ where: { id: 'singleton' } }),
    prisma.gameLimit.findMany({ select: { gameType: true, maxWin: true } }),
    unclaimedRakeback(),
  ]);

  const playerCash = wallets._sum.balance ?? new D(0);
  const affiliate = wallets._sum.affiliateBalance ?? new D(0);
  const pendingOut = pending._sum.amount ?? new D(0);
  const total = playerCash.plus(affiliate).plus(pendingOut).plus(rakeback);
  const reserve = config?.cashReserve ?? new D(0);

  const coverage = total.gt(0) ? reserve.dividedBy(total).toDecimalPlaces(4).toNumber() : null;
  const safeMaxWin = reserve.mul(MAX_WIN_RESERVE_SHARE).toDecimalPlaces(2, D.ROUND_DOWN);

  const maxWinRisks: LiquidityReport['maxWinRisks'] = [];
  for (const limit of limits) {
    if (limit.maxWin.lte(0)) {
      maxWinRisks.push({ gameType: limit.gameType, maxWin: '0', reason: 'uncapped' });
    } else if (reserve.gt(0) && limit.maxWin.gt(safeMaxWin)) {
      maxWinRisks.push({
        gameType: limit.gameType,
        maxWin: limit.maxWin.toFixed(2),
        reason: 'above_safe',
      });
    }
  }

  return {
    owed: {
      playerCash: playerCash.toFixed(2),
      pendingWithdrawals: pendingOut.toFixed(2),
      affiliateBalances: affiliate.toFixed(2),
      unclaimedRakeback: rakeback.toFixed(2),
      total: total.toFixed(2),
    },
    bonusMoney: (wallets._sum.bonusBalance ?? new D(0)).toFixed(2),
    reserve: reserve.toFixed(2),
    reserveUpdatedAt: config?.cashReserveAt?.toISOString() ?? null,
    coverage,
    status: coverageStatus(coverage, reserve),
    safeMaxWin: safeMaxWin.toFixed(2),
    maxWinRisks,
    generatedAt: new Date().toISOString(),
  };
}

export async function setCashReserve(input: {
  amount: Prisma.Decimal;
  adminId: string;
  audit: (tx: Prisma.TransactionClient, details: Record<string, unknown>) => Promise<unknown>;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const before = await tx.platformConfig.findUnique({ where: { id: 'singleton' } });
    await tx.platformConfig.upsert({
      where: { id: 'singleton' },
      create: { id: 'singleton', cashReserve: input.amount, cashReserveAt: new Date(), updatedBy: input.adminId },
      update: { cashReserve: input.amount, cashReserveAt: new Date(), updatedBy: input.adminId },
    });
    await input.audit(tx, {
      from: before?.cashReserve.toFixed(2) ?? '0.00',
      to: input.amount.toFixed(2),
    });
  });
}
