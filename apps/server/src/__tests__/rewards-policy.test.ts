import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { Prisma, Role } from '@prisma/client';

import { buildApp } from '../index';
import { prisma } from '../config/prisma';
import { settleAffiliateReward } from '../services/ledger.service';
import { VIP_TIERS, tierFor } from '../services/bonus.service';
import { bonusFor, wageringRemaining } from '../services/depositBonus.service';
import { ticketsFor } from '../services/giveaway.service';
import { WithdrawalBelowMinimumError, createWithdrawal } from '../services/payment.service';

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp({ logger: false });
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

async function makeUser(referredById?: string) {
  const user = await prisma.user.create({
    data: {
      email: `policy-${Math.random().toString(16).slice(2)}@test.local`,
      passwordHash: 'x',
      role: Role.USER,
      referredById,
      wallets: { create: { currency: 'USD', balance: new Prisma.Decimal('100') } },
    },
    select: { id: true, revSharePercentage: true },
  });
  return user;
}

describe('referral commission', () => {
  it('defaults new accounts to 50%', async () => {
    const u = await makeUser();
    expect(u.revSharePercentage.toString()).toBe('50');
  });

  it('pays a share of the house edge — even on a bet the player won', async () => {
    const referrer = await makeUser();
    const player = await makeUser(referrer.id);

    const won = await settleAffiliateReward({
      gameType: 'DICE',
      userId: player.id,
      betId: `bet-${Math.random()}`,
      stake: '100',
      payout: '198',
    });
    expect(won?.amount).toBe('4.00000000');

    const lost = await settleAffiliateReward({
      gameType: 'DICE',
      userId: player.id,
      betId: `bet-${Math.random()}`,
      stake: '100',
      payout: '0',
    });
    expect(lost?.amount).toBe('4.00000000');
  });

  it('uses 1/37 for roulette, whose edge is structural', async () => {
    const referrer = await makeUser();
    const player = await makeUser(referrer.id);
    const r = await settleAffiliateReward({
      gameType: 'ROULETTE',
      userId: player.id,
      betId: `bet-${Math.random()}`,
      stake: '37',
    });
    expect(r?.amount).toBe('0.50000000');
  });
});

describe('free money', () => {
  it('has no endpoints left that pay out free rewards', async () => {
    for (const url of [
      '/api/rewards/wheel/spin',
      '/api/rewards/tasks/claim',
      '/api/rewards/promocode',
      '/api/raffles/claim',
      '/api/bonus/spin',
      '/api/vip/daily-wheel',
    ]) {
      const res = await app.inject({ method: 'POST', url, payload: {} });
      expect(res.statusCode, url).toBe(404);
    }
  });
});

describe('VIP ladder', () => {
  it('tops out at $375,000, each step harder than the last, and pays at most 7%', () => {
    expect(tierFor(new Prisma.Decimal(749)).name).toBe('Unranked');
    expect(tierFor(new Prisma.Decimal(750)).name).toBe('Iron');
    expect(tierFor(new Prisma.Decimal(3_750)).name).toBe('Bronze');
    expect(tierFor(new Prisma.Decimal(75_000)).name).toBe('Diamond');
    expect(tierFor(new Prisma.Decimal(374_999)).name).toBe('Elite');
    expect(tierFor(new Prisma.Decimal(375_000)).name).toBe('Legend');
    expect(Number(VIP_TIERS[VIP_TIERS.length - 1].threshold)).toBe(375_000);
    const gaps = VIP_TIERS.slice(1).map((t, i) => Number(t.threshold) - Number(VIP_TIERS[i].threshold));
    for (let i = 1; i < gaps.length; i += 1) expect(gaps[i]).toBeGreaterThan(gaps[i - 1]);
    expect(Math.max(...VIP_TIERS.map((t) => t.rakeback))).toBe(0.07);
  });
});

describe('deposit bonuses', () => {
  it('pays 150%, 5% and 3% on the first three deposits, capped, and nothing after', async () => {
    const bonus = async (prior: number, amount: string) =>
      (await bonusFor(prisma, prior, new Prisma.Decimal(amount)))?.toFixed(2) ?? null;
    expect(await bonus(0, '50')).toBe('75.00');
    expect(await bonus(1, '100')).toBe('5.00');
    expect(await bonus(2, '100')).toBe('3.00');
    expect(await bonus(3, '100')).toBeNull();
    expect(await bonus(0, '100000')).toBe('100.00');
  });

  it('credits the bonus as bonus money, never as withdrawable cash', async () => {
    const u = await makeUser();
    const wallet = await prisma.wallet.findFirstOrThrow({ where: { userId: u.id } });
    await prisma.transaction.create({
      data: {
        walletId: wallet.id,
        type: 'DEPOSIT_BONUS',
        amount: new Prisma.Decimal('7'),
        status: 'PENDING',
        txHash: `deposit-bonus:test-${Math.random()}`,
      },
    });
    expect((await wageringRemaining(u.id)).toFixed(2)).toBe('140.00');
  });
});

describe('giveaway tickets', () => {
  it('earns one ticket per full $100 wagered', () => {
    const d = (n: string) => new Prisma.Decimal(n);
    expect(ticketsFor(d('0'))).toBe(0);
    expect(ticketsFor(d('99.99'))).toBe(0);
    expect(ticketsFor(d('100'))).toBe(1);
    expect(ticketsFor(d('1250.5'))).toBe(12);
  });
});

describe('withdrawal minimum', () => {
  it('refuses anything under $10, whatever the coin', async () => {
    const u = await makeUser();
    for (const currency of ['USDT', 'BTC', 'ETH'] as const) {
      await expect(
        createWithdrawal({ userId: u.id, amount: '9.99', currency, address: 'x'.repeat(34) })
      ).rejects.toBeInstanceOf(WithdrawalBelowMinimumError);
    }
  });
});
