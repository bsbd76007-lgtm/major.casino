import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import { Prisma, Role } from '@prisma/client';

import { config } from '../config';
import { prisma } from '../config/prisma';
import { publicHandle } from '../routes/games/bets.routes';
import { connect, seedPlayer, startServer, type Frame } from './helpers/socket';

let app: FastifyInstance;
let port: number;
let admin: string;
let player: string;

beforeAll(async () => {
  ({ app, port } = await startServer());
  admin = await seedPlayer('1000');
  player = await seedPlayer('1000');
  await prisma.user.update({ where: { id: admin }, data: { role: Role.ADMIN } });
  for (const userId of [admin, player]) {
    await prisma.gameSession.create({
      data: {
        userId, gameType: 'DICE', betAmount: new Prisma.Decimal('500000'), payout: new Prisma.Decimal('900000'),
        multiplier: 1.8, serverSeed: 's', clientSeed: 'c', nonce: 0, resultData: {},
      },
    });
  }
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('admin accounts', () => {
  it('are left out of recent bets, big wins and the tournament board', async () => {
    const recent = (await app.inject({ url: '/api/bets/recent?limit=50' })).json().bets;
    const wins = (await app.inject({ url: '/api/bets/big-wins' })).json().wins;
    const token = jwt.sign({ userId: admin, role: 'ADMIN', tv: 0 }, config.jwtSecret, { subject: admin });
    const board = (
      await app.inject({ url: '/api/tournaments/macbook', headers: { authorization: `Bearer ${token}` } })
    ).json();

    for (const names of [
      recent.map((b: { username: string }) => b.username),
      wins.map((b: { username: string }) => b.username),
      board.entries.map((e: { handle: string }) => e.handle),
    ]) {
      expect(names).toContain(publicHandle(player));
      expect(names).not.toContain(publicHandle(admin));
    }
    expect(Number(board.you.points)).toBe(0);
  });

  it('never have a win announced live, while a player does', async () => {
    const watcher = await connect(port, await seedPlayer(), 'DICE');
    const winOnce = async (userId: string) => {
      const conn = await connect(port, userId, 'DICE');
      for (let i = 0; i < 40; i++) {
        conn.send('BET', { amount: '1', params: { target: 50, direction: 'UNDER' } });
        const { data } = await conn.next((f: Frame) => f.type === 'GAME_RESULT');
        if (Number(data.payout) > 1) {
          conn.ws.close();
          return;
        }
      }
      throw new Error('no win in 40 rolls');
    };
    await winOnce(admin);
    await winOnce(player);
    const live = await watcher.next((f) => f.type === 'LIVE_BET' && f.data.userId === player);
    expect(live.data.gameType).toBe('DICE');
    await new Promise((r) => setTimeout(r, 300));
    expect(watcher.frames.filter((f) => f.type === 'LIVE_BET' && f.data.userId === admin)).toEqual([]);
    watcher.ws.close();
  });
});
