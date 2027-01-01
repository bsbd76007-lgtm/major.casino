import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';

import { prisma } from '../../config/prisma';
import { requireAdmin, requireFreshAdmin } from '../../middleware/auth';
import { auditWithin } from '../../services/audit.service';
import { TOURNAMENT_FIELDS, listTournaments, serializeTournament } from '../../services/tournament.service';
import { AMOUNT, BadInput, active, image, newId, refuse, text, type Body } from './input';

function fixedDates(body: Body): { startsAt: Date; endsAt: Date } {
  const startsAt = new Date(typeof body.startsAt === 'string' ? body.startsAt : NaN);
  const endsAt = new Date(typeof body.endsAt === 'string' ? body.endsAt : NaN);
  if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime())) {
    throw new BadInput('Set both a start and an end date.');
  }
  if (endsAt <= startsAt) throw new BadInput('The end must be after the start.');
  return { startsAt, endsAt };
}

function leaderboard(body: Body) {
  const winners = Number(body.winners);
  if (!Number.isInteger(winners) || winners < 1 || winners > 100) {
    throw new BadInput('The number of winners must be between 1 and 100.');
  }
  const minWager = String(body.minWager ?? '');
  if (!AMOUNT.test(minWager) || Number(minWager) < 1) throw new BadInput('The minimum wager must be at least $1.');
  const repeats = body.period === 'month' || body.period === 'quarter';
  if (!repeats && body.period != null) throw new BadInput('Unknown schedule.');
  return {
    nameEn: text(body, 'nameEn', 'English name', 80),
    nameRu: text(body, 'nameRu', 'Russian name', 80),
    prizeEn: text(body, 'prizeEn', 'English prize', 80),
    prizeRu: text(body, 'prizeRu', 'Russian prize', 80),
    ledeEn: text(body, 'ledeEn', 'English description', 300, false),
    ledeRu: text(body, 'ledeRu', 'Russian description', 300, false),
    winners,
    minWager: new Prisma.Decimal(minWager),
    active: active(body),
    ...(repeats
      ? { period: body.period as string, startsAt: null, endsAt: null }
      : { period: null, ...fixedDates(body) }),
    ...image(body),
  };
}

export function registerAdminTournamentRoutes(app: FastifyInstance) {
  app.get('/api/admin/tournaments', { preHandler: requireAdmin }, async () => ({
    tournaments: (await listTournaments()).map(serializeTournament),
  }));

  app.post<{ Body: Body }>(
    '/api/admin/tournaments',
    { preHandler: requireFreshAdmin },
    async (req, reply) => {
      try {
        const data = leaderboard(req.body ?? {});
        const row = await prisma.$transaction(async (tx) => {
          const created = await tx.tournament.create({
            data: { id: newId(data.nameEn, 'tournament'), ...data },
            select: TOURNAMENT_FIELDS,
          });
          await auditWithin(tx, {
            adminId: req.identity!.userId,
            action: 'TOURNAMENT_CREATED',
            details: { tournament: serializeTournament(created) },
          });
          return created;
        });
        return reply.code(201).send(serializeTournament(row));
      } catch (err) {
        return refuse(reply, err);
      }
    }
  );

  app.patch<{ Params: { id: string }; Body: Body }>(
    '/api/admin/tournaments/:id',
    { preHandler: requireFreshAdmin },
    async (req, reply) => {
      const { id } = req.params;
      const before = await prisma.tournament.findUnique({ where: { id }, select: TOURNAMENT_FIELDS });
      if (!before) return reply.code(404).send({ error: 'not_found', detail: 'That tournament no longer exists.' });
      try {
        const body = req.body ?? {};
        // The built-in draws have their own rules and copy; only their schedule and picture are editable.
        const data = before.kind === 'draw' ? { ...fixedDates(body), active: active(body), ...image(body) } : leaderboard(body);
        const row = await prisma.$transaction(async (tx) => {
          const updated = await tx.tournament.update({ where: { id }, data, select: TOURNAMENT_FIELDS });
          await auditWithin(tx, {
            adminId: req.identity!.userId,
            action: 'TOURNAMENT_UPDATED',
            details: { before: serializeTournament(before), after: serializeTournament(updated) },
          });
          return updated;
        });
        return serializeTournament(row);
      } catch (err) {
        return refuse(reply, err);
      }
    }
  );
}
