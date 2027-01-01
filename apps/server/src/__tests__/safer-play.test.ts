import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'crypto';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';

import { config } from '../config';
import { prisma } from '../config/prisma';
import { getBalance, processWin } from '../services/ledger.service';
import { canonicalIpnPayload } from '../services/nowpayments.service';
import { resetRateLimits } from '../services/rateLimit.service';
import { getSaferPlay, selfExclude, setDepositLimit } from '../services/saferPlay.service';
import { connect, seedPlayer, startServer } from './helpers/socket';

let app: FastifyInstance;
let port: number;
let nextId = 7_000_000_000 + Math.floor(Math.random() * 1e8);
const saved = { provider: config.paymentsProvider, now: { ...config.nowpayments } };

beforeAll(async () => {
  Object.assign(config, { paymentsProvider: 'NOWPAYMENTS' });
  Object.assign(config.nowpayments, { apiKey: 'k', ipnSecret: 's', apiBase: 'https://nowpayments.test/v1' });
  ({ app, port } = await startServer());
});
beforeEach(() => {
  resetRateLimits();
  const real = globalThis.fetch;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    if (!String(input).startsWith('https://nowpayments.test')) return real(input, init);
    return new Response(
      JSON.stringify({ payment_id: nextId++, payment_status: 'waiting', pay_address: 'addr', pay_amount: 1 }),
      { status: 201, headers: { 'content-type': 'application/json' } }
    );
  });
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  Object.assign(config, { paymentsProvider: saved.provider });
  Object.assign(config.nowpayments, saved.now);
  await app.close();
  await prisma.$disconnect();
});

const call = (userId: string, method: 'GET' | 'PUT' | 'POST', url: string, payload?: object) =>
  app.inject({
    method,
    url,
    headers: { authorization: `Bearer ${jwt.sign({ userId, role: 'USER', tv: 0 }, config.jwtSecret)}` },
    ...(payload ? { payload } : {}),
  });
const deposit = (userId: string, amount: string) =>
  call(userId, 'POST', '/api/payments/deposit', { amount, currency: 'USDT' });
const limit = (userId: string, period: string, amount: unknown) =>
  call(userId, 'PUT', '/api/account/deposit-limit', { period, amount });
const day = async (userId: string, now?: Date) => (await getSaferPlay(userId, now)).limits[0];
const DAY = 24 * 60 * 60 * 1000;

async function pay(paymentId: string, amount: number) {
  const body = {
    payment_id: Number(paymentId),
    payment_status: 'finished',
    price_amount: amount,
    price_currency: 'usd',
  };
  return app.inject({
    method: 'POST',
    url: '/api/payments/nowpayments/webhook',
    headers: {
      'x-nowpayments-sig': createHmac('sha512', 's').update(canonicalIpnPayload(body)).digest('hex'),
    },
    payload: body,
  });
}

describe('deposit limits', () => {
  it('refuses a deposit over the limit, counting unpaid and paid invoices', async () => {
    const user = await seedPlayer('0');
    expect((await deposit(user, '500')).statusCode).toBe(200);
    await prisma.payment.updateMany({ where: { userId: user }, data: { status: 'EXPIRED' } });

    expect((await limit(user, 'day', '100')).statusCode).toBe(200);
    const first = await deposit(user, '60');
    expect(first.statusCode).toBe(200);
    const over = await deposit(user, '41');
    expect(over.statusCode).toBe(403);
    expect(over.json()).toMatchObject({ error: 'deposit_limit', period: 'day', remaining: '40.00' });

    expect((await pay(first.json().paymentId, 60)).statusCode).toBe(200);
    expect((await day(user)).remaining).toBe('40.00');
    expect((await deposit(user, '40')).statusCode).toBe(200);
    expect((await deposit(user, '1')).statusCode).toBe(403);
  });

  it('frees up as deposits leave the window, and applies the tightest limit', async () => {
    const user = await seedPlayer('0');
    await limit(user, 'day', '100');
    await limit(user, 'week', '120');
    const paid = await deposit(user, '100');
    await pay(paid.json().paymentId, 100);
    await prisma.$executeRaw`UPDATE "Payment" SET "createdAt" = now() - interval '2 days', "updatedAt" = now() - interval '2 days' WHERE "userId" = ${user}`;
    const { limits } = await getSaferPlay(user);
    expect(limits.map((l) => l.remaining)).toEqual(['100.00', '20.00', null]);
    expect((await deposit(user, '21')).json()).toMatchObject({ period: 'week', remaining: '20.00' });
  });

  it('does not let two deposits at once share the same room', async () => {
    const user = await seedPlayer('0');
    await limit(user, 'day', '100');
    const codes = (await Promise.all([1, 2, 3].map(() => deposit(user, '60')))).map((r) => r.statusCode);
    expect(codes.sort()).toEqual([200, 403, 403]);
  });

  it('lowers at once, but raises and removes only after 24 hours', async () => {
    const user = await seedPlayer('0');
    const now = new Date();
    await setDepositLimit(user, 'day', '100', now);
    await setDepositLimit(user, 'day', '50', now);
    expect((await day(user)).amount).toBe('50.00');

    await setDepositLimit(user, 'day', '200', now);
    expect(await day(user, now)).toMatchObject({ amount: '50.00', pending: { amount: '200.00' } });
    expect((await day(user, new Date(now.getTime() + DAY - 1000))).amount).toBe('50.00');
    expect(await day(user, new Date(now.getTime() + DAY))).toMatchObject({ amount: '200.00', pending: null });

    // Saving the current limit again cancels the raise.
    await setDepositLimit(user, 'day', '50', now);
    expect((await day(user, new Date(now.getTime() + 2 * DAY))).amount).toBe('50.00');

    await setDepositLimit(user, 'day', null, now);
    expect(await day(user, now)).toMatchObject({ amount: '50.00', pending: { amount: null } });
    expect((await day(user, new Date(now.getTime() + DAY))).amount).toBeNull();
  });

  it('rejects bad input and strangers', async () => {
    const user = await seedPlayer('0');
    for (const amount of ['0', '-5', 'abc', '1.234', 5, undefined]) {
      expect((await limit(user, 'day', amount)).statusCode).toBe(400);
    }
    expect((await limit(user, 'toString', '5')).statusCode).toBe(400);
    expect((await app.inject({ url: '/api/account/safer-play' })).statusCode).toBe(401);
  });
});

