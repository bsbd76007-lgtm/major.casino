import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';

import { prisma } from '../../config/prisma';
import { requireAdmin, requireFreshAdmin } from '../../middleware/auth';
import { auditWithin, isUnknownAdminError } from '../../services/audit.service';
import { normalizePromoCode, PROMO_REVSHARE_CAP, promoRanks } from '../../services/promoCode.service';

interface PromoBody {
  code?: unknown;
  rankBonuses?: unknown;
  maxRedemptions?: unknown;
  expiresAt?: unknown;
  note?: unknown;
}

const CODE = /^[A-Z0-9_-]{3,32}$/;
const PERCENT = /^\d{1,2}(\.\d{1,2})?$/;

// Only known ranks and sane percentages get stored; anything else is refused.
function parseRankBonuses(raw: unknown): Record<string, string> | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const ranks = promoRanks() as string[];
  const entries = Object.entries(raw);
  if (entries.length === 0) return null;
  for (const [rank, value] of entries) {
    if (!ranks.includes(rank) || typeof value !== 'string' || !PERCENT.test(value)) return null;
    const pct = new Prisma.Decimal(value);
    if (pct.lessThanOrEqualTo(0) || pct.greaterThan(PROMO_REVSHARE_CAP)) return null;
  }
  return Object.fromEntries(entries) as Record<string, string>;
}

export function registerAdminPromoCodeRoutes(app: FastifyInstance) {
  app.get('/api/admin/promocodes', { preHandler: requireAdmin }, async () => {
    const codes = await prisma.promoCode.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
    return {
      ranks: promoRanks(),
      cap: PROMO_REVSHARE_CAP.toFixed(2),
      codes: codes.map((c) => ({
        id: c.id,
        code: c.code,
        rankBonuses: c.rankBonuses,
        maxRedemptions: c.maxRedemptions,
        redemptionCount: c.redemptionCount,
        expiresAt: c.expiresAt?.toISOString() ?? null,
        active: c.active,
        note: c.note,
      })),
    };
  });

  app.post<{ Body: PromoBody }>(
    '/api/admin/promocodes',
    { preHandler: requireFreshAdmin },
    async (req, reply) => {
      const { code, rankBonuses, maxRedemptions, expiresAt, note } = req.body ?? {};
      const normalized = typeof code === 'string' ? normalizePromoCode(code) : '';
      const bonuses = parseRankBonuses(rankBonuses);
      const expiry = expiresAt == null ? null : new Date(String(expiresAt));
      const limit = maxRedemptions == null ? null : Number(maxRedemptions);

      if (
        !CODE.test(normalized) ||
        !bonuses ||
        (expiry !== null && (!Number.isFinite(expiry.getTime()) || expiry <= new Date())) ||
        (limit !== null && (!Number.isInteger(limit) || limit <= 0)) ||
        (note != null && (typeof note !== 'string' || note.length > 200))
      ) {
        return reply.code(400).send({
          error: 'bad_request',
          detail: `Needs a 3–32 character code (letters, digits, - or _), at least one rank bonus up to ${PROMO_REVSHARE_CAP.toFixed(0)}%, and a future expiry if set.`,
        });
      }

      try {
        return await prisma.$transaction(async (tx) => {
          const created = await tx.promoCode.create({
            // `amount` predates rank bonuses: these codes never pay cash.
            data: {
              code: normalized,
              amount: new Prisma.Decimal(0),
              rankBonuses: bonuses,
              maxRedemptions: limit,
              expiresAt: expiry,
              note: typeof note === 'string' ? note.trim() || null : null,
            },
            select: { id: true, code: true },
          });
          await auditWithin(tx, {
            adminId: req.identity!.userId,
            action: 'PROMO_CODE_CREATED',
            details: { code: normalized, rankBonuses: bonuses, maxRedemptions: limit, expiresAt: expiry?.toISOString() ?? null },
          });
          return created;
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          return reply.code(409).send({ error: 'code_taken', detail: 'That code already exists.' });
        }
        if (isUnknownAdminError(err)) {
          return reply.code(409).send({ error: 'unknown_admin', detail: 'Acting admin id does not exist; nothing was changed.' });
        }
        throw err;
      }
    }
  );

  app.patch<{ Params: { id: string }; Body: { active?: unknown } }>(
    '/api/admin/promocodes/:id',
    { preHandler: requireFreshAdmin },
    async (req, reply) => {
      const { active } = req.body ?? {};
      if (typeof active !== 'boolean') return reply.code(400).send({ error: 'bad_request', detail: 'active must be true or false.' });

      const existing = await prisma.promoCode.findUnique({ where: { id: req.params.id }, select: { code: true } });
      if (!existing) return reply.code(404).send({ error: 'not_found' });

      try {
        return await prisma.$transaction(async (tx) => {
          const updated = await tx.promoCode.update({
            where: { id: req.params.id },
            data: { active },
            select: { id: true, active: true },
          });
          await auditWithin(tx, {
            adminId: req.identity!.userId,
            action: 'PROMO_CODE_TOGGLED',
            details: { code: existing.code, active },
          });
          return updated;
        });
      } catch (err) {
        if (isUnknownAdminError(err)) {
          return reply.code(409).send({ error: 'unknown_admin', detail: 'Acting admin id does not exist; nothing was changed.' });
        }
        throw err;
      }
    }
  );
}
