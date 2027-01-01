import { createHash } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

export function publicHandle(userId: string): string {
  const digest = createHash('sha256').update(`frigat:handle:${userId}`).digest('hex');
  return `Player_${digest.slice(0, 6)}`;
}

// Admin accounts play for testing, so their rounds stay off every public list:
// the feed, the big wins and the tournament boards.
export const PUBLIC_PLAYER = { role: 'USER' } satisfies Prisma.UserWhereInput;

export function registerBetRoutes(app: FastifyInstance) {
  // The biggest real payouts of the last week, straight from settled rounds.
  app.get('/api/bets/big-wins', async () => {
    const rows = await prisma.gameSession.findMany({
      where: { createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }, multiplier: { gt: 1 }, user: PUBLIC_PLAYER },
      orderBy: { payout: 'desc' },
      take: 10,
      select: { id: true, userId: true, gameType: true, betAmount: true, payout: true, multiplier: true, createdAt: true },
    });
    return {
      wins: rows.map((row) => ({
        id: row.id,
        username: publicHandle(row.userId),
        gameType: row.gameType,
        betAmount: row.betAmount.toString(),
        payout: row.payout.toString(),
        multiplier: row.multiplier,
        timestamp: row.createdAt.getTime(),
      })),
    };
  });

  app.get('/api/bets/recent', async (req: FastifyRequest) => {
    const raw = Number((req.query as { limit?: string } | undefined)?.limit);
    const limit = Number.isFinite(raw)
      ? Math.min(Math.max(Math.trunc(raw), 1), MAX_LIMIT)
      : DEFAULT_LIMIT;

    const rows = await prisma.gameSession.findMany({
      where: { user: PUBLIC_PLAYER },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        userId: true,
        gameType: true,
        betAmount: true,
        payout: true,
        multiplier: true,
        createdAt: true,
      },
    });

    return {
      bets: rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        username: publicHandle(row.userId),
        gameType: row.gameType,
        betAmount: row.betAmount.toString(),
        payout: row.payout.toString(),
        multiplier: row.multiplier,
        timestamp: row.createdAt.getTime(),
      })),
    };
  });
}
