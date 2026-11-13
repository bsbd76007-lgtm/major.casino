import { describe, it, expect, afterAll } from 'vitest';
import { Prisma, Role, TransactionType } from '@prisma/client';

import { prisma } from '../config/prisma';
import {
  AccountFrozenError,
  InsufficientFundsError,
  processBet,
  processWin,
  settleInstantRound,
} from '../services/ledger.service';
import { getActiveSeed } from '../services/provableFair.service';

const D = Prisma.Decimal;

afterAll(async () => {
  await prisma.$disconnect();
});

interface Wallet {
  cash: string;
  bonus: string;
  /** A pending deposit bonus of this size, granted before any bet. */
  pendingBonus?: string;
  /** Bets already wagered toward that bonus. */
  wageredSoFar?: string;
}

async function makePlayer(w: Wallet) {
  const user = await prisma.user.create({
    data: {
      email: `round-${Math.random().toString(16).slice(2)}@test.local`,
      passwordHash: 'x',
      role: Role.USER,
      wallets: {
        create: { currency: 'USD', balance: new D(w.cash), bonusBalance: new D(w.bonus) },
      },
    },
    select: { id: true, wallets: { select: { id: true } } },
  });
  const walletId = user.wallets[0].id;
  const grantedAt = new Date(Date.now() - 60_000);
  if (w.pendingBonus) {
    await prisma.transaction.create({
      data: {
        walletId,
        type: TransactionType.DEPOSIT_BONUS,
        amount: new D(w.pendingBonus),
        status: 'PENDING',
        createdAt: grantedAt,
      },
    });
  }
  if (w.wageredSoFar) {
    await prisma.transaction.create({
      data: {
        walletId,
        type: TransactionType.BET,
        amount: new D(w.wageredSoFar),
        status: 'COMPLETED',
        createdAt: new Date(grantedAt.getTime() + 1000),
      },
    });
  }
  return { userId: user.id, walletId };
}

async function stateOf(walletId: string) {
  const wallet = await prisma.wallet.findUniqueOrThrow({ where: { id: walletId } });
  const rows = await prisma.transaction.findMany({
    where: { walletId },
    select: { type: true, amount: true, bonusAmount: true, status: true },
  });
  const sum = (type: TransactionType) =>
    rows.filter((r) => r.type === type).reduce((s, r) => s.plus(r.amount), new D(0)).toFixed(8);
  return {
    balance: wallet.balance.toFixed(8),
    bonusBalance: wallet.bonusBalance.toFixed(8),
    bets: sum(TransactionType.BET),
    wins: sum(TransactionType.WIN),
    winBonusShare: rows
      .filter((r) => r.type === TransactionType.WIN)
      .reduce((s, r) => s.plus(r.bonusAmount), new D(0))
      .toFixed(8),
    pendingBonuses: rows.filter((r) => r.status === 'PENDING').length,
  };
}

// The reference: the previous three-step path for the same stake and payout.
async function legacyRound(userId: string, stake: string, payout: string) {
  const bet = await processBet({ userId, amount: stake, gameType: 'DICE' });
  if (new D(payout).gt(0)) {
    await processWin({ userId, betId: bet.transactionId, payoutAmount: payout });
  }
}

async function newRound(userId: string, stake: string, payout: string) {
  return settleInstantRound({
    userId,
    gameType: 'DICE',
    charged: stake,
    play: () => ({ multiplier: new D(payout).gt(0) ? 2 : 0, resultData: { test: true } }),
    payoutFor: async () => payout,
    resultData: (round) => round.resultData,
  });
}

