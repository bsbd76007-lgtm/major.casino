import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { playRound } from '@major/shared/beaver-dam';

import { prisma } from '../config/prisma';
import { getBalance } from '../services/ledger.service';
import { floatAt } from '../engines/provable';
import { connect, seedPlayer, startServer, type Frame } from './helpers/socket';

// Beaver Dam's money path over the real socket and ledger: one transaction
// per round, the stake leaves once per bet click however many times the
// click is sent, and the server-side limits hold.

let app: FastifyInstance;
let port: number;

beforeAll(async () => {
  ({ app, port } = await startServer());
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const isResult = (f: Frame) => f.type === 'GAME_RESULT' && f.data.gameType === 'BEAVER_DAM';
const isError = (f: Frame) => f.type === 'ERROR';
const D = (v: string | number) => new Prisma.Decimal(v);

describe('beaver dam over the socket', () => {
  it('debits the stake, credits the win and records the round in one go', async () => {
    const userId = await seedPlayer('100');
    const p = await connect(port, userId, 'BEAVER_DAM');
    const key = randomUUID();
    p.send('BET', { amount: '1.00', currency: 'USD', idempotencyKey: key });
    const result = await p.next(isResult);

    const payout = D(String(result.data.payout));
    expect(payout.toString()).toBe(D(1).mul(Number(result.data.multiplier)).toDecimalPlaces(8, Prisma.Decimal.ROUND_DOWN).toString());
    expect(await getBalance(userId)).toBe(D(99).plus(payout).toString());
    expect(result.data.balance).toBe(D(99).plus(payout).toString());
    expect(result.data.idempotencyKey).toBe(key);
    expect(result.data).not.toHaveProperty('serverSeed');

    const session = await prisma.gameSession.findFirstOrThrow({ where: { userId } });
    expect(session.gameType).toBe('BEAVER_DAM');
    expect(session.idempotencyKey).toBe(key);
    expect(session.payout.toString()).toBe(payout.toString());
    const data = session.resultData as { finalBoard: string[]; spins: unknown[] };
    expect(Array.isArray(data.finalBoard) && data.finalBoard.length >= 5).toBe(true);

    // The recorded seeds rebuild exactly the round that was paid.
    const replay = playRound((k) => floatAt(session.serverSeed, session.clientSeed, session.nonce, k));
    expect(replay.multiplier).toBe(session.multiplier);
    expect(replay.finalBoard).toEqual(data.finalBoard);
    p.ws.close();
  });

  it('replays a repeated key instead of betting twice', async () => {
    const userId = await seedPlayer('100');
    const p = await connect(port, userId, 'BEAVER_DAM');
    const key = randomUUID();
    p.send('BET', { amount: '2.00', currency: 'USD', idempotencyKey: key });
    const first = await p.next(isResult);
    const after = await getBalance(userId);

    p.send('BET', { amount: '2.00', currency: 'USD', idempotencyKey: key });
    const second = await p.next(isResult);
    expect(second.data.replayed).toBe(true);
    expect(second.data.sessionId).toBe(first.data.sessionId);
    expect(second.data.payout).toBe(first.data.payout);
    expect(second.data.resultData).toEqual(first.data.resultData);
    expect(await getBalance(userId)).toBe(after);
    expect(await prisma.gameSession.count({ where: { userId } })).toBe(1);
    expect(await prisma.transaction.count({ where: { wallet: { userId }, type: 'BET' } })).toBe(1);
    p.ws.close();
  });

  it('settles one round when two copies of a click race', async () => {
    const userId = await seedPlayer('100');
    const a = await connect(port, userId, 'BEAVER_DAM');
    const b = await connect(port, userId, 'BEAVER_DAM');
    const key = randomUUID();
    a.send('BET', { amount: '5.00', currency: 'USD', idempotencyKey: key });
    b.send('BET', { amount: '5.00', currency: 'USD', idempotencyKey: key });
    const [ra, rb] = await Promise.all([a.next(isResult, 8000), b.next(isResult, 8000)]);

    expect(ra.data.sessionId).toBe(rb.data.sessionId);
    expect(await prisma.gameSession.count({ where: { userId } })).toBe(1);
    expect(await prisma.transaction.count({ where: { wallet: { userId }, type: 'BET' } })).toBe(1);
    const payout = D(String(ra.data.payout));
    expect(await getBalance(userId)).toBe(D(95).plus(payout).toString());
    a.ws.close();
    b.ws.close();
  });

  it('places a separate round for each new key', async () => {
    const userId = await seedPlayer('100');
    const p = await connect(port, userId, 'BEAVER_DAM');
    let expected = D(100);
    for (let i = 0; i < 3; i += 1) {
      p.send('BET', { amount: '1.00', currency: 'USD', idempotencyKey: randomUUID() });
      const r = await p.next(isResult);
      expected = expected.minus(1).plus(D(String(r.data.payout)));
    }
    expect(await prisma.gameSession.count({ where: { userId } })).toBe(3);
    expect(await getBalance(userId)).toBe(expected.toString());
    p.ws.close();
  });

  it('refuses a malformed key without taking the stake', async () => {
    const userId = await seedPlayer('100');
    const p = await connect(port, userId, 'BEAVER_DAM');
    p.send('BET', { amount: '1.00', currency: 'USD', idempotencyKey: 'no spaces allowed' });
    expect((await p.next(isError)).data.code).toBe('BAD_REQUEST');
    expect(await getBalance(userId)).toBe('100');
    p.ws.close();
  });

  it('refuses a key that belongs to another game', async () => {
    const userId = await seedPlayer('100');
    const dice = await connect(port, userId, 'DICE');
    const key = randomUUID();
    dice.send('BET', { amount: '1.00', currency: 'USD', idempotencyKey: key, params: { target: 50, direction: 'OVER' } });
    expect((await dice.next((f) => f.type === 'GAME_RESULT' || f.type === 'ERROR')).type).toBe('GAME_RESULT');
    const before = await getBalance(userId);
    const p = await connect(port, userId, 'BEAVER_DAM');
    p.send('BET', { amount: '1.00', currency: 'USD', idempotencyKey: key });
    expect((await p.next(isError)).data.code).toBe('BAD_REQUEST');
    expect(await getBalance(userId)).toBe(before);
    dice.ws.close();
    p.ws.close();
  });

  it('holds the min and max bet on the server', async () => {
    const userId = await seedPlayer('50000');
    const p = await connect(port, userId, 'BEAVER_DAM');
    p.send('BET', { amount: '0.01', currency: 'USD', idempotencyKey: randomUUID() });
    expect((await p.next(isError)).data.code).toBe('BET_LIMIT');
    p.send('BET', { amount: '20000.00', currency: 'USD', idempotencyKey: randomUUID() });
    expect((await p.next(isError)).data.code).toBe('BET_LIMIT');
    expect(await getBalance(userId)).toBe('50000');
    expect(await prisma.gameSession.count({ where: { userId } })).toBe(0);
    p.ws.close();
  });

  it('refuses a bet the balance cannot cover', async () => {
    const userId = await seedPlayer('0.50');
    const p = await connect(port, userId, 'BEAVER_DAM');
    p.send('BET', { amount: '1.00', currency: 'USD', idempotencyKey: randomUUID() });
    expect((await p.next(isError)).data.code).toBe('INSUFFICIENT_FUNDS');
    expect(await getBalance(userId)).toBe('0.5');
    p.ws.close();
  });

  it('ignores anything in the payload that could steer the round', async () => {
    const userId = await seedPlayer('100');
    const p = await connect(port, userId, 'BEAVER_DAM');
    p.send('BET', {
      amount: '1.00',
      currency: 'USD',
      idempotencyKey: randomUUID(),
      params: { multiplier: 5000, maxWin: true, rules: { valueScale: 1000 } },
    });
    const r = await p.next(isResult);
    const session = await prisma.gameSession.findFirstOrThrow({ where: { userId } });
    const honest = playRound((k) => floatAt(session.serverSeed, session.clientSeed, session.nonce, k));
    expect(Number(r.data.multiplier)).toBe(honest.multiplier);
    p.ws.close();
  });
});
