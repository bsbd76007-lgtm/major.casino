import { describe, it, expect, afterAll, beforeEach } from 'vitest';
import { Prisma, Role, TransactionType } from '@prisma/client';

import { prisma } from '../config/prisma';
import {
  FRIDAY_BONUS,
  FridayBonusError,
  claimFridayBonus,
  fridayWindow,
  quoteFridayBonus,
  resetFridayPauseCache,
} from '../services/fridayBonus.service';

const D = Prisma.Decimal;
// Friday 13 November 2026: the window opens 12:00 UTC and runs to Saturday 12:00.
const OPEN = new Date(Date.UTC(2026, 10, 13, 12, 30));
const IN_PERIOD = new Date(Date.UTC(2026, 10, 10, 9, 0)); // the Tuesday before
const BEFORE_PERIOD = new Date(Date.UTC(2026, 10, 1, 9, 0));

beforeEach(() => resetFridayPauseCache());
afterAll(async () => {
  await prisma.$disconnect();
});

async function player() {
  const user = await prisma.user.create({
    data: {
      email: `friday-${Math.random().toString(16).slice(2)}@test.local`,
      passwordHash: 'x',
      role: Role.USER,
      wallets: { create: { currency: 'USD', balance: new D('0') } },
    },
    select: { id: true, wallets: { select: { id: true } } },
  });
  return { userId: user.id, walletId: user.wallets[0].id };
}

async function deposit(userId: string, amount: string, at: Date) {
  await prisma.payment.create({
    data: {
      userId,
      amount: new D(amount),
      currency: 'USDT',
      status: 'PAID',
      paymentId: `fri-${Math.random()}`,
      transactionId: `fri-tx-${Math.random()}`,
      createdAt: at,
    },
  });
}

async function lose(walletId: string, amount: string, at = IN_PERIOD) {
  await prisma.transaction.create({
    data: { walletId, type: TransactionType.BET, amount: new D(amount), status: 'COMPLETED', createdAt: at },
  });
}

/** A regular: five early deposits that do not count, then `extra` this week. */
async function regular(extra: string[], lost: string) {
  const p = await player();
  for (let i = 0; i < 5; i++) await deposit(p.userId, '100', new Date(BEFORE_PERIOD.getTime() + i * 1000));
  for (const amount of extra) await deposit(p.userId, amount, IN_PERIOD);
  await lose(p.walletId, lost);
  return p;
}

const cash = async (walletId: string) =>
  (await prisma.wallet.findUniqueOrThrow({ where: { id: walletId } })).balance.toFixed(2);

describe('friday window', () => {
  it('opens Friday 12:00 UTC for 24 hours and counts the week before', () => {
    const w = fridayWindow(OPEN);
    expect(w.open).toBe(true);
    expect(w.opensAt.toISOString()).toBe('2026-11-13T12:00:00.000Z');
    expect(w.closesAt.toISOString()).toBe('2026-11-14T12:00:00.000Z');
    expect(w.periodStart.toISOString()).toBe('2026-11-06T12:00:00.000Z');
    expect(fridayWindow(new Date(Date.UTC(2026, 10, 14, 11, 59))).open).toBe(true);
    expect(fridayWindow(new Date(Date.UTC(2026, 10, 13, 11, 59))).open).toBe(false);
    const after = fridayWindow(new Date(Date.UTC(2026, 10, 14, 12, 0)));
    expect(after.open).toBe(false);
    expect(after.day).toBe('2026-11-20');
  });
});

describe('friday bonus amount', () => {
  it('ignores a player’s first five deposits', async () => {
    const p = await player();
    for (let i = 0; i < 5; i++) await deposit(p.userId, '200', IN_PERIOD);
    await lose(p.walletId, '1000');
    const q = await quoteFridayBonus(p.userId, OPEN);
    expect(q.depositsTotal).toBe(5);
    expect(q.amount).toBe('0.00');
  });

  it('pays 10% of this week’s deposits from the sixth on', async () => {
    const p = await regular(['300', '200'], '1000');
    const q = await quoteFridayBonus(p.userId, OPEN);
    expect(q.qualifyingDeposits).toBe('500.00');
    expect(q.amount).toBe('50.00');
  });

  it('never pays more than half of what the player lost that week (no cash gap)', async () => {
    const p = await regular(['1000'], '60');
    expect((await quoteFridayBonus(p.userId, OPEN)).amount).toBe('30.00');
  });

  it('pays nothing to a player who is up for the week', async () => {
    const p = await regular(['1000'], '100');
    await prisma.transaction.create({
      data: { walletId: p.walletId, type: TransactionType.WIN, amount: new D('400'), status: 'COMPLETED', createdAt: IN_PERIOD },
    });
    expect((await quoteFridayBonus(p.userId, OPEN)).amount).toBe('0.00');
  });

  it('is capped at $500 a week', async () => {
    const p = await regular(['20000'], '20000');
    expect((await quoteFridayBonus(p.userId, OPEN)).amount).toBe(FRIDAY_BONUS.weeklyCap + '.00');
  });

  it('counts only deposits and losses inside the week', async () => {
    const p = await regular([], '0');
    await deposit(p.userId, '1000', BEFORE_PERIOD);
    await lose(p.walletId, '1000', BEFORE_PERIOD);
    expect((await quoteFridayBonus(p.userId, OPEN)).amount).toBe('0.00');
  });
});

describe('claiming', () => {
  it('pays cash with no wagering, once per Friday', async () => {
    const p = await regular(['500'], '1000');
    const result = await claimFridayBonus(p.userId, OPEN);
    expect(result.amount).toBe('50.00');
    expect(await cash(p.walletId)).toBe('50.00');
    const row = await prisma.transaction.findFirstOrThrow({
      where: { walletId: p.walletId, type: TransactionType.WEEKLY_BONUS },
    });
    expect(row.status).toBe('COMPLETED');
    await expect(claimFridayBonus(p.userId, OPEN)).rejects.toMatchObject({ code: 'already_claimed' });
    expect((await quoteFridayBonus(p.userId, OPEN)).claimed).toBe(true);
  });

  it('cannot be double-claimed by simultaneous requests', async () => {
    const p = await regular(['500'], '1000');
    const results = await Promise.allSettled([1, 2, 3, 4].map(() => claimFridayBonus(p.userId, OPEN)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await cash(p.walletId)).toBe('50.00');
  });

  it('refuses outside the Friday window and when there is nothing to claim', async () => {
    const p = await regular(['500'], '1000');
    await expect(claimFridayBonus(p.userId, new Date(Date.UTC(2026, 10, 12, 18)))).rejects.toMatchObject({
      code: 'not_open',
    });
    const none = await regular([], '0');
    await expect(claimFridayBonus(none.userId, OPEN)).rejects.toBeInstanceOf(FridayBonusError);
  });

  it('pauses while the cash reserve is in the danger zone', async () => {
    const p = await regular(['500'], '1000');
    const previous = await prisma.platformConfig.findUnique({ where: { id: 'singleton' } });
    await prisma.platformConfig.upsert({
      where: { id: 'singleton' },
      update: { cashReserve: new D('0.01') },
      create: { id: 'singleton', cashReserve: new D('0.01') },
    });
    try {
      await expect(claimFridayBonus(p.userId, OPEN)).rejects.toMatchObject({ code: 'paused' });
    } finally {
      await prisma.platformConfig.update({
        where: { id: 'singleton' },
        data: { cashReserve: previous?.cashReserve ?? new D(0) },
      });
      resetFridayPauseCache();
    }
  });
});
