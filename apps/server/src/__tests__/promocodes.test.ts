import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import { Prisma } from '@prisma/client';

import { buildApp } from '../index';
import { config } from '../config';
import { prisma } from '../config/prisma';
import { getBalance } from '../services/ledger.service';
import { PromoError, redeemPromoCode } from '../services/promoCode.service';
import { seedPlayer } from './helpers/socket';

const D = Prisma.Decimal;
let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp({ logger: false });
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const unique = () => `T${Math.random().toString(36).slice(2, 12).toUpperCase()}`;

async function makeCode(rankBonuses: Record<string, string>, extra: Partial<Prisma.PromoCodeCreateInput> = {}) {
  const code = unique();
  await prisma.promoCode.create({ data: { code, amount: new D(0), rankBonuses, ...extra } });
  return code;
}

async function wager(userId: string, amount: string) {
  await prisma.gameSession.create({
    data: {
      userId,
      gameType: 'DICE',
      betAmount: new D(amount),
      payout: new D(0),
      multiplier: 0,
      serverSeed: 's',
      clientSeed: 'c',
      nonce: 0,
      resultData: {},
    },
  });
}

const revshare = async (id: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { id }, select: { revSharePercentage: true } })).revSharePercentage.toFixed(2);

const failure = (code: string) => expect.objectContaining({ code, name: 'PromoError' });

describe('rank-based promo codes', () => {
  it('pays each rank its own bonus and no cash', async () => {
    const code = await makeCode({ Unranked: '2', Gold: '5' });
    const unranked = await seedPlayer('100');
    const gold = await seedPlayer('100');
    await wager(gold, '30000');

    expect(await redeemPromoCode({ userId: unranked, code })).toMatchObject({ tier: 'Unranked', granted: '2.00', revSharePercentage: '52.00' });
    expect(await redeemPromoCode({ userId: gold, code: code.toLowerCase() })).toMatchObject({ tier: 'Gold', granted: '5.00', revSharePercentage: '55.00' });
    expect((await getBalance(gold, 'USD')).toString()).toBe('100');
  });

  it('refuses a rank the code does not list', async () => {
    const code = await makeCode({ Gold: '5' });
    const userId = await seedPlayer('0');
    await expect(redeemPromoCode({ userId, code })).rejects.toEqual(failure('rank_not_eligible'));
    expect(await revshare(userId)).toBe('50.00');
  });

  it('works once per player, even when sent twice at once', async () => {
    const code = await makeCode({ Unranked: '3' });
    const userId = await seedPlayer('0');
    const results = await Promise.allSettled([redeemPromoCode({ userId, code }), redeemPromoCode({ userId, code })]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await revshare(userId)).toBe('53.00');
    await expect(redeemPromoCode({ userId, code })).rejects.toBeInstanceOf(PromoError);
  });

  it('never stacks past the cap and keeps a code unspent at the cap', async () => {
    const first = await makeCode({ Unranked: '18' });
    const second = await makeCode({ Unranked: '10' });
    const third = await makeCode({ Unranked: '1' });
    const userId = await seedPlayer('0');
    await redeemPromoCode({ userId, code: first });
    expect(await redeemPromoCode({ userId, code: second })).toMatchObject({ granted: '2.00', revSharePercentage: '70.00' });
    await expect(redeemPromoCode({ userId, code: third })).rejects.toEqual(failure('at_cap'));
    const row = await prisma.promoCode.findUniqueOrThrow({ where: { code: third } });
    expect(row.redemptionCount).toBe(0);
  });

  it('respects the redemption limit, expiry and the off switch', async () => {
    const limited = await makeCode({ Unranked: '1' }, { maxRedemptions: 1 });
    await redeemPromoCode({ userId: await seedPlayer('0'), code: limited });
    await expect(redeemPromoCode({ userId: await seedPlayer('0'), code: limited })).rejects.toEqual(failure('exhausted'));

    const old = await makeCode({ Unranked: '1' }, { expiresAt: new Date(Date.now() - 1000) });
    await expect(redeemPromoCode({ userId: await seedPlayer('0'), code: old })).rejects.toEqual(failure('expired'));

    const off = await makeCode({ Unranked: '1' }, { active: false });
    await expect(redeemPromoCode({ userId: await seedPlayer('0'), code: off })).rejects.toEqual(failure('invalid_code'));
  });

  it('redeems over HTTP for a signed-in player only, and admin routes stay closed', async () => {
    const code = await makeCode({ Unranked: '4' });
    const userId = await seedPlayer('0');
    const url = '/api/referrals/promocode';

    expect((await app.inject({ method: 'POST', url, payload: { code } })).statusCode).toBe(401);

    const token = jwt.sign({ userId, role: 'USER', tv: 0 }, config.jwtSecret, { expiresIn: '5m' });
    const headers = { authorization: `Bearer ${token}` };
    const ok = await app.inject({ method: 'POST', url, headers, payload: { code } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ granted: '4.00', revSharePercentage: '54.00' });

    const again = await app.inject({ method: 'POST', url, headers, payload: { code } });
    expect(again.statusCode).toBe(409);
    expect(again.json().error).toBe('already_used');

    for (const res of [
      await app.inject({ url: '/api/admin/promocodes', headers }),
      await app.inject({ method: 'POST', url: '/api/admin/promocodes', headers, payload: { code: 'NOPE', rankBonuses: { Gold: '50' } } }),
    ]) {
      expect(res.statusCode).toBeGreaterThanOrEqual(401);
      expect(res.statusCode).toBeLessThanOrEqual(403);
    }
  });
});
