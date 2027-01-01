import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import { Prisma, Role, type GameType } from '@prisma/client';

import { config } from '../config';
import { prisma } from '../config/prisma';
import { bonusFor } from '../services/depositBonus.service';
import { claimFridayBonus, quoteFridayBonus } from '../services/fridayBonus.service';
import { processBet } from '../services/ledger.service';
import { invalidateRiskCache } from '../services/riskConfig.service';
import { connect, seedPlayer, startServer, type Frame } from './helpers/socket';

let app: FastifyInstance;
let port: number;
let admin: { id: string; headers: Record<string, string> };
let player: { id: string; headers: Record<string, string> };

const tokenFor = (id: string, role: string) =>
  `Bearer ${jwt.sign({ userId: id, role, tv: 0 }, config.jwtSecret, { subject: id, expiresIn: '5m' })}`;

beforeAll(async () => {
  ({ app, port } = await startServer());
  const { id } = await prisma.user.create({
    data: { email: `adm-${Math.random()}@test.local`, role: Role.ADMIN, totpEnabled: true },
    select: { id: true },
  });
  const session = jwt.sign({ purpose: 'admin', tv: 0 }, `${config.jwtSecret}:admin-session`, {
    subject: id,
    expiresIn: '5m',
  });
  admin = { id, headers: { authorization: tokenFor(id, 'ADMIN'), 'x-admin-session': session } };
  const playerId = await seedPlayer('100');
  player = { id: playerId, headers: { authorization: tokenFor(playerId, 'USER') } };
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
const call = (method: Method, url: string, payload?: object, headers = admin.headers) =>
  app.inject({ method, url, headers, payload });
const pays = async (prior: number, amount: string) =>
  (await bonusFor(prisma, prior, new Prisma.Decimal(amount)))?.toFixed(2) ?? null;
const page = async () => (await call('GET', '/api/bonuses/me', undefined, player.headers)).json();

const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(16)]);
const empty = { nameEn: '', nameRu: '', textEn: '', textRu: '', active: true };
const card = { kind: 'card', nameEn: 'Lucky week', nameRu: 'Счастливая неделя', textEn: 'Hello', textRu: 'Привет', link: 'vip', active: true };

describe('bonuses admin', () => {
  it('is closed to everyone else', async () => {
    for (const headers of [{}, player.headers]) {
      for (const [method, url] of [
        ['GET', '/api/admin/bonuses'], ['POST', '/api/admin/bonuses'], ['PATCH', '/api/admin/bonuses/friday'],
        ['DELETE', '/api/admin/bonuses/deposit-1'], ['GET', '/api/admin/games'], ['PUT', '/api/admin/games/DICE'],
      ] as Array<[Method, string]>) {
        const res = await call(method, url, method === 'GET' || method === 'DELETE' ? undefined : { visible: false }, headers);
        expect([401, 403], `${method} ${url}`).toContain(res.statusCode);
      }
    }
  });

  it('adds a deposit bonus that pays, changes it, switches it off and removes it', async () => {
    expect(await pays(3, '100')).toBeNull();
    const add = await call('POST', '/api/admin/bonuses', { ...empty, kind: 'deposit', deposit: '4', percent: '2.5', cap: '40' });
    expect(add.statusCode).toBe(201);
    const { id } = add.json();
    expect(await pays(3, '100')).toBe('2.50');
    expect((await page()).ladder.map((s: { deposit: number }) => s.deposit)).toEqual([1, 2, 3, 4]);

    const twice = await call('POST', '/api/admin/bonuses', { ...empty, kind: 'deposit', deposit: 4, percent: '1', cap: '1' });
    expect(twice.statusCode).toBe(409);

    const edit = { ...empty, deposit: 4, percent: '50', cap: '10' };
    expect((await call('PATCH', `/api/admin/bonuses/${id}`, edit)).statusCode).toBe(200);
    expect(await pays(3, '100')).toBe('10.00');

    await call('PATCH', `/api/admin/bonuses/${id}`, { ...edit, active: false });
    expect(await pays(3, '100')).toBeNull();
    expect((await page()).ladder).toHaveLength(3);

    expect((await call('DELETE', `/api/admin/bonuses/${id}`)).statusCode).toBe(200);
    expect((await call('DELETE', `/api/admin/bonuses/${id}`)).statusCode).toBe(404);
    const log = await prisma.adminAuditLog.findMany({ where: { adminId: admin.id, action: { startsWith: 'BONUS_' } } });
    expect(log.map((l) => l.action).sort()).toEqual(['BONUS_CREATED', 'BONUS_REMOVED', 'BONUS_UPDATED', 'BONUS_UPDATED']);
  });

  it('adds an information card and can replace and remove its picture', async () => {
    const { id, image } = (await call('POST', '/api/admin/bonuses', { ...card, image: jpeg.toString('base64') })).json();
    expect((await page()).cards).toEqual([expect.objectContaining({ id, image, name: { en: 'Lucky week', ru: 'Счастливая неделя' } })]);
    const served = await app.inject({ url: image });
    expect(served.headers['content-type']).toBe('image/jpeg');
    expect(served.rawPayload.equals(jpeg)).toBe(true);

    expect((await call('PATCH', `/api/admin/bonuses/${id}`, card)).json().image).toBe(image);
    await call('PATCH', `/api/admin/bonuses/${id}`, { ...card, removeImage: true });
    expect((await app.inject({ url: image })).statusCode).toBe(404);
    await call('DELETE', `/api/admin/bonuses/${id}`);
    expect((await page()).cards).toEqual([]);
  });

  it('changes the Friday bonus and can switch it off, but not remove it', async () => {
    const friday = { ...empty, percent: '10', cap: '500' };
    try {
      await call('PATCH', '/api/admin/bonuses/friday', { ...friday, percent: '20', cap: '50' });
      expect(await quoteFridayBonus(player.id)).toMatchObject({ rate: '0.2', weeklyCap: '50' });
      await call('PATCH', '/api/admin/bonuses/friday', { ...friday, active: false });
      expect((await page()).friday).toBeNull();
      await expect(claimFridayBonus(player.id, new Date(Date.UTC(2026, 10, 13, 12, 30)))).rejects.toThrow('not_open');
      expect((await call('DELETE', '/api/admin/bonuses/friday')).statusCode).toBe(400);
    } finally {
      await call('PATCH', '/api/admin/bonuses/friday', friday);
    }
  });

  it('refuses bad input', async () => {
    const deposit = { ...empty, kind: 'deposit', deposit: 9, percent: '5', cap: '10' };
    for (const bad of [
      { ...deposit, percent: '0' }, { ...deposit, percent: '1001' }, { ...deposit, percent: '-5' }, { ...deposit, cap: '0' },
      { ...deposit, deposit: 0 }, { ...card, nameRu: ' ' }, { ...card, link: 'https://evil.test' }, { ...card, kind: 'friday' },
      { ...card, image: Buffer.from('<svg/>').toString('base64') },
    ]) {
      expect((await call('POST', '/api/admin/bonuses', bad)).statusCode, JSON.stringify(bad)).toBe(400);
    }
  });
});

