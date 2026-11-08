import type { FastifyInstance } from 'fastify';

import { identityFromRequest } from '../middleware/auth';
import { getGiveawayStatus, listPastDraws } from '../services/giveaway.service';

export function registerGiveawayRoutes(app: FastifyInstance) {
  app.get('/api/giveaway/me', async (req, reply) => {
    const identity = identityFromRequest(req);
    if (!identity) return reply.code(401).send({ error: 'unauthorized' });
    return getGiveawayStatus(identity.userId);
  });

  app.get('/api/giveaway/winners', async () => ({ draws: await listPastDraws() }));
}
