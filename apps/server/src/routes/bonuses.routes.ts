import type { FastifyInstance } from 'fastify';

import { prisma } from '../config/prisma';
import { identityFromRequest } from '../middleware/auth';
import { listBonuses } from '../services/bonusPage.service';
import { getBonusStatus } from '../services/depositBonus.service';
import { MIN_WITHDRAWAL_USD } from '../services/payment.service';
import { getMissions } from '../services/missions.service';
import { pushBalanceToUser } from '../websocket/socket.server';
import { sendPicture } from './picture';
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
    const offers = await listBonuses({ active: true });
    const friday = offers.find((offer) => offer.kind === 'friday');
    const quote = friday ? await quoteFridayBonus(identity.userId) : null;
    return {
      ...(await getBonusStatus(identity.userId, offers.filter((offer) => offer.kind === 'deposit'))),
      minWithdrawal: MIN_WITHDRAWAL_USD,
      friday: friday && quote ? { ...friday, ...quote } : null,
      cards: offers.filter((offer) => offer.kind === 'card'),
    };
  });

  app.get<{ Params: { id: string } }>('/api/bonuses/:id/image', async (req, reply) => {
    const row = await prisma.bonus.findUnique({ where: { id: req.params.id }, select: { image: true } });
    if (!row?.image) return reply.code(404).send({ error: 'not_found' });
    return sendPicture(reply, row.image);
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
