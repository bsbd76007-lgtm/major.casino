import { readFileSync } from 'fs';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';

import { config } from '../config';
import { prisma } from '../config/prisma';
import { INSTANT_ENGINES } from '../engines';
import { getBalance } from '../services/ledger.service';
import { DEMO_BALANCE } from '../websocket/demo';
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

type Inner = { type: string; data: Record<string, unknown> };

async function demo(userId: string, gameType: string) {
  const conn = await connect(port, userId, gameType);
  const send = (type: string, payload: Record<string, unknown> = {}) =>
    conn.send('DEMO', { type, payload });
  const next = async (...types: string[]): Promise<Inner> => {
    const frame = await conn.next(
      (f: Frame) => f.type === 'DEMO' && types.includes(String((f.data as unknown as Inner).type)),
      15_000
    );
    return frame.data as unknown as Inner;
  };
  return { ...conn, send, next };
}

/** A demo round must leave the real account exactly as it was. */
async function expectUntouched(userId: string, frames: Frame[]) {
  expect(Number(await getBalance(userId))).toBe(5);
  expect(await prisma.gameSession.count({ where: { userId } })).toBe(0);
  expect(await prisma.transaction.count({ where: { wallet: { userId } } })).toBe(0);
  expect(await prisma.provableSeed.count({ where: { userId } })).toBe(0);
  // Nothing about the round leaks out as a real frame.
  const real = frames.filter((f) => f.type !== 'DEMO' && f.type !== 'BALANCE' && f.type !== 'RESUME_NONE');
  expect(real.filter((f) => f.data.code !== 'NOT_READY' && f.type !== 'ERROR')).toEqual([]);
}

const PARAMS: Record<keyof typeof INSTANT_ENGINES, Record<string, unknown>> = {
  DICE: { target: 50, direction: 'UNDER' },
  COINFLIP: { side: 'HEADS' },
  ROULETTE: { bets: [{ position: 'red', amount: '100' }] },
  PLINKO: { rows: 12, risk: 'LOW' },
  LIMBO: { targetMultiplier: 2 },
  KENO: { picks: [1, 2, 3] },
  SLOTS: {},
  AVIA: { mode: 'fast' },
  THREE_CARD_POKER: {},
  CARD_FLIP: { bet: { kind: 'COLOR', value: 'RED' } },
};

