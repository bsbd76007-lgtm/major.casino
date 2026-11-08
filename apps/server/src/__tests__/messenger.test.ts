import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';

import { buildApp } from '../index';
import { config } from '../config';
import { prisma } from '../config/prisma';
import { publicHandle } from '../routes/games/bets.routes';
import { resetRateLimits } from '../services/rateLimit.service';
import { seedPlayer } from './helpers/socket';

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp({ logger: false });
  await app.ready();
});
beforeEach(() => resetRateLimits());
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const auth = (userId: string) => ({
  authorization: `Bearer ${jwt.sign({ userId, role: 'USER', tv: 0 }, config.jwtSecret, { expiresIn: '1h' })}`,
});
const KEY_A = 'QUFBQQ==';
const KEY_B = 'QkJCQg==';

async function pair() {
  const a = await seedPlayer('0');
  const b = await seedPlayer('0');
  for (const [id, key] of [[a, KEY_A], [b, KEY_B]] as const) {
    const res = await app.inject({ method: 'PUT', url: '/api/messenger/key', headers: auth(id), payload: { publicKey: key } });
    expect(res.statusCode).toBe(200);
  }
  return { a, b };
}

const message = (to: string, extra: Record<string, unknown> = {}) => ({
  to,
  ciphertext: 'Y2lwaGVy',
  iv: 'aXZpdg==',
  senderKey: KEY_A,
  recipientKey: KEY_B,
  ...extra,
});

describe('messenger', () => {
  it('needs a signed-in user', async () => {
    expect((await app.inject({ url: '/api/messenger/messages' })).statusCode).toBe(401);
  });

  it('delivers ciphertext to the two parties and nobody else', async () => {
    const { a, b } = await pair();
    const third = await seedPlayer('0');
    const sent = await app.inject({
      method: 'POST', url: '/api/messenger/messages', headers: auth(a), payload: message(publicHandle(b)),
    });
    expect(sent.statusCode).toBe(201);
    const read = (id: string) => app.inject({ url: '/api/messenger/messages', headers: auth(id) });
    expect((await read(b)).json().messages[0]).toMatchObject({ mine: false, ciphertext: 'Y2lwaGVy' });
    expect((await read(a)).json().messages[0].mine).toBe(true);
    expect((await read(third)).json().messages).toEqual([]);
    expect(JSON.stringify((await read(b)).json())).not.toContain(a);
  });

  it('really deletes a disappearing message once it expires', async () => {
    const { a, b } = await pair();
    const sent = await app.inject({
      method: 'POST', url: '/api/messenger/messages', headers: auth(a),
      payload: message(publicHandle(b), { ttlSeconds: 60 }),
    });
    const { id } = sent.json();
    await prisma.messengerMessage.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await app.inject({ url: '/api/messenger/messages', headers: auth(b) });
    expect(await prisma.messengerMessage.findUnique({ where: { id } })).toBeNull();
  });

  it('refuses a rotated key, a bad lifetime and an unknown address', async () => {
    const { a, b } = await pair();
    const post = (payload: Record<string, unknown>) =>
      app.inject({ method: 'POST', url: '/api/messenger/messages', headers: auth(a), payload });
    expect((await post(message(publicHandle(b), { recipientKey: 'T0xE' }))).statusCode).toBe(409);
    expect((await post(message(publicHandle(b), { ttlSeconds: 5 }))).statusCode).toBe(400);
    expect((await post(message('nobody_here'))).statusCode).toBe(404);
  });
});
