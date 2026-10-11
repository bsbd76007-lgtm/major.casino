import type { FastifyInstance } from 'fastify';

import { handleTelegramUpdate, type TelegramUpdate } from '../services/telegram.bot';
import { verifyWebhookSecret } from '../services/telegram.service';

export function registerTelegramRoutes(app: FastifyInstance) {
  app.post<{ Body: TelegramUpdate }>('/api/telegram/webhook', async (req, reply) => {
    if (!verifyWebhookSecret(req.headers['x-telegram-bot-api-secret-token'])) {
      return reply.code(404).send({ error: 'not_found' });
    }
    await handleTelegramUpdate(req.body, req.log).catch((err: unknown) =>
      req.log.error({ err }, 'telegram webhook update failed')
    );
    return reply.send({ ok: true });
  });
}
