import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { createHash } from 'crypto';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import { Prisma, Role, TransactionType } from '@prisma/client';

import { buildApp } from '../index';
import { config } from '../config';
import { prisma } from '../config/prisma';
import { requestWithdrawal } from '../services/ledger.service';
import { resetRateLimits } from '../services/rateLimit.service';
import { base32Decode, currentStep, hotp } from '../services/totp.service';

const CRYPTOMUS_KEY = 'test-cryptomus-key-for-withdrawal-suite';
const ADDRESS = 'TXYZabcdefghijkmnopqrstuvwxyz12345';

let app: FastifyInstance;
let fetchSpy: ReturnType<typeof vi.spyOn>;
const savedNowPayments = { ...config.nowpayments };
const savedCryptomus = { ...config.cryptomus };

beforeAll(async () => {
  // No payout provider: every accepted withdrawal lands in manual review, and
  // any outbound request fails the test instead of reaching a real provider.
  Object.assign(config.nowpayments, { apiKey: '', payoutEmail: '', payoutPassword: '' });
  Object.assign(config.cryptomus, { apiKey: CRYPTOMUS_KEY, merchantId: '', payoutApiKey: '' });
  fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    throw new Error(`unexpected outbound request: ${String(input)}`);
  });
  app = await buildApp({ logger: false });
  await app.ready();
});

beforeEach(() => resetRateLimits());

afterAll(async () => {
  fetchSpy.mockRestore();
  Object.assign(config.nowpayments, savedNowPayments);
  Object.assign(config.cryptomus, savedCryptomus);
  await app.close();
  await prisma.$disconnect();
});

const unique = () => Math.random().toString(16).slice(2);
const auth = (token: string) => ({ authorization: `Bearer ${token}` });

async function makeUser(balance = '100') {
  const user = await prisma.user.create({
    data: {
      email: `wd-${unique()}@test.local`,
      passwordHash: 'x',
      role: Role.USER,
      wallets: { create: { currency: 'USD', balance: new Prisma.Decimal(balance) } },
    },
    select: { id: true, role: true },
  });
  const token = jwt.sign({ userId: user.id, role: user.role, tv: 0 }, config.jwtSecret, {
    subject: user.id,
    expiresIn: '5m',
  });
  return { id: user.id, token };
}

async function enable2fa(token: string): Promise<{ secret: string; backupCodes: string[] }> {
  const setup = await app.inject({ method: 'POST', url: '/api/account/2fa/setup', headers: auth(token) });
  const { secret } = setup.json() as { secret: string };
  const enable = await app.inject({
    method: 'POST',
    url: '/api/account/2fa/enable',
    headers: auth(token),
    payload: { code: hotp(base32Decode(secret), currentStep()) },
  });
  expect(enable.statusCode).toBe(200);
  return { secret, backupCodes: (enable.json() as { backupCodes: string[] }).backupCodes };
}

const balanceOf = async (userId: string) =>
  (
    await prisma.wallet.findUniqueOrThrow({
      where: { userId_currency: { userId, currency: 'USD' } },
    })
  ).balance.toFixed(2);

const withdraw = (token: string, extra: Record<string, unknown> = {}) =>
  app.inject({
    method: 'POST',
    url: '/api/payments/withdraw',
    headers: auth(token),
    payload: { amount: '20', currency: 'USDT', address: ADDRESS, ...extra },
  });

