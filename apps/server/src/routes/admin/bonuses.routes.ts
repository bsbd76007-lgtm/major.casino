import type { FastifyInstance, FastifyReply } from 'fastify';
import { Prisma } from '@prisma/client';

import { prisma } from '../../config/prisma';
import { requireAdmin, requireFreshAdmin } from '../../middleware/auth';
import { auditWithin } from '../../services/audit.service';
import { BONUS_FIELDS, CARD_LINKS, listBonuses, serializeBonus, type BonusKind } from '../../services/bonusPage.service';
import { AMOUNT, BadInput, active, image, newId, refuse, text, type Body } from './input';

// Percent, as typed by the admin. Stored as a fraction.
function rate(body: Body, max: number): Prisma.Decimal {
  const percent = String(body.percent ?? '');
  if (!AMOUNT.test(percent) || Number(percent) <= 0 || Number(percent) > max) {
    throw new BadInput(`The percentage must be above 0 and at most ${max}.`);
  }
  return new Prisma.Decimal(percent).div(100);
}

function cap(body: Body): Prisma.Decimal {
  const value = String(body.cap ?? '');
  if (!AMOUNT.test(value) || Number(value) < 1 || Number(value) > 100_000) {
    throw new BadInput('The most it can pay must be between $1 and $100,000.');
  }
  return new Prisma.Decimal(value);
}

function link(body: Body): string | null {
  if (body.link == null) return null;
  const value = CARD_LINKS.find((known) => known === body.link);
  if (!value) throw new BadInput('Unknown button.');
  return value;
}

function depositNumber(body: Body): number {
  const value = Number(body.deposit);
  if (!Number.isInteger(value) || value < 1 || value > 50) {
    throw new BadInput('The deposit number must be between 1 and 50.');
  }
  return value;
}

function fields(kind: BonusKind, body: Body) {
  // The built-in bonuses fall back to the site's own wording; a card has none.
  const required = kind === 'card';
  const shared = {
    nameEn: text(body, 'nameEn', 'English name', 80, required),
    nameRu: text(body, 'nameRu', 'Russian name', 80, required),
    textEn: text(body, 'textEn', 'English text', 500, required),
    textRu: text(body, 'textRu', 'Russian text', 500, required),
    active: active(body),
    ...(body.removeImage === true ? { image: null, imageAt: null } : image(body)),
  };
  if (kind === 'card') return { ...shared, link: link(body) };
  if (kind === 'friday') return { ...shared, rate: rate(body, 100), cap: cap(body) };
  return { ...shared, deposit: depositNumber(body), rate: rate(body, 1000), cap: cap(body) };
}

function refuseBonus(reply: FastifyReply, err: unknown) {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return reply.code(409).send({ error: 'taken', detail: 'There is already a bonus for that deposit number.' });
  }
  return refuse(reply, err);
}

const gone = (reply: FastifyReply) =>
  reply.code(404).send({ error: 'not_found', detail: 'That bonus no longer exists.' });

export function registerAdminBonusRoutes(app: FastifyInstance) {
  app.get('/api/admin/bonuses', { preHandler: requireAdmin }, async () => ({ bonuses: await listBonuses() }));

  app.post<{ Body: Body }>('/api/admin/bonuses', { preHandler: requireFreshAdmin }, async (req, reply) => {
    try {
      const body = req.body ?? {};
      if (body.kind !== 'deposit' && body.kind !== 'card') throw new BadInput('Unknown kind of bonus.');
      const kind = body.kind;
      const data = fields(kind, body);
      const row = await prisma.$transaction(async (tx) => {
        const created = await tx.bonus.create({
          data: { id: newId(data.nameEn, 'bonus'), kind, ...data },
          select: BONUS_FIELDS,
        });
        await auditWithin(tx, {
          adminId: req.identity!.userId,
          action: 'BONUS_CREATED',
          details: { bonus: serializeBonus(created) },
        });
        return created;
      });
      return reply.code(201).send(serializeBonus(row));
    } catch (err) {
      return refuseBonus(reply, err);
    }
  });

  app.patch<{ Params: { id: string }; Body: Body }>(
    '/api/admin/bonuses/:id',
    { preHandler: requireFreshAdmin },
    async (req, reply) => {
      const { id } = req.params;
      const before = await prisma.bonus.findUnique({ where: { id }, select: BONUS_FIELDS });
      if (!before) return gone(reply);
      try {
        const data = fields(before.kind as BonusKind, req.body ?? {});
        const row = await prisma.$transaction(async (tx) => {
          const updated = await tx.bonus.update({ where: { id }, data, select: BONUS_FIELDS });
          await auditWithin(tx, {
            adminId: req.identity!.userId,
            action: 'BONUS_UPDATED',
            details: { before: serializeBonus(before), after: serializeBonus(updated) },
          });
          return updated;
        });
        return serializeBonus(row);
      } catch (err) {
        return refuseBonus(reply, err);
      }
    }
  );

  // Players keep whatever a removed bonus already paid them, on the same terms.
  app.delete<{ Params: { id: string } }>(
    '/api/admin/bonuses/:id',
    { preHandler: requireFreshAdmin },
    async (req, reply) => {
      const { id } = req.params;
      const before = await prisma.bonus.findUnique({ where: { id }, select: BONUS_FIELDS });
      if (!before) return gone(reply);
      if (before.kind === 'friday') {
        return reply
          .code(400)
          .send({ error: 'bad_request', detail: 'The Friday bonus can be switched off, but not removed.' });
      }
      try {
        await prisma.$transaction(async (tx) => {
          await tx.bonus.delete({ where: { id } });
          await auditWithin(tx, {
            adminId: req.identity!.userId,
            action: 'BONUS_REMOVED',
            details: { bonus: serializeBonus(before) },
          });
        });
        return { removed: id };
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return gone(reply);
        return refuseBonus(reply, err);
      }
    }
  );
}
