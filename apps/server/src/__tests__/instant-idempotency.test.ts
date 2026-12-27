import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';

import { prisma } from '../config/prisma';
import { getBalance } from '../services/ledger.service';
import { connect, seedPlayer, startServer, type Frame } from './helpers/socket';

// The idempotency key on instant bets, driven through Dice over the real
// socket and ledger: the stake leaves once per bet click however many times
// the click is sent, and the server-side limits hold.

let app: FastifyInstance;
let port: number;

beforeAll(async () => {
  ({ app, port } = await startServer());
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const isResult = (f: Frame) => f.type === 'GAME_RESULT' && f.data.gameType === 'DICE';
const isError = (f: Frame) => f.type === 'ERROR';
const D = (v: string | number) => new Prisma.Decimal(v);
const params = { target: 50, direction: 'OVER' };

describe('instant bets with an idempotency key', () => {
  it('debits the stake, credits the win and records the key on the round', async () => {
    const userId = await seedPlayer('100');
    const p = await connect(port, userId, 'DICE');
    const key = randomUUID();
    p.send('BET', { amount: '1.00', currency: 'USD', idempotencyKey: key, params });
    const result = await p.next(isResult);

    const payout = D(String(result.data.payout));
    expect(await getBalance(userId)).toBe(D(99).plus(payout).toString());
    expect(result.data.idempotencyKey).toBe(key);
    expect(result.data).not.toHaveProperty('serverSeed');
    const session = await prisma.gameSession.findFirstOrThrow({ where: { userId } });
    expect(session.idempotencyKey).toBe(key);
    p.ws.close();
  });

  it('replays a repeated key instead of betting twice', async () => {
    const userId = await seedPlayer('100');
    const p = await connect(port, userId, 'DICE');
    const key = randomUUID();
    p.send('BET', { amount: '2.00', currency: 'USD', idempotencyKey: key, params });
    const first = await p.next(isResult);
    const after = await getBalance(userId);

    p.send('BET', { amount: '2.00', currency: 'USD', idempotencyKey: key, params });
    const second = await p.next(isResult);
    expect(second.data.replayed).toBe(true);
    expect(second.data.sessionId).toBe(first.data.sessionId);
    expect(second.data.payout).toBe(first.data.payout);
    expect(await getBalance(userId)).toBe(after);
    expect(await prisma.gameSession.count({ where: { userId } })).toBe(1);
    expect(await prisma.transaction.count({ where: { wallet: { userId }, type: 'BET' } })).toBe(1);
    p.ws.close();
  });

  it('settles one round when two copies of a click race', async () => {
    const userId = await seedPlayer('100');
    const a = await connect(port, userId, 'DICE');
    const b = await connect(port, userId, 'DICE');
    const key = randomUUID();
    a.send('BET', { amount: '5.00', currency: 'USD', idempotencyKey: key, params });
    b.send('BET', { amount: '5.00', currency: 'USD', idempotencyKey: key, params });
    const [ra, rb] = await Promise.all([a.next(isResult, 8000), b.next(isResult, 8000)]);

    expect(ra.data.sessionId).toBe(rb.data.sessionId);
    expect(await prisma.gameSession.count({ where: { userId } })).toBe(1);
    expect(await prisma.transaction.count({ where: { wallet: { userId }, type: 'BET' } })).toBe(1);
    expect(await getBalance(userId)).toBe(D(95).plus(D(String(ra.data.payout))).toString());
    a.ws.close();
    b.ws.close();
  });

  it('places a separate round for each new key', async () => {
    const userId = await seedPlayer('100');
    const p = await connect(port, userId, 'DICE');
    let expected = D(100);
    for (let i = 0; i < 3; i += 1) {
      p.send('BET', { amount: '1.00', currency: 'USD', idempotencyKey: randomUUID(), params });
      const r = await p.next(isResult);
      expected = expected.minus(1).plus(D(String(r.data.payout)));
    }
    expect(await prisma.gameSession.count({ where: { userId } })).toBe(3);
    expect(await getBalance(userId)).toBe(expected.toString());
    p.ws.close();
  });

  it('refuses a malformed key without taking the stake', async () => {
    const userId = await seedPlayer('100');
    const p = await connect(port, userId, 'DICE');
    p.send('BET', { amount: '1.00', currency: 'USD', idempotencyKey: 'no spaces allowed', params });
    expect((await p.next(isError)).data.code).toBe('BAD_REQUEST');
    expect(await getBalance(userId)).toBe('100');
    p.ws.close();
  });

  it('refuses a key that belongs to another game', async () => {
    const userId = await seedPlayer('100');
    const dice = await connect(port, userId, 'DICE');
    const key = randomUUID();
    dice.send('BET', { amount: '1.00', currency: 'USD', idempotencyKey: key, params });
    expect((await dice.next((f) => f.type === 'GAME_RESULT' || f.type === 'ERROR')).type).toBe('GAME_RESULT');
    const before = await getBalance(userId);
    const limbo = await connect(port, userId, 'LIMBO');
    limbo.send('BET', { amount: '1.00', currency: 'USD', idempotencyKey: key, params: { targetMultiplier: 2 } });
    expect((await limbo.next(isError)).data.code).toBe('BAD_REQUEST');
    expect(await getBalance(userId)).toBe(before);
    dice.ws.close();
    limbo.ws.close();
  });

  it('holds the min bet on the server and has no max bet', async () => {
    const userId = await seedPlayer('50000');
    const p = await connect(port, userId, 'DICE');
    p.send('BET', { amount: '0.01', currency: 'USD', idempotencyKey: randomUUID(), params });
    expect((await p.next(isError)).data.code).toBe('BET_LIMIT');
    expect(await getBalance(userId)).toBe('50000');
    expect(await prisma.gameSession.count({ where: { userId } })).toBe(0);
    // Above the old $10,000 cap: accepted and settled.
    p.send('BET', { amount: '20000.00', currency: 'USD', idempotencyKey: randomUUID(), params });
    const result = await p.next((f) => f.type === 'GAME_RESULT');
    expect(result.data.betAmount).toBe('20000.00');
    expect(await prisma.gameSession.count({ where: { userId } })).toBe(1);
    p.ws.close();
  });

  it('refuses a bet the balance cannot cover', async () => {
    const userId = await seedPlayer('0.50');
    const p = await connect(port, userId, 'DICE');
    p.send('BET', { amount: '1.00', currency: 'USD', idempotencyKey: randomUUID(), params });
    expect((await p.next(isError)).data.code).toBe('INSUFFICIENT_FUNDS');
    expect(await getBalance(userId)).toBe('0.5');
    p.ws.close();
  });
});