describe('demo play', () => {
  for (const gameType of Object.keys(PARAMS) as Array<keyof typeof PARAMS>) {
    it(`plays ${gameType} without touching the account`, async () => {
      const userId = await seedPlayer('5');
      const player = await demo(userId, gameType);
      // More than the real wallet holds: only play money can cover it.
      player.send('BET', { amount: '100', params: PARAMS[gameType] });
      const { type, data } = await player.next('GAME_RESULT', 'ERROR');
      expect({ type, message: data.message }).toEqual({ type: 'GAME_RESULT', message: undefined });
      expect(data.balance).toBe(
        String(Number(DEMO_BALANCE) - Number(data.betAmount) + Number(data.payout))
      );
      await expectUntouched(userId, player.frames);
      player.ws.close();
    });
  }

  it('plays Mines: resume, locked cash-out, settle', async () => {
    const userId = await seedPlayer('5');
    const p = await demo(userId, 'MINES');
    p.send('BET', { amount: '100', params: { minesCount: 5 } });
    expect((await p.next('BET_ACCEPTED')).data.balance).toBe('9900');
    p.send('CASHOUT');
    expect((await p.next('ERROR')).data.code).toBe('CASHOUT_LOCKED');
    p.send('BET', { amount: '100', params: { minesCount: 5 } });
    expect((await p.next('ERROR')).data.code).toBe('GAME_IN_PROGRESS');
    p.send('RESUME');
    expect((await p.next('BET_ACCEPTED')).data.resumed).toBe(true);
    let end: Inner | null = null;
    for (let tile = 0; tile < 5 && !end; tile += 1) {
      p.send('REVEAL_TILE', { tile });
      const f = await p.next('STATE_UPDATE', 'GAME_RESULT');
      if (f.type === 'GAME_RESULT') end = f;
    }
    if (!end) {
      p.send('CASHOUT');
      end = await p.next('GAME_RESULT');
      expect(end.data.win).toBe(true);
    }
    expect(Number(end.data.balance)).toBeCloseTo(9900 + Number(end.data.payout), 6);
    await expectUntouched(userId, p.frames);
    p.ws.close();
  });

  it('plays Chicken Road to an end, with no Mega ticket', async () => {
    const userId = await seedPlayer('5');
    const p = await demo(userId, 'CHICKEN');
    p.send('BET', { amount: '100', params: { mode: 'medium' } });
    await p.next('BET_ACCEPTED');
    let f: Inner;
    do {
      p.send('STEP');
      f = await p.next('STATE_UPDATE', 'GAME_RESULT');
    } while (f.type === 'STATE_UPDATE');
    expect(f.data.megaTicket).toBeUndefined();
    await expectUntouched(userId, p.frames);
    p.ws.close();
  });

  it('plays Blackjack to an end', async () => {
    const userId = await seedPlayer('5');
    const p = await demo(userId, 'BLACKJACK');
    p.send('BET', { amount: '100' });
    await p.next('BET_ACCEPTED');
    p.send('STAND');
    const f = await p.next('GAME_RESULT');
    expect(Number(f.data.balance)).toBeCloseTo(9900 + Number(f.data.payout), 6);
    await expectUntouched(userId, p.frames);
    p.ws.close();
  });

  it('plays Crash to an end', async () => {
    const userId = await seedPlayer('5');
    const p = await demo(userId, 'CRASH');
    p.send('BET', { amount: '100' });
    await p.next('CRASH_ROUND_START');
    p.send('CASHOUT');
    // Cashed out at once, or the round bust on the spot.
    const f = await p.next('GAME_RESULT');
    expect(Number(f.data.balance)).toBeCloseTo(9900 + Number(f.data.payout), 6);
    await expectUntouched(userId, p.frames);
    p.ws.close();
  });

  it('spins the slots route with play money', async () => {
    const userId = await seedPlayer('5');
    const token = jwt.sign({ userId, role: 'USER', tv: 0 }, config.jwtSecret);
    const spin = (betAmount: string) =>
      app.inject({
        method: 'POST',
        url: '/api/games/slots/demo-spin',
        headers: { authorization: `Bearer ${token}` },
        payload: { betAmount },
      });
    const ok = await spin('100');
    expect(ok.statusCode).toBe(200);
    expect(Number(ok.json().newBalance)).toBeCloseTo(9900 + Number(ok.json().totalWin), 6);
    expect(ok.json().reelMatrix).toHaveLength(5);
    expect((await spin('999999')).statusCode).toBe(402);
    await expectUntouched(userId, []);
  });

  it('refuses more than the play balance, bad stakes and unknown games; refills', async () => {
    const userId = await seedPlayer('50000');
    const p = await demo(userId, 'DICE');
    const params = { target: 50, direction: 'UNDER' };
    p.send('BET', { amount: '10000.01', params });
    expect((await p.next('ERROR')).data.code).toBe('INSUFFICIENT_FUNDS');
    for (const amount of ['-5', 'NaN', 'abc', '']) {
      p.send('BET', { amount, params });
      expect((await p.next('ERROR')).data.code).toBe('BAD_REQUEST');
    }
    p.send('BET', { amount: '0.01', params });
    expect((await p.next('ERROR')).data.code).toBe('BET_LIMIT');
    p.send('TIP');
    expect((await p.next('ERROR')).data.code).toBe('BAD_REQUEST');
    // Racing bets cannot spend the same play money twice.
    p.send('BET', { amount: '10000', params: { target: 1, direction: 'UNDER' } });
    p.send('BET', { amount: '10000', params: { target: 1, direction: 'UNDER' } });
    const first = await p.next('GAME_RESULT');
    if (!first.data.win) expect((await p.next('ERROR')).data.code).toBe('INSUFFICIENT_FUNDS');
    await new Promise((r) => setTimeout(r, 50));
    p.frames.splice(0);
    p.send('REFILL');
    expect((await p.next('BALANCE')).data.balance).toBe(DEMO_BALANCE);
    p.ws.close();
  });

  it('uses the real engines and never the ledger', () => {
    const source = readFileSync(path.join(__dirname, '../websocket/demo.ts'), 'utf8');
    expect(source).not.toMatch(/from '.*(ledger\.service|config\/prisma|provableFair\.service)'/);
    expect(source).toMatch(/INSTANT_ENGINES.*from '\.\.\/engines'/s);
  });
});
