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

const of = (type: string, game: string) => (f: Frame) => f.type === type && f.data.gameType === game;
const D = Prisma.Decimal;

describe('blackjack over the socket', () => {
  it('never reveals the hole card and settles through the ledger', async () => {
    for (let round = 0; round < 12; round += 1) {
      const userId = await seedPlayer('100');
      const p = await connect(port, userId, 'BLACKJACK');
      p.send('BET', { amount: '10.00', currency: 'USD' });
      const dealt = await p.next(of('BET_ACCEPTED', 'BLACKJACK'));
      expect(JSON.stringify(dealt.data)).not.toContain('deck');
      expect(dealt.data.dealer).toBeUndefined();
      p.send('STAND');
      const result = await p.next(of('GAME_RESULT', 'BLACKJACK'));
      const payout = new D(String(result.data.payout));
      expect((await getBalance(userId, 'USD')).toString()).toBe(new D(90).plus(payout).toString());
      p.ws.close();
    }
  });

  it('a double takes a second stake and pays on both', async () => {
    for (let round = 0; round < 12; round += 1) {
      const userId = await seedPlayer('100');
      const p = await connect(port, userId, 'BLACKJACK');
      p.send('BET', { amount: '10.00', currency: 'USD' });
      await p.next(of('BET_ACCEPTED', 'BLACKJACK'));
      p.send('DOUBLE');
      const f = await p.next((x) => of('GAME_RESULT', 'BLACKJACK')(x) || x.type === 'ERROR');
      if (f.type === 'ERROR' || f.data.betAmount === '10') { p.ws.close(); continue; }
      expect(f.data.betAmount).toBe('20');
      const payout = new D(String(f.data.payout));
      expect((await getBalance(userId, 'USD')).toString()).toBe(new D(80).plus(payout).toString());
      p.ws.close();
      return;
    }
    throw new Error('no doubled hand in 12 deals');
  });

  it('cannot move without a hand', async () => {
    const userId = await seedPlayer('100');
    const p = await connect(port, userId, 'BLACKJACK');
    p.send('HIT');
    const f = await p.next((x) => x.type === 'ERROR');
    expect(f.data.code).toBe('NO_ACTIVE_GAME');
    p.ws.close();
  });
});