describe('self-exclusion', () => {
  const exclude = (user: string, length: string) =>
    call(user, 'POST', '/api/account/self-exclude', { length });

  it('can be extended but never shortened', async () => {
    const user = await seedPlayer('0');
    expect((await exclude(user, 'constructor')).statusCode).toBe(400);
    expect((await exclude(user, '7d')).statusCode).toBe(200);
    expect((await exclude(user, '24h')).json().error).toBe('cannot_shorten');
    expect((await exclude(user, 'permanent')).json().exclusion).toEqual({ until: null, permanent: true });
    expect((await exclude(user, '1y')).statusCode).toBe(409);
  });

  it('blocks every bet, real and demo, and every new deposit', async () => {
    const user = await seedPlayer('100');
    await exclude(user, '24h');
    for (const [game, params] of [
      ['DICE', { target: 50, direction: 'UNDER' }],
      ['MINES', { minesCount: 5 }],
      ['CHICKEN', { mode: 'medium' }],
      ['CRASH', {}],
      ['BLACKJACK', {}],
    ] as const) {
      const p = await connect(port, user, game);
      p.send('BET', { amount: '1', params });
      expect((await p.next((f) => f.type === 'ERROR')).data.code).toBe('SELF_EXCLUDED');
      p.send('DEMO', { type: 'BET', payload: { amount: '1', params } });
      const demo = (await p.next((f) => f.type === 'DEMO')).data as { type: string; data: { code: string } };
      expect([demo.type, demo.data.code]).toEqual(['ERROR', 'SELF_EXCLUDED']);
      p.ws.close();
    }
    for (const path of ['spin', 'demo-spin']) {
      const spin = await call(user, 'POST', `/api/games/slots/${path}`, { betAmount: '1' });
      expect([spin.statusCode, spin.json().error]).toEqual([403, 'self_excluded']);
    }
    expect((await deposit(user, '20')).json().error).toBe('self_excluded');
    expect(await getBalance(user)).toBe('100');
  });

  it('lets a round already running be finished and paid', async () => {
    const user = await seedPlayer('100');
    const { processBet } = await import('../services/ledger.service');
    const bet = await processBet({ userId: user, amount: '10', gameType: 'MINES' });
    await selfExclude(user, '30d');
    await processWin({ userId: user, betId: bet.transactionId, payoutAmount: '20' });
    expect(await getBalance(user)).toBe('110');
  });

  it('still lets the player withdraw', async () => {
    const user = await seedPlayer('100');
    await exclude(user, 'permanent');
    const res = await call(user, 'POST', '/api/payments/withdraw', {
      amount: '20',
      currency: 'ETH',
      address: '0x52908400098527886E0F7030069857D2E4169EE7',
    });
    expect(res.json()).toMatchObject({ success: true });
    expect(await getBalance(user)).toBe('80');
  });

  it('credits crypto already on its way, without a bonus', async () => {
    const user = await seedPlayer('0');
    const open = await deposit(user, '50');
    await exclude(user, '7d');
    await pay(open.json().paymentId, 50);
    expect(await getBalance(user)).toBe('50');
  });

  it('ends on its own', async () => {
    const user = await seedPlayer('100');
    await selfExclude(user, '24h', new Date(Date.now() - DAY - 1000));
    expect((await getSaferPlay(user)).exclusion).toBeNull();
    expect((await deposit(user, '20')).statusCode).toBe(200);
  });

  it('cannot be escaped by deleting the account', async () => {
    const user = await seedPlayer('0');
    await exclude(user, '7d');
    const res = await call(user, 'POST', '/api/account/delete', { password: 'x' });
    expect(res.json().error).toBe('self_excluded');
  });
});
