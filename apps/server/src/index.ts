import { STATUS_CODES } from 'http';
import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import cors from '@fastify/cors';

import { config } from './config';
import { prisma } from './config/prisma';
import { version as SERVER_VERSION } from '../package.json';
import { registerSocketServer } from './websocket/socket.server';
import { registerSessionGuard } from './middleware/auth';
import { registerRoutes } from './routes';
import { startTelegramBot } from './services/telegram.bot';
import { startFridayBonusNotices } from './services/fridayBonus.service';
import { WS_PROTOCOL } from './websocket/auth.middleware';
import { applyPendingMigrations } from './db/applyMigrations';

// Older clients still put the session JWT in the socket URL. Request logs must
// never carry it, so the value is masked before the URL is serialised.
function redactUrl(url: string | undefined): string | undefined {
  return url?.replace(/([?&]token=)[^&]*/gi, '$1[redacted]');
}

export async function buildApp(options: { logger?: boolean } = {}) {
  const hops = config.trustProxyHops;
  const app = Fastify({
    // Without this, req.ip is the load balancer for every request, so login
    // throttling would lock out every player at once. Fastify ignores a bare
    // hop count, so trust is a function: the nearest `hops` proxies only.
    trustProxy: hops > 0 ? (_address: string, hop: number) => hop < hops : false,
    logger: options.logger === false ? false : {
      level: config.env === 'production' ? 'info' : 'debug',
      serializers: {
        req(req) {
          return {
            method: req.method,
            url: redactUrl(req.url),
            host: req.host,
            remoteAddress: req.ip,
            remotePort: req.socket?.remotePort,
          };
        },
      },
      transport:
        config.env === 'production'
          ? undefined
          : { target: 'pino-pretty', options: { colorize: true } },
    },
  });

  await app.register(cors, {
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      if (config.webOrigins.includes(origin)) return cb(null, true);

      app.log.warn(
        { origin, allowed: config.webOrigins },
        'CORS: rejected an origin that is not on the allow-list'
      );
      cb(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86_400,
  });

  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'no-referrer');
    // A route that set its own (tournament pictures, shown on the web origin) keeps it.
    if (!reply.hasHeader('Cross-Origin-Resource-Policy')) {
      reply.header('Cross-Origin-Resource-Policy', 'same-site');
    }
    reply.header(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
    );
    if (!reply.hasHeader('Cache-Control')) reply.header('Cache-Control', 'no-store');
    if (config.env === 'production') {
      reply.header('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
    }
    return payload;
  });

  await app.register(websocket, {
    options: {
      maxPayload: 1 << 20,
      // The client offers [WS_PROTOCOL, 'bearer.<jwt>']; only the fixed name is
      // ever echoed back, so the token is never reflected in a response header.
      handleProtocols: (protocols: Set<string>) =>
        protocols.has(WS_PROTOCOL) ? WS_PROTOCOL : false,
    },
  });

  app.get('/', async () => ({
    status: 'ok',
    server: 'Major API',
    version: SERVER_VERSION,
  }));

  app.get('/health', async () => ({ status: 'ok', ts: Date.now() }));
  app.get('/ready', async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { status: 'ready' };
  });

  // Unhandled errors must not reach the client verbatim: a 500 used to echo
  // Prisma's message (table names, query shape) to anyone who called the route.
  // Client errors (4xx, e.g. a body over the size limit) keep their message.
  app.setErrorHandler((err: Error & { statusCode?: number; code?: string }, req, reply) => {
    const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    if (status >= 500) {
      req.log.error({ err, url: req.url }, 'unhandled error');
      return reply.code(status).send({ error: 'internal_error' });
    }
    // Same shape Fastify's default handler uses for client errors.
    return reply.code(status).send({
      statusCode: status,
      ...(err.code ? { code: err.code } : {}),
      error: STATUS_CODES[status] ?? 'Error',
      message: err.message,
    });
  });

  registerSessionGuard(app);

  registerRoutes(app);

  registerSocketServer(app);

  return app;
}

async function bootstrap() {
  const app = await buildApp();
  // Production has no separate migrate step, so the server brings the schema up
  // to date itself before it takes traffic (see db/applyMigrations.ts).
  // AUTO_MIGRATE=false turns this off.
  if (config.autoMigrate) {
    const migrations = await applyPendingMigrations(app.log).catch((err: unknown) => {
      app.log.error({ err }, 'automatic migrations could not run');
      return null;
    });
    if (migrations?.applied.length) app.log.info({ applied: migrations.applied }, 'database migrated');
  }
  let stopTelegram = () => {};
  let stopWeeklyBonus = () => {};

  const shutdown = async (signal: string) => {
    app.log.info(`${signal} received — shutting down`);
    try {
      stopTelegram();
      stopWeeklyBonus();
      await app.close();
      await prisma.$disconnect();
      process.exit(0);
    } catch (err) {
      app.log.error({ err }, 'error during shutdown');
      process.exit(1);
    }
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  await app.listen({ host: config.host, port: config.port });
  app.log.info(`Major server listening on ${config.host}:${config.port}`);
  if (config.adminTotpDisabled) {
    app.log.warn('ADMIN_2FA_DISABLED is on: the admin panel opens without an authenticator code');
  }
  stopTelegram = startTelegramBot(app.log);
  stopWeeklyBonus = startFridayBonusNotices(app.log);
}

if (require.main === module) {
  bootstrap().catch((err) => {
     
    console.error('Fatal: failed to start server', err);
    process.exit(1);
  });
}
