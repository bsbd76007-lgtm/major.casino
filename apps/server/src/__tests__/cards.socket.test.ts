import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';

import { prisma } from '../config/prisma';
import { getBalance } from '../services/ledger.service';
import { connect, seedPlayer, startServer, type Frame } from './helpers/socket';

let app: FastifyInstance;
let port: number;

beforeAll(async () => {
  ({ app, port } = await startServer());
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const isResult = (game: string) => (f: Frame) => f.type === 'GAME_RESULT' && f.data.gameType === game;
const isError = (f: Frame) => f.type === 'ERROR';

const ROUNDS: Array<[string, Record<string, unknown>]> = [
  ['BACCARAT', { bet: 'BANKER' }],
  ['DRAGON_TIGER', { bet: 'DRAGON' }],
  ['ANDAR_BAHAR', { bet: 'ANDAR' }],
  ['THREE_CARD_POKER', {}],
  ['CARD_FLIP', { bet: { kind: 'COLOR', value: 'RED' } }],
];

describe('card games over the socket', () => {
  for (const [game, params] of ROUNDS) {
    it(`${game} settles stake and payout through the ledger`, async () => {
      const userId = await seedPlayer('100');
      const p = await connect(port, userId, game);
      p.send('BET', { amount: '10.00', currency: 'USD', params });
      const result = await p.next(isResult(game));
      const payout = new Prisma.Decimal(String(result.data.payout));
      const expected = new Prisma.Decimal(100).minus(10).plus(payout);
      expect((await getBalance(userId, 'USD')).toString()).toBe(expected.toString());
      expect(payout.toString()).toBe(
        new Prisma.Decimal(10).mul(Number(result.data.multiplier)).toString()
      );
      p.ws.close();
    });
  }

  it('refuses a malformed bet without taking the stake', async () => {
    const userId = await seedPlayer('100');
    const p = await connect(port, userId, 'BACCARAT');
    p.send('BET', { amount: '10.00', currency: 'USD', params: { bet: 'EVERYTHING' } });
    const error = await p.next(isError);
    expect(error.data.code).toBe('BAD_PARAMS');
    expect((await getBalance(userId, 'USD')).toString()).toBe('100');
    p.ws.close();
  });
});
