import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import { Prisma, Role } from '@prisma/client';
import { calendarWindow } from '@major/shared';

import { buildApp } from '../index';
import { config } from '../config';
import { prisma } from '../config/prisma';
import { megaDrawOpen } from '../services/giveaway.service';
import { seedPlayer } from './helpers/socket';

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp({ logger: false });
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

async function wager(userId: string, amount: string, at = new Date()) {
  await prisma.gameSession.create({
    data: {
      userId,
      gameType: 'DICE',
      betAmount: new Prisma.Decimal(amount),
      payout: new Prisma.Decimal(0),
      multiplier: 0,
      serverSeed: 's',
      clientSeed: 'c',
      nonce: 0,
      resultData: {},
      createdAt: at,
    },
  });
}

describe('prize tournaments', () => {
  it('run over the calendar month or quarter, UTC', () => {
    const at = Date.UTC(2026, 10, 5, 15, 30);
    const month = calendarWindow('month', at);
    expect(month.startsAt.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(month.endsAt.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    const quarter = calendarWindow('quarter', at);
    expect(quarter.startsAt.toISOString()).toBe('2026-10-01T00:00:00.000Z');
    expect(quarter.endsAt.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(calendarWindow('quarter', Date.UTC(2026, 11, 31, 23)).endsAt.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('serve a board for every id and 404 for anything else', async () => {
    for (const { id } of [{ id: 'car' }, { id: 'macbook' }, { id: 'iphone' }]) {
      const res = await app.inject({ method: 'GET', url: `/api/tournaments/${id}` });
      expect(res.statusCode).toBe(200);
      expect(res.json().id).toBe(id);
    }
    for (const gone of ['nope', 'weekly-race', 'urus']) {
      const missing = await app.inject({ method: 'GET', url: `/api/tournaments/${gone}` });
      expect(missing.statusCode).toBe(404);
    }
  });

  it('rank this period’s stakes, ignore the last one, and never show an email', async () => {
    const big = await seedPlayer('0');
    const small = await seedPlayer('0');
    await wager(big, '987654');
    await wager(small, '876543');
    const { startsAt } = calendarWindow('month');
    await wager(small, '500000', new Date(startsAt.getTime() - 60_000));

    const res = await app.inject({ url: '/api/tournaments/macbook' });
    const body = res.json();
    const places = body.entries.map((e: { points: string }) => Number(e.points));
    expect([...places].sort((a, b) => b - a)).toEqual(places);
    const top = body.entries.slice(0, 2);
    expect(top.map((e: { points: string }) => e.points)).toEqual(['987654', '876543']);
    expect(JSON.stringify(body)).not.toContain('@test.local');
    expect(JSON.stringify(body)).not.toContain(big);
  });
});

describe('tournament admin', () => {
  const fixed = {
    nameEn: 'Spring Cup', nameRu: 'Весенний кубок', prizeEn: 'PS6', prizeRu: 'PS6', ledeEn: '', ledeRu: '',
    winners: 2, minWager: '500', period: null, active: true,
    startsAt: '2022-03-01T00:00:00.000Z', endsAt: '2022-03-10T00:00:00.000Z',
  };
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(16)]);

  async function adminHeaders() {
    const { id } = await prisma.user.create({
      data: { email: `adm-${Math.random()}@test.local`, role: Role.ADMIN, totpEnabled: true }, select: { id: true },
    });
    const token = jwt.sign({ userId: id, role: 'ADMIN', tv: 0 }, config.jwtSecret, { subject: id, expiresIn: '5m' });
    const session = jwt.sign({ purpose: 'admin', tv: 0 }, `${config.jwtSecret}:admin-session`, { subject: id, expiresIn: '5m' });
    return { id, headers: { authorization: `Bearer ${token}`, 'x-admin-session': session } };
  }

  it('is closed to everyone else', async () => {
    const player = await seedPlayer('0');
    const token = jwt.sign({ userId: player, role: 'USER', tv: 0 }, config.jwtSecret, { subject: player });
    for (const headers of [{}, { authorization: `Bearer ${token}` }]) {
      const add = await app.inject({ method: 'POST', url: '/api/admin/tournaments', headers, payload: fixed });
      const edit = await app.inject({ method: 'PATCH', url: '/api/admin/tournaments/car', headers, payload: fixed });
      expect([401, 403]).toContain(add.statusCode);
      expect([401, 403]).toContain(edit.statusCode);
    }
  });

  it('adds a tournament that scores only its own dates, serves its picture, and can be hidden', async () => {
    const admin = await adminHeaders();
    const add = await app.inject({
      method: 'POST', url: '/api/admin/tournaments', headers: admin.headers,
      payload: { ...fixed, image: jpeg.toString('base64') },
    });
    expect(add.statusCode).toBe(201);
    const { id, image } = add.json();
    expect(id).toMatch(/^spring-cup-/);

    const player = await seedPlayer('0');
    await wager(player, '70', new Date('2022-03-05T00:00:00Z'));
    await wager(player, '30', new Date('2022-03-10T00:00:00Z'));
    const board = await app.inject({ url: `/api/tournaments/${id}` });
    expect(board.json().entries.map((e: { points: string }) => e.points)).toEqual(['70']);

    const picture = await app.inject({ url: image });
    expect(picture.headers['content-type']).toBe('image/jpeg');
    // The site and the API are different origins in production.
    expect(picture.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(picture.headers['cache-control']).toContain('immutable');
    expect(picture.rawPayload.equals(jpeg)).toBe(true);

    const listed = async () =>
      (await app.inject({ url: '/api/tournaments' })).json().tournaments.map((t: { id: string }) => t.id);
    expect(await listed()).toContain(id);
    const hide = await app.inject({
      method: 'PATCH', url: `/api/admin/tournaments/${id}`, headers: admin.headers, payload: { ...fixed, active: false },
    });
    expect(hide.json()).toMatchObject({ active: false, image });
    expect(await listed()).not.toContain(id);
    expect((await app.inject({ url: `/api/tournaments/${id}` })).statusCode).toBe(404);

    const log = await prisma.adminAuditLog.findMany({ where: { adminId: admin.id } });
    expect(log.map((l) => l.action).sort()).toEqual(['TOURNAMENT_CREATED', 'TOURNAMENT_UPDATED']);
  });

  it('refuses bad input', async () => {
    const { headers } = await adminHeaders();
    for (const bad of [
      { endsAt: fixed.startsAt }, { startsAt: 'soon' }, { winners: 0 }, { minWager: '0' }, { nameRu: ' ' },
      { period: 'week' }, { image: Buffer.from('<svg/>').toString('base64') },
    ]) {
      const res = await app.inject({
        method: 'POST', url: '/api/admin/tournaments', headers, payload: { ...fixed, ...bad },
      });
      expect(res.statusCode, JSON.stringify(bad)).toBe(400);
    }
  });

  it('reschedules the Mega draw and changes its photo without touching its name', async () => {
    const { headers } = await adminHeaders();
    const original = await prisma.tournament.findUniqueOrThrow({ where: { id: 'mega' } });
    const move = (startsAt: Date, endsAt: Date) =>
      app.inject({
        method: 'PATCH', url: '/api/admin/tournaments/mega', headers,
        payload: { startsAt, endsAt, active: true, nameEn: 'Other', image: jpeg.toString('base64') },
      });
    try {
      const past = await move(new Date('2022-01-01T00:00:00Z'), new Date('2022-02-01T00:00:00Z'));
      expect(past.json()).toMatchObject({ endsAt: '2022-02-01T00:00:00.000Z', name: { en: 'Mega draw' } });
      const { draws } = (await app.inject({ url: '/api/tournaments' })).json();
      const { image } = draws.find((d: { id: string }) => d.id === 'mega');
      expect((await app.inject({ url: image })).rawPayload.equals(jpeg)).toBe(true);
      expect(await megaDrawOpen()).toBe(false);
      await move(new Date(Date.now() - 1000), new Date(Date.now() + 60_000));
      expect(await megaDrawOpen()).toBe(true);
    } finally {
      await move(original.startsAt!, original.endsAt!);
    }
  });
});
