import { describe, it, expect, afterAll } from 'vitest';
import { Prisma, Role, TransactionType } from '@prisma/client';

import { prisma } from '../config/prisma';
import {
  getBalance,
  InsufficientFundsError,
  processBet,
  processWin,
  requestWithdrawal,
  settleAffiliateReward,
} from '../services/ledger.service';
import { BONUS_WAGER_MULTIPLIER, wageringRemaining } from '../services/depositBonus.service';
import { coverageStatus } from '../services/liquidity.service';

const d = (n: string) => new Prisma.Decimal(n);

/** A player holding `cash`, plus an active (PENDING) deposit bonus of `bonus`. */
async function seed(cash: string, bonus: string, referredById?: string) {
  const user = await prisma.user.create({
    data: {
      email: `bonus-${Math.random().toString(16).slice(2)}@test.local`,
      passwordHash: 'x',
      role: Role.USER,
      referredById,
      wallets: { create: { currency: 'USD', balance: d(cash), bonusBalance: d(bonus) } },
    },
    select: { id: true, wallets: { select: { id: true } } },
  });
  const walletId = user.wallets[0].id;
  if (d(bonus).gt(0)) {
    await prisma.transaction.create({
      data: {
        walletId,
        type: TransactionType.DEPOSIT_BONUS,
        amount: d(bonus),
        status: 'PENDING',
        txHash: `deposit-bonus:test-${Math.random()}`,
      },
    });
  }
  return { userId: user.id, walletId };
}

const wallet = (walletId: string) =>
  prisma.wallet.findUniqueOrThrow({
    where: { id: walletId },
    select: { balance: true, bonusBalance: true },
  });

afterAll(async () => {
  await prisma.$disconnect();
});

describe('bonus balance', () => {
  it('reports cash plus bonus as the playable balance', async () => {
    const { userId } = await seed('10', '50');
    expect(await getBalance(userId)).toBe('60');
  });

  it('pays a bet from cash first and bonus money only for the rest', async () => {
    const { userId, walletId } = await seed('10', '50');
    const bet = await processBet({ userId, amount: '30', gameType: 'DICE' });
    expect(bet.balance).toBe('30');
    const w = await wallet(walletId);
    expect(w.balance.toString()).toBe('0');
    expect(w.bonusBalance.toString()).toBe('30');
    const row = await prisma.transaction.findUniqueOrThrow({ where: { id: bet.transactionId } });
    expect(row.bonusAmount.toString()).toBe('20');
  });

  it('refuses a bet larger than cash and bonus together', async () => {
    const { userId, walletId } = await seed('10', '50');
    await expect(
      processBet({ userId, amount: '60.00000001', gameType: 'DICE' })
    ).rejects.toBeInstanceOf(InsufficientFundsError);
    const w = await wallet(walletId);
    expect(w.balance.toString()).toBe('10');
    expect(w.bonusBalance.toString()).toBe('50');
  });

  it('returns a win to cash and bonus in the proportion the stake came from', async () => {
    const { userId, walletId } = await seed('10', '50');
    const bet = await processBet({ userId, amount: '30', gameType: 'DICE' });
    await processWin({ userId, betId: bet.transactionId, payoutAmount: '60' });
    const w = await wallet(walletId);
    expect(w.balance.toString()).toBe('20');
    expect(w.bonusBalance.toString()).toBe('70');
  });

  it('never lets bonus money be withdrawn, but always lets cash be', async () => {
    const { userId, walletId } = await seed('30', '100');
    await expect(
      requestWithdrawal({ userId, amount: '30.01', currency: 'USD' })
    ).rejects.toBeInstanceOf(InsufficientFundsError);
    await requestWithdrawal({ userId, amount: '30', currency: 'USD' });
    const w = await wallet(walletId);
    expect(w.balance.toString()).toBe('0');
    expect(w.bonusBalance.toString()).toBe('100');
  });

  it(`turns the bonus into cash once ${BONUS_WAGER_MULTIPLIER}× it has been wagered`, async () => {
    const { userId, walletId } = await seed('1000', '10');
    const required = 10 * BONUS_WAGER_MULTIPLIER;

    await processBet({ userId, amount: String(required - 1), gameType: 'DICE' });
    expect((await wageringRemaining(userId)).toFixed(2)).toBe('1.00');
    expect((await wallet(walletId)).bonusBalance.toString()).toBe('10');

    await processBet({ userId, amount: '1', gameType: 'DICE' });
    const w = await wallet(walletId);
    expect(w.bonusBalance.toString()).toBe('0');
    expect(w.balance.toString()).toBe(String(1000 - required + 10));
    expect((await wageringRemaining(userId)).toFixed(2)).toBe('0.00');
    const bonus = await prisma.transaction.findFirstOrThrow({
      where: { walletId, type: TransactionType.DEPOSIT_BONUS },
    });
    expect(bonus.status).toBe('COMPLETED');
  });

  it('pays the bonus share of a win as cash if the bonus converted mid-round', async () => {
    const { userId, walletId } = await seed('0', '10');
    const bet = await processBet({ userId, amount: '10', gameType: 'DICE' });
    await prisma.transaction.updateMany({
      where: { walletId, type: TransactionType.DEPOSIT_BONUS },
      data: { status: 'COMPLETED' },
    });
    await processWin({ userId, betId: bet.transactionId, payoutAmount: '20' });
    const w = await wallet(walletId);
    expect(w.balance.toString()).toBe('20');
    expect(w.bonusBalance.toString()).toBe('0');
  });
});

describe('bonus money never leaks into cash rewards', () => {
  it('pays partner commission on the cash share of a stake only', async () => {
    const referrer = await seed('0', '0');
    const allBonus = await seed('0', '100', referrer.userId);
    const betA = await processBet({ userId: allBonus.userId, amount: '100', gameType: 'DICE' });
    expect(
      await settleAffiliateReward({
        gameType: 'DICE',
        userId: allBonus.userId,
        betId: betA.transactionId,
        stake: '100',
      })
    ).toBeNull();

    const half = await seed('50', '50', referrer.userId);
    const betB = await processBet({ userId: half.userId, amount: '100', gameType: 'DICE' });
    const reward = await settleAffiliateReward({
      gameType: 'DICE',
      userId: half.userId,
      betId: betB.transactionId,
      stake: '100',
    });
    // $50 cash × 8% edge × 50% revshare.
    expect(reward?.amount).toBe('2.00000000');
  });
});

describe('liquidity coverage', () => {
  it('grades the reserve against what is owed', () => {
    expect(coverageStatus(null, d('0'))).toBe('unset');
    expect(coverageStatus(2, d('1000'))).toBe('ok');
    expect(coverageStatus(1.3, d('1000'))).toBe('watch');
    expect(coverageStatus(0.9, d('1000'))).toBe('danger');
    expect(coverageStatus(null, d('1000'))).toBe('ok');
  });
});