const SCENARIOS: Array<{ name: string; wallet: Wallet; stake: string; payout: string }> = [
  { name: 'cash only, loss', wallet: { cash: '100', bonus: '0' }, stake: '10', payout: '0' },
  { name: 'cash only, win', wallet: { cash: '100', bonus: '0' }, stake: '10', payout: '19.8' },
  {
    name: 'cash + pending bonus, stake within cash, win',
    wallet: { cash: '50', bonus: '30', pendingBonus: '30' },
    stake: '10',
    payout: '25',
  },
  {
    name: 'stake partly from bonus while it is pending, win splits back',
    wallet: { cash: '4', bonus: '30', pendingBonus: '30' },
    stake: '10',
    payout: '25',
  },
  {
    name: 'stake partly from bonus, loss',
    wallet: { cash: '4', bonus: '30', pendingBonus: '30' },
    stake: '10',
    payout: '0',
  },
  {
    name: 'this bet completes the wagering: bonus converts, win is all cash',
    wallet: { cash: '4', bonus: '30', pendingBonus: '30', wageredSoFar: '595' },
    stake: '10',
    payout: '25',
  },
  {
    name: 'this bet completes the wagering, loss',
    wallet: { cash: '4', bonus: '30', pendingBonus: '30', wageredSoFar: '595' },
    stake: '10',
    payout: '0',
  },
];

describe('settleInstantRound matches the previous bet + win path exactly', () => {
  for (const s of SCENARIOS) {
    it(s.name, async () => {
      const a = await makePlayer(s.wallet);
      const b = await makePlayer(s.wallet);
      await legacyRound(a.userId, s.stake, s.payout);
      await newRound(b.userId, s.stake, s.payout);
      expect(await stateOf(b.walletId)).toEqual(await stateOf(a.walletId));
    });
  }
});

describe('settleInstantRound', () => {
  it('records the session and consumes exactly one nonce', async () => {
    const p = await makePlayer({ cash: '100', bonus: '0' });
    const before = (await getActiveSeed(p.userId)).nonce;
    const r = await newRound(p.userId, '5', '9.9');
    expect(r.seed.nonce).toBe(before);
    expect((await getActiveSeed(p.userId)).nonce).toBe(before + 1);
    const session = await prisma.gameSession.findUniqueOrThrow({ where: { id: r.sessionId } });
    expect(session.betAmount.toFixed(2)).toBe('5.00');
    expect(session.payout.toFixed(2)).toBe('9.90');
    expect(r.balance).toBe('104.9');
    expect(await prisma.transaction.count({ where: { txHash: `win:${r.betId}` } })).toBe(1);
  });

  it('refuses a bet it cannot cover without spending a nonce or touching the wallet', async () => {
    const p = await makePlayer({ cash: '3', bonus: '1' });
    const before = (await getActiveSeed(p.userId)).nonce;
    await expect(newRound(p.userId, '5', '0')).rejects.toBeInstanceOf(InsufficientFundsError);
    expect((await getActiveSeed(p.userId)).nonce).toBe(before);
    expect((await stateOf(p.walletId)).balance).toBe('3.00000000');
  });

  it('refuses a frozen account', async () => {
    const p = await makePlayer({ cash: '100', bonus: '0' });
    await prisma.user.update({ where: { id: p.userId }, data: { frozen: true } });
    await expect(newRound(p.userId, '5', '0')).rejects.toBeInstanceOf(AccountFrozenError);
    expect((await stateOf(p.walletId)).balance).toBe('100.00000000');
  });

  it('rolls the whole round back if recording it fails — no debit without a session', async () => {
    const p = await makePlayer({ cash: '100', bonus: '0' });
    await expect(
      settleInstantRound({
        userId: p.userId,
        gameType: 'NOT_A_GAME',
        charged: '5',
        play: () => ({ multiplier: 0 }),
        payoutFor: async () => '0',
        resultData: () => ({}),
      })
    ).rejects.toThrow();
    const state = await stateOf(p.walletId);
    expect(state.balance).toBe('100.00000000');
    expect(state.bets).toBe('0.00000000');
  });

  it('serialises concurrent bets on one wallet without overspending', async () => {
    const p = await makePlayer({ cash: '10', bonus: '0' });
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, () => newRound(p.userId, '3', '0'))
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    expect((await stateOf(p.walletId)).balance).toBe('1.00000000');
  });
});
