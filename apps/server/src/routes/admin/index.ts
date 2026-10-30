import type { FastifyInstance } from 'fastify';
import { registerAdminMetricsRoutes } from './metrics.routes';
import { registerAdminUserRoutes } from './users.routes';
import { registerAdminRiskRoutes } from './risk.routes';
import { registerAdminSessionRoutes } from './session.routes';
import { registerAdminLiquidityRoutes } from './liquidity.routes';

export function registerAdminRoutes(app: FastifyInstance) {
  registerAdminMetricsRoutes(app);
  registerAdminUserRoutes(app);
  registerAdminRiskRoutes(app);
  registerAdminSessionRoutes(app);
  registerAdminLiquidityRoutes(app);
}
