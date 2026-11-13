import type { FastifyInstance } from 'fastify';

import { identityFromRequest } from '../middleware/auth';
import { getBonusStatus } from '../services/depositBonus.service';
import { MIN_WITHDRAWAL_USD } from '../services/payment.service';
import { getMissions } from '../services/missions.service';
import { pushBalanceToUser } from '../websocket/socket.server';
import { FridayBonusError, claimFridayBonus, quoteFridayBonus } from '../services/fridayBonus.service';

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
      friday: await quoteFridayBonus(identity.userId),
    };
  });

  app.post('/api/bonuses/friday/claim', async (req, reply) => {
    const identity = identityFromRequest(req);
    if (!identity) return reply.code(401).send({ error: 'unauthorized' });
    try {
      const result = await claimFridayBonus(identity.userId);
      void pushBalanceToUser(identity.userId);
      req.log.info({ userId: identity.userId, amount: result.amount }, 'friday bonus claimed');
      return result;
    } catch (err) {
      if (err instanceof FridayBonusError) {
        const status = err.code === 'already_claimed' ? 409 : err.code === 'paused' ? 503 : 400;
        return reply.code(status).send({ error: err.code });
      }
      throw err;
    }
  });
}
