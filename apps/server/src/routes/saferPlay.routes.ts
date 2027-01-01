import type { FastifyInstance } from 'fastify';

import { requireUser } from '../middleware/auth';
import { throttled } from '../services/rateLimit.service';
import {
  ShorterExclusionError,
  getSaferPlay,
  isExclusionLength,
  isLimitPeriod,
  selfExclude,
  setDepositLimit,
} from '../services/saferPlay.service';

const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/;

export function registerSaferPlayRoutes(app: FastifyInstance) {
  app.get('/api/account/safer-play', async (req, reply) => {
    const userId = requireUser(req, reply);
    if (!userId) return reply;
    return getSaferPlay(userId);
  });

  app.put<{ Body: { period?: unknown; amount?: unknown } }>(
    '/api/account/deposit-limit',
    async (req, reply) => {
      const userId = requireUser(req, reply);
      if (!userId) return reply;
      if (throttled(`user:${userId}`, 'deposit-limit')) {
        return reply.code(429).send({ error: 'too_many_requests' });
      }
      const { period, amount } = req.body ?? {};
      if (!isLimitPeriod(period)) return reply.code(400).send({ error: 'invalid_period' });
      if (amount !== null && !(typeof amount === 'string' && AMOUNT.test(amount) && Number(amount) >= 1)) {
        return reply.code(400).send({ error: 'invalid_amount' });
      }
      await setDepositLimit(userId, period, amount);
      req.log.info({ userId, period, amount }, 'deposit limit changed');
      return getSaferPlay(userId);
    }
  );

  // No password here on purpose: nothing should stand between a player and
  // stopping. The page asks them to confirm.
  app.post<{ Body: { length?: unknown } }>('/api/account/self-exclude', async (req, reply) => {
    const userId = requireUser(req, reply);
    if (!userId) return reply;
    const { length } = req.body ?? {};
    if (!isExclusionLength(length)) return reply.code(400).send({ error: 'invalid_length' });
    try {
      const until = await selfExclude(userId, length);
      req.log.warn({ userId, length, until }, 'player excluded themselves');
    } catch (err) {
      if (err instanceof ShorterExclusionError) {
        return reply.code(409).send({ error: 'cannot_shorten', message: err.message });
      }
      throw err;
    }
    return getSaferPlay(userId);
  });
}
