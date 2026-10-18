import type { FastifyInstance } from 'fastify';

import { config } from '../../config';
import { prisma } from '../../config/prisma';
import {
  ADMIN_SESSION_TTL_SECONDS,
  identityFromRequest,
  signAdminSession,
} from '../../middleware/auth';
import { writeAudit } from '../../services/audit.service';
import { clearThrottle, recordAccountFailure, throttled } from '../../services/rateLimit.service';
import { NOT_ME_KEYBOARD, notifyUser } from '../../services/telegram.service';
import { spendSecondFactor } from '../../services/totp.service';

export function registerAdminSessionRoutes(app: FastifyInstance) {
  app.post<{ Body: { code?: unknown } }>('/api/admin/session', async (req, reply) => {
    const identity = identityFromRequest(req);
    if (!identity) return reply.code(401).send({ error: 'unauthorized', message: 'Sign in first.' });

    if (throttled(req.ip, 'admin-session', identity.userId)) {
      return reply.code(429).send({
        error: 'too_many_requests',
        message: 'Too many attempts. Please wait a few minutes and try again.',
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: identity.userId },
      select: { role: true, tokenVersion: true, totpEnabled: true, deletedAt: true },
    });
    if (!user || user.deletedAt || user.role !== 'ADMIN') {
      req.log.warn({ userId: identity.userId, ip: req.ip }, 'non-admin tried to open an admin session');
      return reply.code(403).send({ error: 'forbidden', message: 'This account is not an administrator.' });
    }
    if (!user.totpEnabled && !config.adminTotpDisabled) {
      return reply.code(403).send({
        error: 'totp_required',
        message: 'Turn on two-factor sign-in for this account before using the admin panel.',
      });
    }

    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const context = { ip: req.ip, userAgent: req.headers['user-agent'] ?? null };

    if (!config.adminTotpDisabled && !code) {
      return reply.code(401).send({
        error: 'code_required',
        message: 'Enter the 6-digit code from your authenticator app, or one of your backup codes.',
      });
    }

    if (!config.adminTotpDisabled && !(await spendSecondFactor(identity.userId, code))) {
      recordAccountFailure('admin-session', identity.userId);
      req.log.warn({ userId: identity.userId, ip: req.ip }, 'admin session code rejected');
      await writeAudit({ adminId: identity.userId, action: 'ADMIN_SESSION_FAILED', details: context });
      void notifyUser(identity.userId, `⚠️ A wrong admin code was entered for your Major Casino account from IP ${req.ip}.`, NOT_ME_KEYBOARD);
      return reply.code(401).send({
        error: 'invalid_totp',
        message: 'That code is not valid. Use the newest code from your app, or a backup code.',
      });
    }

    clearThrottle(req.ip, 'admin-session', identity.userId);
    await writeAudit({ adminId: identity.userId, action: 'ADMIN_SESSION_OPENED', details: context });
    void notifyUser(identity.userId, `🔐 Major Casino admin panel opened from IP ${req.ip}. Not you? Press the button below.`, NOT_ME_KEYBOARD);
    req.log.info({ userId: identity.userId, ip: req.ip }, 'admin session opened');

    return reply.send({
      adminSession: signAdminSession(identity.userId, user.tokenVersion),
      expiresAt: new Date(Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000).toISOString(),
    });
  });
}
