import type { FastifyInstance } from 'fastify';

import { registerHealthRoutes } from './health.routes';
import { registerAuthRoutes } from './auth.routes';
import { registerAccountRoutes } from './account.routes';
import { registerAdminRoutes } from './admin';
import { registerPaymentRoutes } from './payment.routes';
import { registerSupportRoutes } from './support.routes';
import { registerReferralRoutes } from './referral.routes';
import { registerVipRoutes } from './vip.routes';
import { registerBonusRoutes } from './bonuses.routes';
import { registerGiveawayRoutes } from './giveaway.routes';
import { registerSeedRoutes } from './seed.routes';
import { registerGameRoutes } from './games';
import { registerTelegramRoutes } from './telegram.routes';
import { registerUsernameRoutes } from './username.routes';
import { registerTournamentRoutes } from './tournament.routes';
import { registerMessengerRoutes } from './messenger.routes';

export function registerRoutes(app: FastifyInstance) {
  registerHealthRoutes(app);

  registerAuthRoutes(app);

  registerAccountRoutes(app);
  registerTelegramRoutes(app);

  registerAdminRoutes(app);

  registerPaymentRoutes(app);

  registerSupportRoutes(app);

  registerReferralRoutes(app);
  registerVipRoutes(app);
  registerBonusRoutes(app);
  registerGiveawayRoutes(app);
  registerUsernameRoutes(app);
  registerTournamentRoutes(app);
  registerMessengerRoutes(app);

  registerSeedRoutes(app);

  registerGameRoutes(app);
}