describe('withdrawal second factor', () => {
  it('lets an account without 2FA withdraw with its session alone', async () => {
    const u = await makeUser();
    const res = await withdraw(u.token);
    expect(res.statusCode).toBe(200);
    expect(await balanceOf(u.id)).toBe('80.00');
  });

  it('refuses a 2FA account without a code, with 403 so the client keeps its session', async () => {
    const u = await makeUser();
    await enable2fa(u.token);

    const res = await withdraw(u.token);
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: 'totp_required' });
    expect(await balanceOf(u.id)).toBe('100.00');
    expect(await prisma.withdrawal.count({ where: { userId: u.id } })).toBe(0);
  });

  it('refuses a wrong code and reserves nothing', async () => {
    const u = await makeUser();
    await enable2fa(u.token);

    const res = await withdraw(u.token, { code: '000000' });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: 'invalid_totp' });
    expect(await balanceOf(u.id)).toBe('100.00');
  });

  it('accepts a backup code exactly once', async () => {
    const u = await makeUser();
    const { backupCodes } = await enable2fa(u.token);

    const first = await withdraw(u.token, { code: backupCodes[0] });
    expect(first.statusCode).toBe(200);
    expect(await balanceOf(u.id)).toBe('80.00');

    const replay = await withdraw(u.token, { code: backupCodes[0] });
    expect(replay.statusCode).toBe(403);
    expect(await balanceOf(u.id)).toBe('80.00');
  });

  it('rate-limits withdrawal attempts per account', async () => {
    const u = await makeUser('1000');
    const codes: number[] = [];
    for (let i = 0; i < 22; i += 1) codes.push((await withdraw(u.token, { amount: '10' })).statusCode);
    expect(codes.slice(0, 20).every((c) => c === 200)).toBe(true);
    expect(codes.slice(20)).toEqual([429, 429]);
  });
});

function cryptomusSign(body: Record<string, unknown>) {
  const serialized = JSON.stringify(body).replace(/\//g, '\\/');
  return createHash('md5')
    .update(Buffer.from(serialized).toString('base64') + CRYPTOMUS_KEY)
    .digest('hex');
}

const sendPayout = (uuid: string, status: string) => {
  const unsigned = { type: 'payout', uuid, status };
  return app.inject({
    method: 'POST',
    url: '/api/payments/webhook',
    payload: { ...unsigned, sign: cryptomusSign(unsigned) },
  });
};

async function dispatchedPayout() {
  const u = await makeUser();
  const reserved = await requestWithdrawal({ userId: u.id, amount: '30' });
  const uuid = `payout-${unique()}`;
  await prisma.withdrawal.create({
    data: {
      userId: u.id,
      amount: new Prisma.Decimal('30'),
      currency: 'USDT',
      address: ADDRESS,
      provider: 'CRYPTOMUS',
      paymentId: uuid,
      status: 'PENDING',
      transactionId: reserved.transactionId,
    },
  });
  return { userId: u.id, uuid, transactionId: reserved.transactionId };
}

const refunds = (transactionId: string) =>
  prisma.transaction.count({
    where: { type: TransactionType.DEPOSIT, txHash: `refund:${transactionId}` },
  });

describe('Cryptomus payout webhook', () => {
  it('closes the ledger row on a paid payout, so a later failure cannot refund it', async () => {
    const p = await dispatchedPayout();

    expect((await sendPayout(p.uuid, 'paid')).statusCode).toBe(200);
    const row = await prisma.transaction.findUniqueOrThrow({ where: { id: p.transactionId } });
    expect(row.status).toBe('COMPLETED');

    expect((await sendPayout(p.uuid, 'fail')).statusCode).toBe(200);
    expect(await refunds(p.transactionId)).toBe(0);
    expect(await balanceOf(p.userId)).toBe('70.00');
    const wd = await prisma.withdrawal.findUniqueOrThrow({ where: { paymentId: p.uuid } });
    expect(wd.status).toBe('PAID');
  });

  it('refunds a failed payout exactly once and ignores a later paid event', async () => {
    const p = await dispatchedPayout();

    expect((await sendPayout(p.uuid, 'fail')).statusCode).toBe(200);
    expect((await sendPayout(p.uuid, 'fail')).statusCode).toBe(200);
    expect(await refunds(p.transactionId)).toBe(1);
    expect(await balanceOf(p.userId)).toBe('100.00');

    expect((await sendPayout(p.uuid, 'paid')).statusCode).toBe(200);
    const wd = await prisma.withdrawal.findUniqueOrThrow({ where: { paymentId: p.uuid } });
    expect(wd.status).toBe('FAILED');
  });

  it('records an in-flight status without settling or refunding', async () => {
    const p = await dispatchedPayout();

    expect((await sendPayout(p.uuid, 'process')).statusCode).toBe(200);
    const row = await prisma.transaction.findUniqueOrThrow({ where: { id: p.transactionId } });
    expect(row.status).toBe('PENDING');
    expect(await refunds(p.transactionId)).toBe(0);
  });
});
