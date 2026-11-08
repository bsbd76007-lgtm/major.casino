import type { FastifyInstance } from 'fastify';

import { identityFromRequest } from '../middleware/auth';
import { getBonusStatus } from '../services/depositBonus.service';
import { MIN_WITHDRAWAL_USD } from '../services/payment.service';
import { getMissions } from '../services/missions.service';
import { weeklyBonusInfo } from '../services/weeklyBonus.service';

export function registerBonusRoutes(app: FastifyInstance) {
  app.get('/api/missions/me', async (req, reply) => {
    const identity = identityFromRequest(req);
    if (!identity) return reply.code(401).send({ error: 'unauthorized' });
    return getMissions(identity.userId);
  });

  app.get('/api/bonuses/me', async (req, reply) => {
    const identity = identityFromRequest(req);
    if (!identity) return reply.code(401).send({ error: 'unauthorized' });
    return {
      ...(await getBonusStatus(identity.userId)),
      minWithdrawal: MIN_WITHDRAWAL_USD,
      weekly: weeklyBonusInfo(),
    };
  });
}
