import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';

import { requireAdmin, requireFreshAdmin } from '../../middleware/auth';
import { auditWithin, isUnknownAdminError } from '../../services/audit.service';
import { getLiquidityReport, setCashReserve } from '../../services/liquidity.service';

const DECIMAL = /^\d{1,10}(\.\d{1,2})?$/;

export function registerAdminLiquidityRoutes(app: FastifyInstance) {
  app.get('/api/admin/liquidity', { preHandler: requireAdmin }, async () => getLiquidityReport());

  app.put<{ Body: { reserve?: string } }>(
    '/api/admin/liquidity/reserve',
    { preHandler: requireFreshAdmin },
    async (req, reply) => {
      const reserve = req.body?.reserve;
      if (typeof reserve !== 'string' || !DECIMAL.test(reserve)) {
        return reply.code(400).send({ error: 'reserve must be a decimal string, e.g. "25000.00"' });
      }
      const adminId = req.identity!.userId;
      try {
        await setCashReserve({
          amount: new Prisma.Decimal(reserve),
          adminId,
          audit: (tx, details) =>
            auditWithin(tx, { adminId, action: 'CASH_RESERVE_UPDATED', details }),
        });
      } catch (err) {
        if (isUnknownAdminError(err)) {
          return reply.code(409).send({
            error: 'unknown_admin',
            detail: 'Acting admin id does not exist; nothing was changed.',
          });
        }
        throw err;
      }
      return getLiquidityReport();
    }
  );
}
