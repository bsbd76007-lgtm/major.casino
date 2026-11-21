import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { TransactionType } from '@prisma/client';

import { prisma } from '../config/prisma';
import { getBalance } from '../services/ledger.service';
import { connect, seedPlayer, startServer } from './helpers/socket';

// Settlement fails the way it did in production (a missing GameType value),
// so the round cannot be recorded.
vi.mock('../services/ledger.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/ledger.service')>();
  return {
    ...actual,
    settleRound: vi.fn(async () => {
      throw new Error('invalid input value for enum "GameType": "BLACKJACK"');
    }),
  };
});

let app: FastifyInstance;
let port: number;

beforeAll(async () => {
  ({ app, port } = await startServer());
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('blackjack never keeps a stake for a hand that did not finish', () => {
  it('refunds the stake and tells the player when settlement fails', async () => {
    const userId = await seedPlayer('100');
    const p = await connect(port, userId, 'BLACKJACK');
    p.send('BET', { amount: '10.00', currency: 'USD' });
    const first = await p.next((f) => f.type === 'BET_ACCEPTED' || f.type === 'ERROR');
    let refused = first.type === 'ERROR' ? first : null;
    if (!refused) {
      p.send('STAND');
      refused = await p.next((f) => f.type === 'ERROR');
    }
    expect(refused.data.code).toBe('ROUND_REFUNDED');
    expect((await getBalance(userId, 'USD')).toString()).toBe('100');

    const bets = await prisma.transaction.findMany({
      where: { wallet: { userId }, type: TransactionType.BET },
      select: { status: true },
    });
    expect(bets.map((b) => b.status)).toEqual(['CANCELED']);

    // The table is free again: a new hand can be dealt.
    p.send('BET', { amount: '10.00', currency: 'USD' });
    const again = await p.next((f) => f.type === 'BET_ACCEPTED' || f.type === 'ERROR');
    expect(again.data.code).not.toBe('GAME_IN_PROGRESS');
    p.ws.close();
  });
});
