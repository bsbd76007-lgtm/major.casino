import type { FastifyInstance } from 'fastify';
import { registerAdminMetricsRoutes } from './metrics.routes';
import { registerAdminUserRoutes } from './users.routes';
import { registerAdminRiskRoutes } from './risk.routes';
import { registerAdminSessionRoutes } from './session.routes';
import { registerAdminLiquidityRoutes } from './liquidity.routes';
import { registerAdminDrawRoutes } from './draws.routes';
import { registerAdminTournamentRoutes } from './tournaments.routes';
import { registerAdminBonusRoutes } from './bonuses.routes';
import { registerAdminGameRoutes } from './games.routes';
import { registerAdminPromoCodeRoutes } from './promocodes.routes';

export function registerAdminRoutes(app: FastifyInstance) {
  registerAdminMetricsRoutes(app);
  registerAdminUserRoutes(app);
  registerAdminRiskRoutes(app);
  registerAdminSessionRoutes(app);
  registerAdminLiquidityRoutes(app);
  registerAdminDrawRoutes(app);
  registerAdminTournamentRoutes(app);
  registerAdminPromoCodeRoutes(app);
  registerAdminBonusRoutes(app);
  registerAdminGameRoutes(app);
}
