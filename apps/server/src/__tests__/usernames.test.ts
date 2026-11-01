import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import { Prisma } from '@prisma/client';

import { buildApp } from '../index';
import { config } from '../config';
import { prisma } from '../config/prisma';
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
const unique = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 8)}`;

async function cashOf(userId: string) {
  const wallet = await prisma.wallet.findUniqueOrThrow({
    where: { userId_currency: { userId, currency: 'USD' } },
  });
  return wallet.balance.toString();
}

describe('username store', () => {
  it('prices four characters at $75 and longer names at $50', async () => {
    const four = await app.inject({ url: '/api/usernames/check?name=qwer' });
    expect(four.json()).toMatchObject({ name: 'qwer', price: '75.00' });
    const long = await app.inject({ url: '/api/usernames/check?name=@Longer_Name' });
    expect(long.json()).toMatchObject({ name: 'longer_name', price: '50.00', problem: null });
  });

  it('refuses names that break the rules', async () => {
    for (const [name, problem] of [
      ['abc', 'too_short'],
      ['1abc', 'bad_start'],
      ['abcd_', 'bad_end'],
      ['ab__cd', 'double_underscore'],
      ['ab-cd', 'bad_chars'],
      ['admin', 'reserved'],
    ] as const) {
      const res = await app.inject({ url: `/api/usernames/check?name=${name}` });
      expect(res.json().problem, name).toBe(problem);
    }
  });

  it('debits the price from cash and holds the name for the buyer', async () => {
    const player = await seedPlayer('100');
    const name = unique('buy');
    const res = await app.inject({
      method: 'POST',
      url: '/api/usernames',
      headers: auth(player),
      payload: { name: name.toUpperCase() },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ name, price: '50' });
    expect(await cashOf(player)).toBe('50');

    const mine = await app.inject({ url: '/api/usernames/mine', headers: auth(player) });
    expect(mine.json().usernames.map((u: { name: string }) => u.name)).toEqual([name]);

    const check = await app.inject({ url: `/api/usernames/check?name=${name}` });
    expect(check.json().available).toBe(false);
  });

  it('sells a name once, even to two buyers at the same moment', async () => {
    const a = await seedPlayer('100');
    const b = await seedPlayer('100');
    const name = unique('race');
    const results = await Promise.all(
      [a, b].map((p) =>
        app.inject({ method: 'POST', url: '/api/usernames', headers: auth(p), payload: { name } })
      )
    );
    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    const balances = [await cashOf(a), await cashOf(b)].sort();
    expect(balances).toEqual(['100', '50']);
  });

  it('does not spend bonus money or go below zero', async () => {
    const player = await seedPlayer('20');
    await prisma.wallet.update({
      where: { userId_currency: { userId: player, currency: 'USD' } },
      data: { bonusBalance: new Prisma.Decimal(500) },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/api/usernames',
      headers: auth(player),
      payload: { name: unique('poor') },
    });
    expect(res.statusCode).toBe(402);
    expect(await cashOf(player)).toBe('20');
  });

  it('needs a signed-in player to buy', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/usernames', payload: { name: 'nobody' } });
    expect(res.statusCode).toBe(401);
  });
});
