import type { FastifyInstance } from 'fastify';
import * as argon2 from 'argon2';
import { randomBytes } from 'crypto';
import { Prisma } from '@prisma/client';

import { prisma } from '../config/prisma';
import { requireUser } from '../middleware/auth';
import { clearThrottle, recordAccountFailure, throttled } from '../services/rateLimit.service';
import {
  generateBackupCodes,
  generateSecret,
  matchStep,
  openSecret,
  otpauthUri,
  sealSecret,
  spendSecondFactor,
} from '../services/totp.service';
import { botUsername, createLinkToken, sendTelegram } from '../services/telegram.service';
import { gameState } from '../websocket/gameState.store';

const OPEN_WITHDRAWALS = ['PENDING', 'PENDING_ADMIN_REVIEW', 'CONFIRMING'] as const;

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function registerAccountRoutes(app: FastifyInstance) {
  app.get('/api/account/security', async (req, reply) => {
    const userId = requireUser(req, reply);
    if (!userId) return reply;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        totpEnabled: true,
        totpBackupCodes: true,
        telegramId: true,
        telegramUsername: true,
        telegramLinkedAt: true,
      },
    });
    if (!user) return reply.code(404).send({ error: 'user_not_found' });

    return reply.send({
      totpEnabled: user.totpEnabled,
      backupCodesRemaining: user.totpEnabled ? user.totpBackupCodes.length : 0,
      telegram: user.telegramId
        ? { username: user.telegramUsername, linkedAt: user.telegramLinkedAt }
        : null,
    });
  });

  app.post('/api/account/2fa/setup', async (req, reply) => {
    const userId = requireUser(req, reply);
    if (!userId) return reply;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, totpEnabled: true },
    });
    if (!user) return reply.code(404).send({ error: 'user_not_found' });
    if (user.totpEnabled) {
      return reply.code(409).send({
        error: 'totp_already_enabled',
        message: 'Two-factor sign-in is already on. Turn it off first to set up a new app.',
      });
    }

    const secret = generateSecret();
    await prisma.user.update({
      where: { id: userId },
      data: { totpSecret: sealSecret(secret), totpLastStep: null, totpBackupCodes: [] },
    });

    return reply.send({ secret, otpauthUri: otpauthUri(secret, user.email) });
  });

  app.post<{ Body: { code?: unknown } }>('/api/account/2fa/enable', async (req, reply) => {
    const userId = requireUser(req, reply);
    if (!userId) return reply;

    if (throttled(req.ip, 'totp-setup', userId)) {
      return reply.code(429).send({
        error: 'too_many_requests',
        message: 'Too many attempts. Please wait a few minutes and try again.',
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { totpSecret: true, totpEnabled: true },
    });
    if (!user) return reply.code(404).send({ error: 'user_not_found' });
    if (user.totpEnabled) {
      return reply.code(409).send({ error: 'totp_already_enabled', message: 'Two-factor sign-in is already on.' });
    }
    const secret = user.totpSecret ? openSecret(user.totpSecret) : null;
    if (!secret) {
      return reply.code(409).send({
        error: 'totp_not_set_up',
        message: 'Start the setup again — no authenticator is waiting to be confirmed.',
      });
    }

    const step = matchStep(secret, str(req.body?.code).replace(/\s/g, ''), null);
    if (step === null) {
      recordAccountFailure('totp-setup', userId);
      return reply.code(401).send({
        error: 'invalid_totp',
        message: 'That code is not valid. Check the time on your phone and try the newest code.',
      });
    }

    const { codes, hashes } = generateBackupCodes();
    await prisma.user.update({
      where: { id: userId },
      data: { totpEnabled: true, totpLastStep: step, totpBackupCodes: hashes },
    });
    clearThrottle(req.ip, 'totp-setup', userId);
    req.log.info({ userId }, 'two-factor sign-in enabled');

    return reply.send({ enabled: true, backupCodes: codes });
  });

  app.post<{ Body: { code?: unknown } }>('/api/account/2fa/disable', async (req, reply) => {
    const userId = requireUser(req, reply);
    if (!userId) return reply;

    if (throttled(req.ip, 'totp-disable', userId)) {
      return reply.code(429).send({
        error: 'too_many_requests',
        message: 'Too many attempts. Please wait a few minutes and try again.',
      });
    }

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { totpEnabled: true } });
    if (!user) return reply.code(404).send({ error: 'user_not_found' });
    if (!user.totpEnabled) return reply.send({ enabled: false });

    if (!(await spendSecondFactor(userId, str(req.body?.code)))) {
      recordAccountFailure('totp-disable', userId);
      return reply.code(401).send({
        error: 'invalid_totp',
        message: 'That code is not valid. Use a code from your app or one of your backup codes.',
      });
    }

    await prisma.user.update({
      where: { id: userId },
      data: { totpEnabled: false, totpSecret: null, totpLastStep: null, totpBackupCodes: [] },
    });
    clearThrottle(req.ip, 'totp-disable', userId);
    req.log.warn({ userId }, 'two-factor sign-in disabled');

    return reply.send({ enabled: false });
  });

  app.post('/api/account/telegram', async (req, reply) => {
    const userId = requireUser(req, reply);
    if (!userId) return reply;

    const bot = await botUsername();
    if (!bot) {
      return reply.code(503).send({
        error: 'telegram_unavailable',
        message: 'Telegram is not available right now. Try again later.',
      });
    }

    const { token, expiresAt } = createLinkToken(userId);
    return reply.send({ linkUrl: `https://t.me/${bot}?start=${token}`, expiresAt });
  });

  app.delete('/api/account/telegram', async (req, reply) => {
    const userId = requireUser(req, reply);
    if (!userId) return reply;

    const before = await prisma.user.findUnique({ where: { id: userId }, select: { telegramId: true } });
    await prisma.user.update({
      where: { id: userId },
      data: { telegramId: null, telegramUsername: null, telegramLinkedAt: null },
    });
    if (before?.telegramId) {
      void sendTelegram(before.telegramId, 'This Telegram account was disconnected from Major Casino.');
    }
    return reply.send({ telegram: null });
  });

  app.post<{ Body: { password?: unknown; code?: unknown } }>(
    '/api/account/delete',
    async (req, reply) => {
      const userId = requireUser(req, reply);
      if (!userId) return reply;

      if (throttled(req.ip, 'account-delete', userId)) {
        return reply.code(429).send({
          error: 'too_many_requests',
          message: 'Too many attempts. Please wait a few minutes and try again.',
        });
      }

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          role: true,
          passwordHash: true,
          totpEnabled: true,
          deletedAt: true,
          selfExcludedUntil: true,
          wallets: { select: { balance: true } },
        },
      });
      if (!user || user.deletedAt) return reply.code(404).send({ error: 'user_not_found' });

      if (user.role === 'ADMIN') {
        return reply.code(403).send({
          error: 'admin_cannot_self_delete',
          message: 'Admin accounts cannot be deleted from here. Ask another admin to remove the role first.',
        });
      }

      // Deleting frees the email, so it would be a way out of a self-exclusion.
      if (user.selfExcludedUntil && user.selfExcludedUntil > new Date()) {
        return reply.code(409).send({
          error: 'self_excluded',
          message: 'The account cannot be deleted while your self-exclusion is running.',
        });
      }

      if (!user.passwordHash) {
        return reply.code(409).send({
          error: 'password_not_set',
          message:
            'This account signs in with Google and has no password yet. Set one with "Forgot password", then delete the account.',
        });
      }

      const passwordOk = await argon2.verify(user.passwordHash, str(req.body?.password)).catch(() => false);
      if (!passwordOk) {
        recordAccountFailure('account-delete', userId);
        return reply.code(401).send({ error: 'invalid_password', message: 'That password is not correct.' });
      }
      if (user.totpEnabled && !(await spendSecondFactor(userId, str(req.body?.code)))) {
        recordAccountFailure('account-delete', userId);
        return reply.code(401).send({
          error: 'invalid_totp',
          message: 'Enter a valid code from your authenticator app or a backup code.',
        });
      }

      if (user.wallets.some((w) => new Prisma.Decimal(w.balance).gt(0))) {
        return reply.code(409).send({
          error: 'balance_not_empty',
          message: 'Withdraw your balance before deleting the account.',
        });
      }
      const openWithdrawal = await prisma.withdrawal.findFirst({
        where: { userId, status: { in: [...OPEN_WITHDRAWALS] } },
        select: { id: true },
      });
      if (openWithdrawal) {
        return reply.code(409).send({
          error: 'withdrawal_pending',
          message: 'A withdrawal is still being processed. Try again once it has completed.',
        });
      }
      if (gameState.getMines(userId)?.active || gameState.getChicken(userId)?.active) {
        return reply.code(409).send({
          error: 'game_in_progress',
          message: 'Finish your current round before deleting the account.',
        });
      }

      const scrubbed = await argon2.hash(randomBytes(32).toString('hex'));
      await prisma.user.update({
        where: { id: userId },
        data: {
          email: `deleted+${userId}@deleted.invalid`,
          passwordHash: scrubbed,
          tokenVersion: { increment: 1 },
          frozen: true,
          frozenAt: new Date(),
          frozenReason: 'Deleted by the account holder',
          deletedAt: new Date(),
          googleId: null,
          telegramId: null,
          telegramUsername: null,
          telegramLinkedAt: null,
          totpEnabled: false,
          totpSecret: null,
          totpLastStep: null,
          totpBackupCodes: [],
        },
      });
      clearThrottle(req.ip, 'account-delete', userId);
      req.log.warn({ userId }, 'account deleted by its holder');

      return reply.send({ deleted: true });
    }
  );
}
