import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { calculateOutcome } from '@major/shared';

import { prisma } from '../config/prisma';
import { HOUSE_EDGE } from '../config/game.config';
import { getBalance } from '../services/ledger.service';
import { computeHighwayEnd } from '../engines/highway.engine';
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

describe('highway', () => {
  it('holds its RTP at any cash-out target', () => {
    const N = 200_000;
    for (const target of [1.5, 2, 5, 20]) {
      let returned = 0;
      for (let n = 0; n < N; n += 1) {
        const end = computeHighwayEnd({ serverSeed: 'hw', clientSeed: 'c', nonce: n, hashedServerSeed: '' });
        if (end > target) returned += target;
      }
      expect(Math.abs(returned / N - (1 - HOUSE_EDGE.HIGHWAY))).toBeLessThan(0.02 * Math.sqrt(target));
    }
    expect(calculateOutcome('a', 'b', 1)).toBeLessThan(1);
  });

  it('a collision forfeits the stake and pays nothing', async () => {
    const userId = await seedPlayer('100');
    const p = await connect(port, userId, 'HIGHWAY');
    p.send('BET', { amount: '10.00', currency: 'USD' });
    await p.next(of('BET_ACCEPTED', 'HIGHWAY'));
    p.send('COLLIDE');
    const result = await p.next(of('GAME_RESULT', 'HIGHWAY'));
    expect(result.data.win).toBe(false);
    expect(new D(String(result.data.payout)).isZero()).toBe(true);
    expect((await getBalance(userId, 'USD')).toString()).toBe(new D(90).toString());
    const session = await prisma.gameSession.findUniqueOrThrow({ where: { id: String(result.data.sessionId) } });
    expect(session.payout.isZero()).toBe(true);
    p.ws.close();
  });

  it('keeps the end point secret, pays a cash-out and refuses a second run', async () => {
    let cashed = false;
    for (let round = 0; round < 15 && !cashed; round += 1) {
      const userId = await seedPlayer('100');
      const p = await connect(port, userId, 'HIGHWAY');
      p.send('BET', { amount: '10.00', currency: 'USD' });
      const start = await p.next(of('BET_ACCEPTED', 'HIGHWAY'));
      expect(start.data.endAt).toBeUndefined();
      p.send('BET', { amount: '10.00', currency: 'USD' });
      const again = await p.next((x) => x.type === 'ERROR' || of('GAME_RESULT', 'HIGHWAY')(x));
      if (again.type === 'ERROR') expect(again.data.code).toBe('ROUND_IN_PROGRESS');
      await new Promise((r) => setTimeout(r, 120));
      p.send('CASHOUT');
      const f = await p.next((x) => x.type === 'ERROR' || of('GAME_RESULT', 'HIGHWAY')(x));
      if (f.type === 'GAME_RESULT' && f.data.win) {
        cashed = true;
        const payout = new D(String(f.data.payout));
        expect((await getBalance(userId, 'USD')).toString()).toBe(new D(90).plus(payout).toString());
      }
      p.ws.close();
    }
    expect(cashed).toBe(true);
  }, 20000);
});
