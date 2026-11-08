import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { PRIZE_TOURNAMENTS, WEEKLY_RACE, raceWeekEnd, raceWeekStart, racePrizeFor, tournamentWindow } from '@major/shared';

import { buildApp } from '../index';
import { prisma } from '../config/prisma';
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

describe('weekly race', () => {
  it('pays out exactly the advertised pool across the top 100', () => {
    let total = 0;
    for (let place = 1; place <= WEEKLY_RACE.places; place++) total += Number(racePrizeFor(place));
    expect(total).toBe(Number(WEEKLY_RACE.prizePool));
    expect(racePrizeFor(101)).toBeNull();
  });

  it('runs Monday 00:00 to the next Monday, UTC', () => {
    const start = raceWeekStart(Date.UTC(2026, 10, 5, 15, 30)); // a Thursday
    expect(start.toISOString()).toBe('2026-11-02T00:00:00.000Z');
    expect(raceWeekEnd(start).toISOString()).toBe('2026-11-09T00:00:00.000Z');
    expect(raceWeekStart(start).toISOString()).toBe(start.toISOString());
  });

  it('ranks this week’s stakes, ignores last week, and never shows an email', async () => {
    const big = await seedPlayer('0');
    const small = await seedPlayer('0');
    await wager(big, '987654');
    await wager(small, '876543');
    await wager(small, '500000', new Date(raceWeekStart().getTime() - 60_000));

    const res = await app.inject({ url: '/api/tournaments/weekly-race' });
    const body = res.json();
    const places = body.entries.map((e: { points: string }) => Number(e.points));
    expect([...places].sort((a, b) => b - a)).toEqual(places);
    const top = body.entries.slice(0, 2);
    expect(top.map((e: { points: string }) => e.points)).toEqual(['987654', '876543']);
    expect(JSON.stringify(body)).not.toContain('@test.local');
    expect(JSON.stringify(body)).not.toContain(big);
  });
});

describe('prize tournaments', () => {
  it('run over the calendar month or quarter, UTC', () => {
    const at = Date.UTC(2026, 10, 5, 15, 30);
    const month = tournamentWindow('iphone', at)!;
    expect(month.startsAt.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(month.endsAt.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    const quarter = tournamentWindow('car', at)!;
    expect(quarter.startsAt.toISOString()).toBe('2026-10-01T00:00:00.000Z');
    expect(quarter.endsAt.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(tournamentWindow('car', Date.UTC(2026, 11, 31, 23))!.endsAt.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('serve a board for every id and 404 for anything else', async () => {
    for (const { id } of PRIZE_TOURNAMENTS) {
      const res = await app.inject({ method: 'GET', url: `/api/tournaments/${id}` });
      expect(res.statusCode).toBe(200);
      expect(res.json().id).toBe(id);
      expect(res.json().prizePool).toBeNull();
    }
    const missing = await app.inject({ method: 'GET', url: '/api/tournaments/nope' });
    expect(missing.statusCode).toBe(404);
  });
});