describe('taking a game off the site', () => {
  afterEach(async () => {
    await prisma.hiddenGame.deleteMany();
    invalidateRiskCache();
  });
  const show = (gameType: GameType, visible: boolean) => call('PUT', `/api/admin/games/${gameType}`, { visible });
  const bet = { amount: '1', params: { target: 50, direction: 'UNDER' } };

  it('refuses real and demo bets until it is added back, and charges nothing', async () => {
    const { send, next, ws } = await connect(port, player.id, 'DICE');
    expect((await show('DICE', false)).statusCode).toBe(200);
    expect((await app.inject({ url: '/api/games/hidden' })).json()).toEqual({ hidden: ['DICE'] });

    send('BET', bet);
    expect((await next((f: Frame) => f.type === 'ERROR')).data.code).toBe('GAME_HIDDEN');
    send('DEMO', { type: 'BET', payload: bet });
    const demo = await next((f: Frame) => f.type === 'DEMO' && (f.data as { type?: string }).type === 'ERROR');
    expect((demo.data.data as { code: string }).code).toBe('GAME_HIDDEN');
    expect(await prisma.gameSession.count({ where: { userId: player.id } })).toBe(0);

    await show('DICE', true);
    send('BET', bet);
    expect((await next((f: Frame) => f.type === 'GAME_RESULT')).data.gameType).toBe('DICE');
    ws.close();
    const log = await prisma.adminAuditLog.findMany({ where: { adminId: admin.id, action: { startsWith: 'GAME_' } } });
    expect(log.map((l) => l.action).sort()).toEqual(['GAME_HIDDEN', 'GAME_RESTORED']);
  });

  it('leaves other games open and lets a running round take more stake', async () => {
    await show('BLACKJACK', false);
    const stake = { userId: player.id, amount: '1', gameType: 'BLACKJACK' } as const;
    await expect(processBet(stake)).rejects.toThrow('not available');
    await expect(processBet({ ...stake, midRound: true })).resolves.toHaveProperty('transactionId');
    await expect(processBet({ ...stake, gameType: 'MINES' })).resolves.toHaveProperty('transactionId');
  });

  it('lets a Mines round already running cash out', async () => {
    const { send, next, ws } = await connect(port, await seedPlayer('100'), 'MINES');
    // Cashing out opens after three safe tiles; a bust starts a new round.
    for (let safe = 0; safe < 3; ) {
      if (safe === 0) {
        send('BET', { amount: '1', minesCount: 5 });
        await next((f: Frame) => f.type === 'BET_ACCEPTED');
      }
      send('REVEAL_TILE', { tile: safe });
      const after = await next((f: Frame) => ['STATE_UPDATE', 'GAME_RESULT', 'ERROR'].includes(f.type));
      expect(after.type, JSON.stringify(after.data)).not.toBe('ERROR');
      safe = after.type === 'STATE_UPDATE' ? safe + 1 : 0;
    }
    await show('MINES', false);
    send('CASHOUT');
    expect(Number((await next((f: Frame) => f.type === 'GAME_RESULT')).data.payout)).toBeGreaterThan(0);
    ws.close();
  });

  it('rejects a game that does not exist', async () => {
    expect((await call('PUT', '/api/admin/games/POKER', { visible: false })).statusCode).toBe(400);
  });
});
