import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createHash, createHmac } from 'crypto';

import { buildApp } from '../index';
import { config } from '../config';
import { prisma } from '../config/prisma';
import { resetRateLimits } from '../services/rateLimit.service';

const BOT_TOKEN = '123456789:test-secret-part';

let app: FastifyInstance;
let savedToken: string;

beforeAll(async () => {
  savedToken = config.telegram.botToken;
  (config.telegram as { botToken: string }).botToken = BOT_TOKEN;
  app = await buildApp({ logger: false });
  await app.ready();
});

beforeEach(() => resetRateLimits());

afterAll(async () => {
  (config.telegram as { botToken: string }).botToken = savedToken;
  await app.close();
  await prisma.$disconnect();
});

// Signs the fields exactly as Telegram's Login Widget does, then wraps them the
// way the web client posts them — alongside the locale every auth call carries.
function widgetPayload(fields: Record<string, string | number>, token = BOT_TOKEN) {
  const check = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('\n');
  const secret = createHash('sha256').update(token).digest();
  const hash = createHmac('sha256', secret).update(check).digest('hex');
  return { telegram: { ...fields, hash }, locale: 'en' };
}

const freshId = () => String(Math.floor(Math.random() * 1e12) + 1e9);
const now = () => Math.floor(Date.now() / 1000);

describe('telegram sign-in', () => {
  it('publishes only the public bot id', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/auth/telegram/config' });
    expect(res.json()).toEqual({ enabled: true, botId: '123456789' });
  });

  it('registers a new player with a wallet on first sign-in, then signs the same one in', async () => {
    const id = freshId();
    const payload = widgetPayload({ id, first_name: 'Ann', username: 'ann_tg', auth_date: now() });

    const first = await app.inject({ method: 'POST', url: '/api/auth/telegram', payload });
    expect(first.statusCode).toBe(201);
    const body = first.json();
    expect(body.created).toBe(true);
    expect(typeof body.token).toBe('string');

    const user = await prisma.user.findUniqueOrThrow({
      where: { telegramId: id },
      include: { wallets: true },
    });
    expect(user.email).toBe(`tg-${id}@telegram.invalid`);
    expect(user.telegramUsername).toBe('ann_tg');
    expect(user.passwordHash).toBeNull();
    expect(user.wallets.map((w) => w.currency)).toEqual(['USD']);

    const again = await app.inject({
      method: 'POST',
      url: '/api/auth/telegram',
      payload: widgetPayload({ id, first_name: 'Ann', auth_date: now() }),
    });
    expect(again.statusCode).toBe(200);
    expect(again.json().created).toBe(false);
    expect(again.json().user.id).toBe(user.id);
  });

  it('signs in an existing account that linked this Telegram through the bot', async () => {
    const id = freshId();
    const existing = await prisma.user.create({
      data: { email: `linked-${id}@test.local`, telegramId: id },
      select: { id: true },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/telegram',
      payload: widgetPayload({ id, first_name: 'Bo', auth_date: now() }),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().user.id).toBe(existing.id);
  });

  it('refuses a tampered, foreign-signed or stale payload', async () => {
    const id = freshId();
    const signed = widgetPayload({ id, first_name: 'Cy', auth_date: now() });

    const tampered = { ...signed, telegram: { ...signed.telegram, id: freshId() } };
    const foreign = widgetPayload({ id, first_name: 'Cy', auth_date: now() }, '999:other-bot');
    const stale = widgetPayload({ id, first_name: 'Cy', auth_date: now() - 3600 });

    const flat = { ...signed.telegram, locale: 'en' };
    for (const payload of [tampered, foreign, stale, flat, { telegram: { id, auth_date: now() } }]) {
      const res = await app.inject({ method: 'POST', url: '/api/auth/telegram', payload });
      expect(res.statusCode).toBe(401);
      expect(res.json().error).toBe('invalid_telegram_login');
    }
    expect(await prisma.user.findUnique({ where: { telegramId: id } })).toBeNull();
  });

  it('asks for the authenticator code when 2FA is on', async () => {
    const id = freshId();
    await prisma.user.create({
      data: { email: `totp-${id}@test.local`, telegramId: id, totpEnabled: true, totpSecret: 'x' },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/telegram',
      payload: widgetPayload({ id, first_name: 'Di', auth_date: now() }),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().requiresTotp).toBe(true);
    expect(res.json().token).toBeUndefined();
  });
});
