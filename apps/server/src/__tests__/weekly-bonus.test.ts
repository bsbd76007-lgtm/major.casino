import { describe, it, expect, afterAll } from 'vitest';
import { Prisma, Role, TransactionType } from '@prisma/client';

import { prisma } from '../config/prisma';
import { processBet } from '../services/ledger.service';
import { BONUS_WAGER_MULTIPLIER, wageringRemaining } from '../services/depositBonus.service';
import { grantDay, grantWeeklyBonus } from '../services/weeklyBonus.service';

const d = (n: string) => new Prisma.Decimal(n);
// Friday 6 November 2026, after and before the 12:00 UTC grant time.
const FRIDAY = new Date(Date.UTC(2026, 10, 6, 12, 30));
const FRIDAY_MORNING = new Date(Date.UTC(2026, 10, 6, 11, 59));
const THURSDAY = new Date(Date.UTC(2026, 10, 5, 18, 0));

async function player(opts: { deposited: boolean; telegramId?: string; frozen?: boolean }) {
  const user = await prisma.user.create({
    data: {
      email: `weekly-${Math.random().toString(16).slice(2)}@test.local`,
      passwordHash: 'x',
      role: Role.USER,
      frozen: opts.frozen ?? false,
      telegramId: opts.telegramId,
      wallets: { create: { currency: 'USD', balance: d('100') } },
    },
    select: { id: true, wallets: { select: { id: true } } },
  });
  if (opts.deposited) {
    await prisma.payment.create({
      data: {
        userId: user.id,
        amount: d('100'),
        currency: 'USDT',
        status: 'PAID',
        paymentId: `test-${Math.random()}`,
        transactionId: `tx-${Math.random()}`,
      },
    });
  }
  return { userId: user.id, walletId: user.wallets[0].id };
}

const bonusOf = async (walletId: string) =>
  (await prisma.wallet.findUniqueOrThrow({ where: { id: walletId } })).bonusBalance.toString();

afterAll(async () => {
  await prisma.$disconnect();
});

describe('weekly bonus', () => {
  it('runs only on Friday from 12:00 UTC', () => {
    expect(grantDay(FRIDAY)).toBe('2026-11-06');
    expect(grantDay(FRIDAY_MORNING)).toBeNull();
    expect(grantDay(THURSDAY)).toBeNull();
  });

  it('credits $5 bonus money to depositors once per Friday, and messages them', async () => {
    const tg = `tg-${Math.random().toString(16).slice(2)}`;
    const depositor = await player({ deposited: true, telegramId: tg });
    const sent: string[] = [];
    const notify = async (chatId: string) => {
      sent.push(chatId);
      return true;
    };

    const first = await grantWeeklyBonus(FRIDAY, { notify });
    expect(first?.userIds).toContain(depositor.userId);
    const second = await grantWeeklyBonus(FRIDAY, { notify });
    expect(second?.userIds).not.toContain(depositor.userId);

    expect(await bonusOf(depositor.walletId)).toBe('5');
    expect(sent.filter((id) => id === tg)).toHaveLength(1);
    const rows = await prisma.transaction.findMany({
      where: { walletId: depositor.walletId, type: TransactionType.WEEKLY_BONUS },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('PENDING');
  });

  it('skips players who never deposited, and frozen accounts', async () => {
    const never = await player({ deposited: false });
    const frozen = await player({ deposited: true, frozen: true });
    const result = await grantWeeklyBonus(FRIDAY, { notify: async () => true });
    expect(result?.userIds).not.toContain(never.userId);
    expect(result?.userIds).not.toContain(frozen.userId);
    expect(await bonusOf(never.walletId)).toBe('0');
    expect(await bonusOf(frozen.walletId)).toBe('0');
  });

  it('does nothing outside the grant window', async () => {
    expect(await grantWeeklyBonus(THURSDAY, { notify: async () => true })).toBeNull();
  });
});

describe('stacked bonuses', () => {
  it('adds a new bonus to the requirement instead of replacing it', async () => {
    const p = await player({ deposited: true });
    await prisma.wallet.update({ where: { id: p.walletId }, data: { bonusBalance: d('100') } });
    await prisma.transaction.create({
      data: {
        walletId: p.walletId,
        type: TransactionType.DEPOSIT_BONUS,
        amount: d('100'),
        status: 'PENDING',
        txHash: `deposit-bonus:test-${Math.random()}`,
      },
    });
    await grantWeeklyBonus(FRIDAY, { notify: async () => true });

    // $105 of bonuses needs 20× $105, not 20× the newest $5.
    expect((await wageringRemaining(p.userId)).toFixed(2)).toBe(
      (105 * BONUS_WAGER_MULTIPLIER).toFixed(2)
    );
    await processBet({ userId: p.userId, amount: String(5 * BONUS_WAGER_MULTIPLIER), gameType: 'DICE' });
    expect(await bonusOf(p.walletId)).not.toBe('0');
  });
});
