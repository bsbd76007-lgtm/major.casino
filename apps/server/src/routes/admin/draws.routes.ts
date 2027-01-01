import type { FastifyInstance } from 'fastify';

import { requireAdmin, requireFreshAdmin } from '../../middleware/auth';
import { isUnknownAdminError } from '../../services/audit.service';
import { NotEnoughEntrantsError, holdDraw, listPastDraws } from '../../services/giveaway.service';

interface DrawBody {
  title?: unknown;
  startsAt?: unknown;
  endsAt?: unknown;
  prizes?: unknown;
  kind?: unknown;
}

const MAX_PRIZES = 100;

export function registerAdminDrawRoutes(app: FastifyInstance) {
  app.get('/api/admin/draws', { preHandler: requireAdmin }, async () => ({ draws: await listPastDraws() }));

  app.post<{ Body: DrawBody }>(
    '/api/admin/draws',
    { preHandler: requireFreshAdmin },
    async (req, reply) => {
      const { title, startsAt, endsAt, prizes, kind = 'wager' } = req.body ?? {};
      const from = new Date(String(startsAt));
      const to = new Date(String(endsAt));
      if (
        (kind !== 'wager' && kind !== 'mega') ||
        typeof title !== 'string' ||
        !title.trim() ||
        title.length > 120 ||
        !Number.isFinite(from.getTime()) ||
        !Number.isFinite(to.getTime()) ||
        to <= from ||
        to > new Date() ||
        !Array.isArray(prizes) ||
        prizes.length === 0 ||
        prizes.length > MAX_PRIZES ||
        !prizes.every((p) => typeof p === 'string' && p.trim() && p.length <= 120)
      ) {
        return reply.code(400).send({
          error: 'bad_request',
          detail: 'Needs a ticket type, a title, a period that has already ended, and 1–100 prizes.',
        });
      }
      if (kind === 'mega' && prizes.length !== 1) {
        return reply.code(400).send({ error: 'bad_request', detail: 'The Mega draw has exactly one prize.' });
      }
      try {
        const draw = await holdDraw({
          adminId: req.identity!.userId,
          title: title.trim(),
          startsAt: from,
          endsAt: to,
          kind,
          prizes: (prizes as string[]).map((p) => p.trim()),
        });
        return reply.code(201).send({ id: draw.id });
      } catch (err) {
        if (err instanceof NotEnoughEntrantsError) {
          return reply.code(409).send({
            error: 'not_enough_entrants',
            detail: 'Fewer players earned a ticket in this period than there are prizes.',
          });
        }
        if (isUnknownAdminError(err)) {
          return reply.code(409).send({ error: 'unknown_admin', detail: 'Nothing was changed.' });
        }
        throw err;
      }
    }
  );
}
