import type { FastifyInstance } from 'fastify';
import { GameType } from '@prisma/client';

import { prisma } from '../../config/prisma';
import { requireAdmin, requireFreshAdmin } from '../../middleware/auth';
import { auditWithin } from '../../services/audit.service';
import { invalidateRiskCache } from '../../services/riskConfig.service';
import { BadInput, refuse } from './input';

// Takes a game off the site and puts it back. Hiding refuses new bets (see
// assertWagerAllowed); a round already running can still be finished.
export function registerAdminGameRoutes(app: FastifyInstance) {
  app.get('/api/admin/games', { preHandler: requireAdmin }, async () => ({
    hidden: (await prisma.hiddenGame.findMany({ select: { gameType: true } })).map((row) => row.gameType),
  }));

  app.put<{ Params: { gameType: string }; Body: { visible?: unknown } }>(
    '/api/admin/games/:gameType',
    { preHandler: requireFreshAdmin },
    async (req, reply) => {
      try {
        const gameType = Object.values(GameType).find((known) => known === req.params.gameType);
        if (!gameType) throw new BadInput('Unknown game.');
        const visible = req.body?.visible;
        if (typeof visible !== 'boolean') throw new BadInput('visible must be true or false.');

        await prisma.$transaction(async (tx) => {
          const { count } = visible
            ? await tx.hiddenGame.deleteMany({ where: { gameType } })
            : await tx.hiddenGame.createMany({ data: [{ gameType }], skipDuplicates: true });
          if (count === 0) return;
          await auditWithin(tx, {
            adminId: req.identity!.userId,
            action: visible ? 'GAME_RESTORED' : 'GAME_HIDDEN',
            details: { gameType },
          });
        });
        invalidateRiskCache();
        return { gameType, visible };
      } catch (err) {
        return refuse(reply, err);
      }
    }
  );
}
